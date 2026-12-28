import { allowed } from "../lib/access.mjs";
import { json } from "../lib/fleet.mjs";
import {
  loadPhotoMeta,
  loadSettings,
  MAX_PHOTO_BYTES,
  PHOTO_KEY,
  PHOTO_META_KEY,
  screensaverStore,
  SETTINGS_KEY,
} from "../lib/screensaver.mjs";

// Screensaver photo endpoint, following the existing Netlify Functions v2
// pattern (default export + config.path, Response via the shared json()).
// GET is public (the TV player and the control preview use it); it streams
// the stored bytes with the stored content type. 404 when no photo is stored.
// POST / DELETE require the same control authentication as the other
// control actions. Upload is a base64 JSON body: { data, contentType }.
export const config = { path: "/api/screensaver-photo" };

const ALLOWED_TYPES = ["image/jpeg", "image/png"];

export default async (req) => {
  try {
    const store = screensaverStore();
    if (req.method === "GET") {
      const meta = await loadPhotoMeta();
      if (!meta || !meta.version) return json({ ok: false, error: "no photo stored" }, 404);
      const buf = await store.get(PHOTO_KEY, { type: "arrayBuffer" });
      if (!buf) return json({ ok: false, error: "no photo stored" }, 404);
      return new Response(buf, {
        headers: {
          "content-type": meta.contentType || "image/jpeg",
          "cache-control": "public, max-age=86400, immutable",
        },
      });
    }
    if (req.method === "POST") {
      if (!allowed(req)) return json({ ok: false, error: "unauthorized" }, 401);
      const input = await req.json().catch(() => null);
      if (!input || typeof input !== "object") return json({ ok: false, error: "invalid JSON" }, 400);
      if (!ALLOWED_TYPES.includes(input.contentType)) {
        return json({ ok: false, error: "only JPEG or PNG images are accepted" }, 400);
      }
      let data = typeof input.data === "string" ? input.data : "";
      const comma = data.indexOf(",");
      if (data.startsWith("data:") && comma >= 0) data = data.slice(comma + 1);
      if (!data) return json({ ok: false, error: "no image data" }, 400);
      const bytes = Buffer.from(data, "base64");
      if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) {
        return json({ ok: false, error: "image must be under 8 MB" }, 400);
      }
      const version = Date.now();
      const exact = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      await store.set(PHOTO_KEY, exact);
      await store.set(PHOTO_META_KEY, JSON.stringify({ contentType: input.contentType, version }));
      const settings = await loadSettings();
      settings.photoVersion = version;
      settings.updatedAt = new Date().toISOString();
      await store.set(SETTINGS_KEY, JSON.stringify(settings));
      return json({ ok: true, photoVersion: version, photoUrl: "/api/screensaver-photo?v=" + version });
    }
    if (req.method === "DELETE") {
      if (!allowed(req)) return json({ ok: false, error: "unauthorized" }, 401);
      await store.delete(PHOTO_KEY);
      await store.delete(PHOTO_META_KEY);
      const settings = await loadSettings();
      settings.photoVersion = null;
      settings.updatedAt = new Date().toISOString();
      await store.set(SETTINGS_KEY, JSON.stringify(settings));
      return json({ ok: true, photoVersion: null, photoUrl: null });
    }
    return json({ ok: false, error: "method not allowed" }, 405);
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
  }
};
