import { allowed } from "../lib/access.mjs";
import { env, json, same } from "../lib/fleet.mjs";
import {
  loadSettings,
  publicSettings,
  sanitizeSettings,
  screensaverStore,
  SETTINGS_KEY,
} from "../lib/screensaver.mjs";

// Screensaver settings endpoint, following the existing Netlify Functions v2
// pattern (default export + config.path, Response via the shared json()).
// GET is player-facing (no control PIN), like tv-rev / tv-checkin: if a
// board key is supplied it must match TV_BOARD_KEY.
// POST requires the same control authentication as the other control actions.
export const config = { path: "/api/screensaver-settings" };

export default async (req) => {
  try {
    if (req.method === "GET") {
      const board = new URL(req.url).searchParams.get("board");
      const key = env("TV_BOARD_KEY");
      if (board && key && !same(board, key)) return json({ ok: false, error: "bad board key" }, 401);
      return json({ ok: true, ...(await publicSettings()) });
    }
    if (req.method === "POST") {
      if (!allowed(req)) return json({ ok: false, error: "unauthorized" }, 401);
      const input = await req.json().catch(() => null);
      if (!input || typeof input !== "object") return json({ ok: false, error: "invalid JSON" }, 400);
      const saved = sanitizeSettings(input, await loadSettings());
      await screensaverStore().set(SETTINGS_KEY, JSON.stringify(saved));
      return json({ ok: true, ...(await publicSettings()) });
    }
    return json({ ok: false, error: "method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
  }
};
