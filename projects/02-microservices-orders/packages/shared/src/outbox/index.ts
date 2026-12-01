import type { Database } from "bun:sqlite";
import type { Channel } from "amqplib";

export function createOutboxTable(db: Database): void {
	db.run(`
		CREATE TABLE IF NOT EXISTS outbox (
			id          INTEGER PRIMARY KEY AUTOINCREMENT,
			exchange    TEXT NOT NULL,
			routing_key TEXT NOT NULL,
			payload     TEXT NOT NULL,
			created_at  TEXT NOT NULL DEFAULT (datetime('now')),
			published_at TEXT
		)
	`);
}

export function insertOutbox(
	db: Database,
	exchange: string,
	routingKey: string,
	payload: unknown,
): number {
	const stmt = db.prepare(
		`INSERT INTO outbox (exchange, routing_key, payload) VALUES (?, ?, ?)`,
	);
	const result = stmt.run(exchange, routingKey, JSON.stringify(payload));
	return Number(result.lastInsertRowid);
}

export function pollOutbox(db: Database, channel: Channel): number {
	const rows = db
		.query(
			"SELECT id, exchange, routing_key, payload FROM outbox WHERE published_at IS NULL",
		)
		.all() as Array<{
		id: number;
		exchange: string;
		routing_key: string;
		payload: string;
	}>;

	if (rows.length === 0) return 0;

	let published = 0;
	const markStmt = db.prepare(
		"UPDATE outbox SET published_at = datetime('now') WHERE id = ?",
	);

	for (const row of rows) {
		const content = Buffer.from(row.payload, "utf-8");
		channel.publish(row.exchange, row.routing_key, content, {
			persistent: true,
			contentType: "application/json",
		});
		markStmt.run(row.id);
		published++;
	}

	return published;
}
