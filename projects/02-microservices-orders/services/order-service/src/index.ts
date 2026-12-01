import { Database } from "bun:sqlite";
import { assertTopology, connect, initTelemetry, pollOutbox } from "@orders/shared";
import { createApp } from "./app.js";

const PORT = parseInt(process.env.PORT ?? "3001", 10);
const DB_PATH = process.env.DB_PATH ?? "data/orders.db";

async function main() {
	// Initialize telemetry
	const shutdownTelemetry = await initTelemetry({
		serviceName: "order-service",
	});

	// Open database
	const db = new Database(DB_PATH);
	db.run("PRAGMA journal_mode=WAL");
	db.run("PRAGMA foreign_keys=ON");

	// Create app
	const app = createApp(db);

	// Connect to RabbitMQ with retry
	let messagingConnected = false;
	let conn: Awaited<ReturnType<typeof connect>> | null = null;

	while (!messagingConnected) {
		try {
			conn = await connect();
			await assertTopology(conn.channel);
			messagingConnected = true;
			console.log("✅ Connected to RabbitMQ");
		} catch (_err) {
			console.warn("⏳ RabbitMQ not available, retrying in 2s...");
			await new Promise((r) => setTimeout(r, 2000));
		}
	}

	// Outbox relay — poll every 2 seconds
	const relayInterval = setInterval(() => {
		try {
			const count = pollOutbox(db, conn?.channel);
			if (count > 0) {
				console.log(`📤 Published ${count} outbox messages`);
			}
		} catch (err) {
			console.error("Outbox relay error:", err);
		}
	}, 2000);

	// Start HTTP server
	const server = app.listen(PORT, () => {
		console.log(`🚀 order-service listening on port ${PORT}`);
	});

	// Graceful shutdown
	async function shutdown() {
		console.log("Shutting down...");
		clearInterval(relayInterval);
		server.close();
		if (conn) await conn.close();
		db.close();
		await shutdownTelemetry();
		process.exit(0);
	}

	process.on("SIGINT", shutdown);
	process.on("SIGTERM", shutdown);
}

main().catch((err) => {
	console.error("Failed to start order-service:", err);
	process.exit(1);
});
