import { getStore } from "@netlify/blobs";

// Screensaver settings + photo, stored in Netlify Blobs.
// Kept in its own store so nothing in the fleet / playlist stores is touched.
export const SETTINGS_KEY = "settings.json";
export const PHOTO_KEY = "photo";
export const PHOTO_META_KEY = "photo.json";
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export function screensaverStore() {
  return getStore({ name: "lewis-tv-screensaver", consistency: "strong" });
}

export function defaultSettings() {
  return {
    mode: "scheduled",
    start: "20:00",
    end: "06:00",
    headline: "Lewis Automotive Group",
    subtext: "",
    photoVersion: null,
    updatedAt: new Date().toISOString(),
  };
}

function validTime(v, fallback) {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback;
}

function validText(v, fallback, max) {
  if (typeof v !== "string") return fallback;
  return v.slice(0, max);
}

export function sanitizeSettings(input, existing) {
  const base = existing || defaultSettings();
  const mode = input && ["scheduled", "on", "off"].includes(input.mode) ? input.mode : base.mode;
  return {
    mode,
    start: validTime(input && input.start, base.start),
    end: validTime(input && input.end, base.end),
    headline: validText(input && input.headline, base.headline, 120),
    subtext: validText(input && input.subtext, base.subtext, 200),
    photoVersion: (input && typeof input.photoVersion === "number" ? input.photoVersion : base.photoVersion ?? null),
    updatedAt: new Date().toISOString(),
  };
}

export async function loadSettings() {
  const store = screensaverStore();
  try {
    const raw = await store.get(SETTINGS_KEY, { type: "text" });
    if (!raw) return defaultSettings();
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return sanitizeSettings(parsed, defaultSettings());
  } catch {
    return defaultSettings();
  }
}

export async function loadPhotoMeta() {
  const store = screensaverStore();
  try {
    const raw = await store.get(PHOTO_META_KEY, { type: "text" });
    if (!raw) return null;
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

function minutesInChicago(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour").value);
  const minute = Number(parts.find((p) => p.type === "minute").value);
  return hour * 60 + minute;
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function computeActive(settings, now = new Date()) {
  if (settings.mode === "on") return true;
  if (settings.mode !== "scheduled") return false;
  const nowMin = minutesInChicago(now);
  const start = toMinutes(settings.start);
  const end = toMinutes(settings.end);
  if (start === end) return false;
  if (start < end) return nowMin >= start && nowMin < end;
  // Window crosses midnight, e.g. 20:00-06:00.
  return nowMin >= start || nowMin < end;
}

export async function publicSettings(now = new Date()) {
  const settings = await loadSettings();
  const meta = await loadPhotoMeta();
  const photoVersion = meta && meta.version ? meta.version : settings.photoVersion;
  return {
    ...settings,
    photoVersion: photoVersion || null,
    active: computeActive(settings, now),
    photoUrl: photoVersion ? `/api/screensaver-photo?v=${photoVersion}` : null,
  };
}
