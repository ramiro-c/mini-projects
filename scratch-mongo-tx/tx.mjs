import { MongoClient } from "mongodb";

const URI = process.env.MONGO_URI ?? "mongodb://localhost:27018/?retryWrites=false";
const client = new MongoClient(URI, { retryWrites: false, retryReads: false });
await client.connect();

const db = client.db("shop");
const session = client.startSession();

try {
  await session.withTransaction(async () => {
    await db.collection("orders").insertOne({ _id: "ord_1", customerId: "cus_9" }, { session });
    await db.collection("outbox").insertOne({ routingKey: "order.created", orderId: "ord_1" }, { session });
    await db.collection("idempotency").insertOne({ _id: "key-abc", orderId: "ord_1" }, { session });
  });
  console.log("COMMIT OK");
} catch (err) {
  console.log("FALLO");
  console.log("  codeName:", err.codeName);
  console.log("  code:    ", err.code);
  console.log("  mensaje: ", err.message);
} finally {
  await session.endSession();
  console.log("orders en la base:", await db.collection("orders").countDocuments());
  console.log("outbox en la base:", await db.collection("outbox").countDocuments());
  await client.close();
}
