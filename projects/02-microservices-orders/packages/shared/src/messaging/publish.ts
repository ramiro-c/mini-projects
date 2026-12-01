import crypto from "node:crypto";
import type { Channel } from "amqplib";

export function publish(
	channel: Channel,
	exchange: string,
	routingKey: string,
	payload: unknown,
): void {
	const content = Buffer.from(JSON.stringify(payload));
	channel.publish(exchange, routingKey, content, {
		persistent: true,
		contentType: "application/json",
		messageId: crypto.randomUUID(),
	});
}
