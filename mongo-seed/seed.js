// Runs automatically on first mongo container start
// Seeds 100 shipments so the load test has real documents to look up

db = db.getSiblingDB('fincart');

db.shipments.createIndex({ shipmentId: 1 }, { unique: true });
db.processed_events.createIndex({ eventId: 1 }, { unique: true });

const shipments = [];
for (let i = 1; i <= 100; i++) {
  shipments.push({
    shipmentId: `SHIP-${String(i).padStart(4, '0')}`,
    orderId: `ORD-${String(i).padStart(4, '0')}`,
    status: 'pending',
  });
}

db.shipments.insertMany(shipments, { ordered: false });
print(`Seeded ${shipments.length} shipments`);
