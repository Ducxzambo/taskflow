import type { RequestHandler } from "express";

type RateLimitOptions = {
  maxRequests: number;
  windowMs: number;
  maxClients?: number;
  now?: () => number;
};

export function createAuthRateLimit({
  maxRequests,
  windowMs,
  maxClients = 4096,
  now = () => performance.now(),
}: RateLimitOptions): RequestHandler {
  const clients = new Map<string, { requests: number; expiresAt: number }>();

  return (request, response, next) => {
    const timestamp = now();

    // Fixed windows created with a monotonic clock expire in insertion order.
    for (const [key, client] of clients) {
      if (client.expiresAt > timestamp) break;
      clients.delete(key);
    }

    const peer = request.socket.remoteAddress ?? "";
    const key = peer.startsWith("::ffff:") ? peer.slice(7) : peer;
    let client = clients.get(key);

    if (!client && clients.size < maxClients) {
      client = { requests: 0, expiresAt: timestamp + windowMs };
      clients.set(key, client);
    }

    if (client && client.requests < maxRequests) {
      client.requests++;
      next();
      return;
    }

    // At capacity, keep active counters and wait for the first free slot.
    const retryAt = client?.expiresAt ?? clients.values().next().value?.expiresAt ?? timestamp + windowMs;
    const retryAfter = Math.max(1, Math.ceil((retryAt - timestamp) / 1000));
    response.set("Retry-After", String(retryAfter));
    response.status(429).json({
      success: false,
      message: "Too many requests",
    });
  };
}
