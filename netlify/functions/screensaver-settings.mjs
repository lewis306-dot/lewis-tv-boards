import { allowed } from "../lib/access.mjs";
import { BOARD_KEY, same } from "../lib/fleet.mjs";
import {
  loadSettings,
  publicSettings,
  sanitizeSettings,
  screensaverStore,
  SETTINGS_KEY,
} from "../lib/screensaver.mjs";

// Screensaver settings endpoint, following the existing function conventions:
// lambda-style handler, json() helper, allowed() for control auth.
// GET is player-facing (no control PIN), like tv-rev / tv-checkin: if a
// board key is supplied it must match TV_BOARD_KEY.
// POST requires the same control authentication as the other control actions.
const json = (status, obj, extraHeaders = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  body: JSON.stringify(obj),
});

export const handler = async (event) => {
  try {
    const method = event.httpMethod || "GET";
    if (method === "GET") {
      const params = new URLSearchParams(event.queryStringParameters || {});
      const board = params.get("board");
      if (board && BOARD_KEY && !same(board, BOARD_KEY)) return json(401, { ok: false, error: "bad board key" });
      const settings = await publicSettings();
      return json(200, { ok: true, ...settings });
    }
    if (method === "POST") {
      if (!allowed(event)) return json(401, { ok: false, error: "unauthorized" });
      let input = {};
      try {
        input = JSON.parse(event.body || "{}");
      } catch {
        return json(400, { ok: false, error: "invalid JSON" });
      }
      const existing = await loadSettings();
      const saved = sanitizeSettings(input, existing);
      const store = screensaverStore();
      await store.set(SETTINGS_KEY, JSON.stringify(saved));
      const settings = await publicSettings();
      return json(200, { ok: true, ...settings });
    }
    return json(405, { ok: false, error: "method not allowed" });
  } catch (err) {
    return json(500, { ok: false, error: String(err && err.message ? err.message : err) });
  }
};
