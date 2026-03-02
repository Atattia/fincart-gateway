# Fincart Gateway — Resilient Event Orchestration Gateway

A high-concurrency async event gateway built with NestJS. External producers POST events,
receive an instant **202 ACK**, and all heavy processing runs in the background via BullMQ.

## Architecture

```
Producer → POST /events → HMAC Guard → EventsService.enqueue()
                                              │
                                         BullMQ (Redis)
                                              │
                                       EventProcessor (concurrency=5)
                                              │
                                       RoutingService
                                        ├── idempotency check (ProcessedEvents)
                                        ├── fetch Shipment (MongoDB)
                                        └── simulateRoutingCall (2 s)
```

## Modules

| Module         | Responsibility                                              |
|----------------|-------------------------------------------------------------|
| `EventsModule` | `POST /events` controller, HMAC-SHA256 guard, enqueue      |
| `QueueModule`  | BullMQ worker (concurrency 5), exponential-backoff retries |
| `RoutingModule`| Routing simulation, MongoDB schemas, idempotency logic     |

## Quick Start

### Local (requires Redis + MongoDB running)

```bash
cp .env.example .env          # fill in HMAC_SECRET
npm install
npm run start:dev
```

### Docker Compose (recommended)

```bash
cp .env.example .env
docker compose up --build
```

Mongo is seeded automatically with 100 shipments (`SHIP-0001` … `SHIP-0100`).

## API

### `POST /events`

**Headers**
- `Content-Type: application/json`
- `x-hmac-signature: <hex>` — HMAC-SHA256 of the raw request body, signed with `HMAC_SECRET`

**Body**
```json
{
  "eventId": "evt-abc123",
  "shipmentId": "SHIP-0001",
  "type": "SHIPMENT_UPDATE",
  "payload": {}
}
```

**Response** `202 Accepted`
```json
{ "status": "accepted", "eventId": "evt-abc123" }
```

### Generating a valid signature (Node.js)

```js
const crypto = require('crypto');
const body = JSON.stringify({ eventId: '...', shipmentId: 'SHIP-0001', type: 'X', payload: {} });
const sig = crypto.createHmac('sha256', process.env.HMAC_SECRET).update(body).digest('hex');
// pass sig as x-hmac-signature header
```

## Load Test

```bash
# App must be running on localhost:3000
HMAC_SECRET=change-me-in-production node scripts/load-test.js
```

Runs **100 concurrent connections for 10 s** and exits non-zero on any failure.

## Dead Letter Queue (DLQ) Strategy

BullMQ keeps **failed jobs** in Redis under the `event-queue:failed` key
(`removeOnFail: false` in `EventsService`). Each job is retried up to **5 times**
with **exponential backoff** (1 s → 2 s → 4 s → 8 s → 16 s).

Once all attempts are exhausted the job lands permanently in the failed set — this
is the DLQ. Operators can:

1. **Inspect** failed jobs via the BullMQ Redis keys or connect Bull Board.
2. **Replay** a job programmatically with `queue.retryJobs({ state: 'failed' })`.
3. **Alert** by listening to the `failed` worker event and pushing to Slack/PagerDuty.

A dedicated DLQ worker (separate queue + processor) can be added later to handle
replay, notification, and manual triage without touching the hot path.

## Eventual Consistency & Idempotency

- Every job carries the producer-assigned `eventId`.
- Before processing, `RoutingService` queries `ProcessedEvents` (MongoDB, unique index
  on `eventId`). Duplicate jobs are silently skipped.
- MongoDB's unique index acts as a second safety net: a concurrent duplicate
  `insertOne` will throw `E11000`, which can be caught and treated as already-processed.
- Because the controller returns 202 before the job is processed, the system is
  **eventually consistent**: producers must be prepared to retry on network failure
  (same `eventId`) without causing duplicate side-effects.

## Environment Variables

| Variable      | Default            | Description                        |
|---------------|--------------------|------------------------------------|
| `PORT`        | `3000`             | HTTP port                          |
| `HMAC_SECRET` | —                  | Shared HMAC signing secret         |
| `MONGODB_URI` | —                  | Mongoose connection string         |
| `REDIS_HOST`  | `localhost`        | Redis host                         |
| `REDIS_PORT`  | `6379`             | Redis port                         |
