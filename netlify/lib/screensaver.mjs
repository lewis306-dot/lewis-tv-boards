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
    sundaysOff: true,
    holidays: [],
    showClock: true,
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

function validHolidays(v, fallback) {
  if (!Array.isArray(v)) return fallback;
  const out = [];
  for (const d of v) {
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !out.includes(d)) out.push(d);
  }
  return out.sort();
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
    sundaysOff: input && typeof input.sundaysOff === "boolean" ? input.sundaysOff : (typeof base.sundaysOff === "boolean" ? base.sundaysOff : true),
    holidays: validHolidays(input && input.holidays, Array.isArray(base.holidays) ? base.holidays : []),
    showClock: input && typeof input.showClock === "boolean" ? input.showClock : (typeof base.showClock === "boolean" ? base.showClock : true),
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

function chicagoDateParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => {
    const p = parts.find((x) => x.type === type);
    return p ? p.value : "";
  };
  return { weekday: get("weekday"), date: get("year") + "-" + get("month") + "-" + get("day") };
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function isInWindow(nowMin, startMin, endMin) {
  if (startMin === endMin) return false;
  if (startMin < endMin) return nowMin >= startMin && nowMin < endMin;
  return nowMin >= startMin || nowMin < endMin;
}

export function computeActive(settings, now = new Date()) {
  if (settings.mode === "on") return true;
  if (settings.mode !== "scheduled") return false;
  // Day off: a Sunday (when sundaysOff is on) or a listed holiday shows the
  // screensaver for the whole Central day, whatever the nightly window says.
  const { weekday, date } = chicagoDateParts(now);
  if (settings.sundaysOff !== false && weekday === "Sun") return true;
  if (Array.isArray(settings.holidays) && settings.holidays.includes(date)) return true;
  return isInWindow(minutesInChicago(now), toMinutes(settings.start), toMinutes(settings.end));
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
