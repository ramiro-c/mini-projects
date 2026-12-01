import type { Database } from "bun:sqlite";

export function createIdempotencyTable(db: Database): void {
	db.run(`
		CREATE TABLE IF NOT EXISTS idempotency (
			event_id     TEXT PRIMARY KEY,
			processed_at TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`);
}

export function isProcessed(db: Database, eventId: string): boolean {
	const row = db.query("SELECT 1 FROM idempotency WHERE event_id = ?").get(eventId);
	return row !== null;
}

export function markProcessed(db: Database, eventId: string): void {
	db.run("INSERT OR IGNORE INTO idempotency (event_id) VALUES (?)", [eventId]);
}
