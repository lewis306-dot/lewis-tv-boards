import { env, fleet, json, same } from "../lib/fleet.mjs";

// Month-archive registry for TV Control's Previous Months tab (built Dec 31, 2026).
// The month-end snapshot job records each captured board here; the control page reads the
// index through its normal state call. Fleet store keys: archive/<YYYY-MM> ->
// { month, boards: [{ id, at, note }] }.
// Auth: header x-archive-token must equal TV_CONTROL_SECRET (fetched from this site's
// Netlify env vars by the job, never printed). GET returns the whole index; POST merges
// one month's captured boards (replacing same-id entries, so re-runs are safe).
const MONTH = /^\d{4}-\d{2}$/;

export default async (req) => {
  const secret = env("TV_CONTROL_SECRET");
  if (!secret) return json({ error: "Archive registry is not set up yet." }, 503);
  if (!same(req.headers.get("x-archive-token") || "", secret))
    return json({ error: "Unauthorized.", sentLength: (req.headers.get("x-archive-token") || "").trim().length, expectedLength: secret.length }, 401);
  const store = fleet();

  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "archive/" });
    const vals = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
    const months = blobs.map((b, i) => vals[i]).filter(Boolean).sort((a, b) => (a.month < b.month ? 1 : -1));
    return json({ ok: true, months });
  }

  if (req.method === "POST") {
    let b = {};
    try { b = (await req.json()) || {}; } catch {}
    const month = String(b.month || "");
    if (!MONTH.test(month)) return json({ error: "Bad month." }, 400);
    const incoming = (Array.isArray(b.boards) ? b.boards : [])
      .filter((x) => x && typeof x.id === "string" && x.id)
      .map((x) => ({ id: x.id, at: new Date().toISOString(), note: String(x.note || "").slice(0, 200) }));
    if (!incoming.length) return json({ error: "No boards to register." }, 400);
    const key = "archive/" + month;
    const cur = (await store.get(key, { type: "json" })) || { month, boards: [] };
    const byId = new Map((cur.boards || []).map((x) => [x.id, x]));
    for (const x of incoming) byId.set(x.id, x);
    const merged = { month, boards: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)) };
    await store.setJSON(key, merged);
    return json({ ok: true, month, boards: merged.boards.map((x) => x.id) });
  }

  return json({ error: "Method not allowed." }, 405);
};
export const config = { path: "/api/archive-register", method: ["GET", "POST"] };
