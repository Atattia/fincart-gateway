#!/usr/bin/env node
/**
 * Smoke-test suite for the Fincart Gateway.
 * Covers: HMAC guard, ingestion ACK, idempotency, DLQ trigger.
 *
 * Run: node scripts/smoke-test.js
 */

const crypto = require('crypto');
const http = require('http');

const BASE = 'http://localhost:3000';
const SECRET = process.env.HMAC_SECRET ?? 'change-me-in-production';

// ─── helpers ────────────────────────────────────────────────────────────────

function sign(body) {
  return crypto.createHmac('sha256', SECRET).update(body).digest('hex');
}

function post(path, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(bodyStr),
      ...extraHeaders,
    };
    const req = http.request(
      { hostname: 'localhost', port: 3000, path, method: 'POST', headers },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          let json;
          try { json = JSON.parse(data); } catch { json = data; }
          resolve({ status: res.statusCode, body: json });
        });
      },
    );
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

// ─── test runner ─────────────────────────────────────────────────────────────

const results = [];
let passed = 0;
let failed = 0;

async function test(name, fn) {
  const start = Date.now();
  try {
    await fn();
    const ms = Date.now() - start;
    results.push({ name, status: 'PASS', ms });
    passed++;
  } catch (err) {
    const ms = Date.now() - start;
    results.push({ name, status: 'FAIL', ms, error: err.message });
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg);
}

// ─── test cases ──────────────────────────────────────────────────────────────

async function run() {
  console.log('Running smoke tests against', BASE, '\n');

  // 1. Missing HMAC header → 401
  await test('HMAC guard: missing header → 401', async () => {
    const body = JSON.stringify({ eventId: 'e-missing-sig', shipmentId: 'SHIP-0001', type: 'X', payload: {} });
    const { status } = await post('/events', body, {});
    assert(status === 401, `Expected 401, got ${status}`);
  });

  // 2. Wrong HMAC value → 401
  await test('HMAC guard: wrong signature → 401', async () => {
    const body = JSON.stringify({ eventId: 'e-bad-sig', shipmentId: 'SHIP-0001', type: 'X', payload: {} });
    const { status } = await post('/events', body, { 'x-hmac-signature': 'deadbeef'.repeat(8) });
    assert(status === 401, `Expected 401, got ${status}`);
  });

  // 3. Valid request → 202 + accepted body
  await test('Ingestion: valid HMAC → 202 accepted', async () => {
    const payload = { eventId: 'e-valid-001', shipmentId: 'SHIP-0001', type: 'SHIPMENT_UPDATE', payload: {} };
    const bodyStr = JSON.stringify(payload);
    const sig = sign(bodyStr);
    const { status, body } = await post('/events', bodyStr, { 'x-hmac-signature': sig });
    assert(status === 202, `Expected 202, got ${status}`);
    assert(body.status === 'accepted', `Expected body.status=accepted, got ${JSON.stringify(body)}`);
    assert(body.eventId === 'e-valid-001', `eventId mismatch`);
  });

  // 4. Duplicate eventId → still 202 (ACK is idempotent at HTTP layer)
  await test('Idempotency: duplicate eventId → 202 (no error)', async () => {
    const payload = { eventId: 'e-dup-001', shipmentId: 'SHIP-0002', type: 'SHIPMENT_UPDATE', payload: {} };
    const bodyStr = JSON.stringify(payload);
    const sig = sign(bodyStr);
    // first
    const r1 = await post('/events', bodyStr, { 'x-hmac-signature': sig });
    assert(r1.status === 202, `1st: Expected 202, got ${r1.status}`);
    // second (duplicate) – gateway still ACKs; worker will skip it
    const r2 = await post('/events', bodyStr, { 'x-hmac-signature': sig });
    assert(r2.status === 202, `2nd: Expected 202, got ${r2.status}`);
  });

  // 5. Unknown shipmentId → 202 (ACK now, worker will fail + retry → DLQ)
  await test('DLQ path: unknown shipmentId → 202 (background failure expected)', async () => {
    const payload = { eventId: 'e-bad-ship-001', shipmentId: 'SHIP-XXXX', type: 'SHIPMENT_UPDATE', payload: {} };
    const bodyStr = JSON.stringify(payload);
    const sig = sign(bodyStr);
    const { status } = await post('/events', bodyStr, { 'x-hmac-signature': sig });
    assert(status === 202, `Expected 202, got ${status}`);
  });

  // 6. Response time: 10 quick valid requests, all must be < 150 ms
  await test('Performance: 10 sequential requests all < 150 ms', async () => {
    const latencies = [];
    for (let i = 0; i < 10; i++) {
      const payload = { eventId: `e-perf-${i}-${Date.now()}`, shipmentId: 'SHIP-0003', type: 'PERF', payload: {} };
      const bodyStr = JSON.stringify(payload);
      const sig = sign(bodyStr);
      const t0 = Date.now();
      const { status } = await post('/events', bodyStr, { 'x-hmac-signature': sig });
      const ms = Date.now() - t0;
      latencies.push(ms);
      assert(status === 202, `Request ${i}: Expected 202, got ${status}`);
      assert(ms < 150, `Request ${i}: latency ${ms} ms exceeded 150 ms threshold`);
    }
    const avg = (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1);
    results[results.length - 1].detail = `avg=${avg}ms max=${Math.max(...latencies)}ms`;
  });

  // ─── report ────────────────────────────────────────────────────────────────
  console.log('┌─────────────────────────────────────────────────────────────────┐');
  console.log('│                      SMOKE TEST RESULTS                         │');
  console.log('├────┬──────┬──────────────────────────────────────────────────────┤');
  for (const r of results) {
    const icon = r.status === 'PASS' ? '✓' : '✗';
    const detail = r.detail ? `  [${r.detail}]` : r.error ? `  ERROR: ${r.error}` : '';
    console.log(`│ ${icon}  │ ${String(r.ms).padStart(4)}ms │ ${r.name}${detail}`);
  }
  console.log('└────┴──────┴──────────────────────────────────────────────────────┘');
  console.log(`\nTotal: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);

  if (failed > 0) process.exit(1);
}

run().catch((err) => { console.error(err); process.exit(1); });
