import { boardLink, clean, codeFor, fleet, getRev, json, library, validId } from "../lib/fleet.mjs";

// POST /api/tv/checkin { id, showing, locked, engine, app, model, size, next }
// A TV that hasn't been added gets a code to put on screen; one that has gets its screens.
export default async (req) => {
  let b = {};
  try { b = await req.json(); } catch {}
  if (!b || !validId(b.id)) return json({ error: "Bad request." }, 400);
  const store = fleet(), now = Date.now();
  const info = {
    at: now,
    next: Math.min(3600, Math.max(10, Number(b.next) || 300)),
    showing: clean(b.showing, 60),
    engine: clean(b.engine, 12), model: clean(b.model, 40), size: clean(b.size, 16), app: b.app === true,
    locked: (Array.isArray(b.locked) ? b.locked : []).slice(0, 20).map((s) => clean(s, 60))
  };

  const [tv, rev] = await Promise.all([store.get("tv/" + b.id, { type: "json" }), getRev(store)]);
  if (!tv) {
    const code = codeFor(b.id), key = "pending/" + code;
    const was = await store.get(key, { type: "json" });
    if (!was || was.id !== b.id || now - was.at > 5 * 60000) await store.setJSON(key, { id: b.id, ...info });
    return json({ added: false, code, rev });
  }

  const [lib] = await Promise.all([library(store), store.setJSON("seen/" + b.id, info)]);
  const screens = tv.screens.flatMap((s) => {
    const x = lib.boards.find((y) => y.id === s.id);
    return x ? [{ id: x.id, name: x.name, url: boardLink(x, lib.codes), dwell: s.dwell || x.dwell, restart: !!x.restart, password: !!x.password }] : [];
  });
  return json({ added: true, name: tv.name, rev, screens, cmd: tv.cmd ? { ...tv.cmd, age: now - tv.cmd.at } : null });
};
export const config = {
  path: "/api/tv/checkin", method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 400 }
};
