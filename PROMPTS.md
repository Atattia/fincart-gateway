This is a summary of the prompts I used, summarized by claude itself.
## Architecture & Design

> "We are building a high-concurrency async event gateway in NestJS.
> External producers POST events and get a near-instant 202 ACK.
> All processing happens in the background via BullMQ.
> Walk me through the module structure and data flow before we write any code."

> "What are the trade-offs between handling idempotency at the queue level
> (deduplication key in BullMQ) versus at the database level (unique index on eventId)?
> Which is safer under high concurrency and why?"

> "In an eventually consistent system like this — where the HTTP response is
> decoupled from the actual processing — what guarantees can we offer the producer,
> and what obligations does that place on them?"

---

## Implementation

> "Implement the HMAC-SHA256 guard for NestJS. The guard must read the raw request
> body (not the parsed JSON), compute the HMAC, and use a timing-safe comparison.
> Make sure it does not throw a RangeError when the signature lengths differ."

> "Set up the BullMQ worker with a concurrency of 5 and exponential backoff
> (5 attempts, starting at 1 s). Explain why we use `removeOnFail: false`
> and what that means for the DLQ."

> "Write the RoutingService. It should: check idempotency first, fetch the shipment
> from MongoDB, simulate a 2-second routing call, then mark the event as processed.
> Walk me through the order of operations and why it matters."

> "Write a mongo-seed script that creates a unique index on `shipmentId` in the
> shipments collection and inserts 100 test documents. This must run automatically
> when the Docker container starts for the first time."

---

## Testing

> "Write a smoke-test script in Node.js (no test framework) that covers:
> missing HMAC header → 401, wrong signature → 401, valid request → 202,
> duplicate eventId → 202, unknown shipmentId → 202 (DLQ trigger),
> and 10 sequential requests all under 150 ms."

> "The load test needs to send real HTTP requests with a valid HMAC signature
> across 100 concurrent connections for 10 seconds. What is the correct way to
> pre-sign the payload for autocannon, and what are the limitations of that approach?"

> "After the load test finishes, how do I verify that idempotency actually worked?
> What should I check in MongoDB and in the worker logs?"

> "How do I confirm a job made it to the DLQ in BullMQ?
> Show me the Redis keys I should inspect and what fields to look for."

---

## Hardening & Observability

> "The worker currently logs errors but does not emit any metrics or alerts when a
> job lands in the DLQ. What would a production-grade DLQ monitoring strategy look
> like for this system?"

> "What happens if the MongoDB write for `processed_events` succeeds but the app
> crashes before the BullMQ job is acknowledged? Is the event processed twice?
> How would you fix it?"

> "If we wanted to scale this to multiple NestJS instances behind a load balancer,
> what parts of the current design already support that, and what would break?"

> "Add a Postman collection that auto-signs every request using a collection-level
> pre-request script with CryptoJS. Include test assertions for status codes and
> response time on each request."
