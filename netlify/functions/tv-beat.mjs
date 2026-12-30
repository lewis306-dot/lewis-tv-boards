import { fleet, json, validId } from "../lib/fleet.mjs";

// POST /api/tv/beat { id }
// Lightweight heartbeat from a TV page, about once a minute, so TV Control can
// tell a TV that has gone quiet from one that is simply between full check-ins
// (full check-ins are 5 minutes apart by day and 30 minutes apart at night).
// Records beat/<id> = { at } in the fleet store; writes are throttled to one
// per TV per 30 seconds. This never bumps the fleet rev, so beats alone never
// make TVs reload or re-check-in.
export default async (req) => {
  let b = {};
  try { b = await req.json(); } catch {}
  if (!b || !validId(b.id)) return json({ error: "Bad request." }, 400);
  const store = fleet(), now = Date.now();
  const last = await store.get("beat/" + b.id, { type: "json" });
  if (!last || now - (last.at || 0) > 30000) await store.setJSON("beat/" + b.id, { at: now });
  return json({ ok: true, at: now });
};
export const config = {
  path: "/api/tv/beat", method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 400 }
};
