#!/usr/bin/env node
/**
 * Load test: 100 concurrent connections, 10 s duration.
 *
 * autocannon does not support per-request body generation, so we pre-sign
 * a representative static payload once. Every connection reuses the same
 * body + signature — this correctly stresses the HTTP ingestion path,
 * the HMAC guard, and the BullMQ enqueue. Worker-side idempotency will
 * deduplicate the duplicate eventIds in the background (expected behaviour).
 *
 * Usage:
 *   HMAC_SECRET=change-me-in-production node scripts/load-test.js
 */

const autocannon = require('autocannon');
const crypto = require('crypto');

const HMAC_SECRET = process.env.HMAC_SECRET ?? 'change-me-in-production';
const TARGET = process.env.TARGET ?? 'http://localhost:3000';
const CONNECTIONS = 100;
const DURATION = 10; // seconds

const BODY = JSON.stringify({
  eventId: 'load-test-event-fixed',
  shipmentId: 'SHIP-0001',
  type: 'SHIPMENT_UPDATE',
  payload: { note: 'load-test' },
});
const SIGNATURE = crypto
  .createHmac('sha256', HMAC_SECRET)
  .update(BODY)
  .digest('hex');

const instance = autocannon(
  {
    url: `${TARGET}/events`,
    connections: CONNECTIONS,
    duration: DURATION,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hmac-signature': SIGNATURE,
    },
    body: BODY,
  },
  (err, result) => {
    if (err) {
      console.error('Load test error:', err);
      process.exit(1);
    }

    console.log('\n=== Load Test Results ===');
    console.log(`Requests:    ${result.requests.total}`);
    console.log(`Throughput:  ${result.throughput.average} bytes/s`);
    console.log(`Latency avg: ${result.latency.mean} ms`);
    console.log(`Latency p99: ${result.latency.p99} ms`);
    console.log(`2xx:         ${result['2xx']}`);
    console.log(`Non-2xx:     ${result.non2xx}`);
    console.log(`Errors:      ${result.errors}`);

    if (result.non2xx > 0 || result.errors > 0) {
      console.error('\nFAIL: non-2xx responses or errors detected');
      process.exit(1);
    }
    console.log('\nPASS: zero failures');
  },
);

autocannon.track(instance, { renderProgressBar: true });
