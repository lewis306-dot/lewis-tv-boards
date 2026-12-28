import { allowed } from "../lib/access.mjs";
import {
  loadPhotoMeta,
  loadSettings,
  MAX_PHOTO_BYTES,
  PHOTO_KEY,
  PHOTO_META_KEY,
  screensaverStore,
  SETTINGS_KEY,
} from "../lib/screensaver.mjs";

// Screensaver photo endpoint, following the existing function conventions.
// GET is public (the TV player and the control preview use it); it streams
// the stored bytes with the stored content type. 404 when no photo is stored.
// POST / DELETE require the same control authentication as the other
// control actions. Upload is a base64 JSON body: { data, contentType }.
const json = (status, obj, extraHeaders = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  body: JSON.stringify(obj),
});

const ALLOWED_TYPES = ["image/jpeg", "image/png"];

export const handler = async (event) => {
  try {
    const method = event.httpMethod || "GET";
    const store = screensaverStore();
    if (method === "GET") {
      const meta = await loadPhotoMeta();
      if (!meta || !meta.version) return json(404, { ok: false, error: "no photo stored" });
      const buf = await store.get(PHOTO_KEY, { type: "arrayBuffer" });
      if (!buf) return json(404, { ok: false, error: "no photo stored" });
      return {
        statusCode: 200,
        headers: {
          "Content-Type": meta.contentType || "image/jpeg",
          "Cache-Control": "public, max-age=86400, immutable",
        },
        body: Buffer.from(buf).toString("base64"),
        isBase64Encoded: true,
      };
    }
    if (method === "POST") {
      if (!allowed(event)) return json(401, { ok: false, error: "unauthorized" });
      let input = {};
      try {
        input = JSON.parse(event.body || "{}");
      } catch {
        return json(400, { ok: false, error: "invalid JSON" });
      }
      const contentType = input.contentType;
      if (!ALLOWED_TYPES.includes(contentType)) {
        return json(400, { ok: false, error: "only JPEG or PNG images are accepted" });
      }
      let data = typeof input.data === "string" ? input.data : "";
      const comma = data.indexOf(",");
      if (data.startsWith("data:") && comma >= 0) data = data.slice(comma + 1);
      if (!data) return json(400, { ok: false, error: "no image data" });
      const bytes = Buffer.from(data, "base64");
      if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) {
        return json(400, { ok: false, error: "image must be under 8 MB" });
      }
      const version = Date.now();
      await store.set(PHOTO_KEY, bytes);
      await store.set(PHOTO_META_KEY, JSON.stringify({ contentType, version }));
      const settings = await loadSettings();
      settings.photoVersion = version;
      settings.updatedAt = new Date().toISOString();
      await store.set(SETTINGS_KEY, JSON.stringify(settings));
      return json(200, { ok: true, photoVersion: version, photoUrl: `/.netlify/functions/screensaver-photo?v=${version}` });
    }
    if (method === "DELETE") {
      if (!allowed(event)) return json(401, { ok: false, error: "unauthorized" });
      await store.delete(PHOTO_KEY);
      await store.delete(PHOTO_META_KEY);
      const settings = await loadSettings();
      settings.photoVersion = null;
      settings.updatedAt = new Date().toISOString();
      await store.set(SETTINGS_KEY, JSON.stringify(settings));
      return json(200, { ok: true, photoVersion: null, photoUrl: null });
    }
    return json(405, { ok: false, error: "method not allowed" });
  } catch (err) {
    return json(500, { ok: false, error: String(err && err.message ? err.message : err) });
  }
};
