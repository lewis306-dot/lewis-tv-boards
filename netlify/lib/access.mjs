import { createHash, createHmac, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { env, same } from "./fleet.mjs";
import { findUser, verifyPassword } from "./users.mjs";

// TV Control sign-in. Two ways in:
//  1. Individual accounts (see users.mjs) — username + password, each person their own.
//  2. The original control code (TV_CONTROL_PIN, 6 to 12 digits) as the bootstrap /
//     recovery admin sign-in: username "admin", password = the control code.
// Sessions are signed tokens (HMAC with TV_CONTROL_SECRET) carrying the username,
// role and a 30-day expiry. Changing TV_CONTROL_SECRET signs everyone out.
export const LIMITS = { perAddress: 10, minutes: 15, perDay: 100 };
export const pin = () => (/^\d{6,12}$/.test(env("TV_CONTROL_PIN")) ? env("TV_CONTROL_PIN") : "");
export const configured = () => Boolean(env("TV_CONTROL_SECRET").length >= 24);
const secret = () => env("TV_CONTROL_SECRET");

const b64 = (s) => Buffer.from(s).toString("base64url");
export function issueToken(username, role) {
  const payload = b64(JSON.stringify({ u: username, role: role === "admin" ? "admin" : "user", exp: Date.now() + 30 * 86400000 }));
  const sig = createHmac("sha256", secret()).update("session:" + payload).digest("base64url");
  return payload + "." + sig;
}

// The pre-accounts token: HMAC of the control code. Still accepted so anyone
// already signed in on a browser is not kicked out by this change.
export const legacyToken = () => pin() ? createHmac("sha256", secret()).update("control:" + pin()).digest("hex") : "";

export function session(req) {
  if (!configured()) return null;
  let t = String(req.headers.get("x-control-token") || "");
  if (!t) {
    const m = /(?:^|;\s*)tvcontrol=([^;]*)/.exec(req.headers.get("cookie") || "");
    if (m) { try { t = decodeURIComponent(m[1]); } catch { t = ""; } }
  }
  if (!t) return null;
  if (pin() && same(t, legacyToken())) return { username: "admin", role: "admin", via: "code" };
  const [payload, sig] = t.split(".");
  if (!payload || !sig) return null;
  const want = createHmac("sha256", secret()).update("session:" + payload).digest("base64url");
  if (!same(sig, want)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!s.u || !s.exp || s.exp < Date.now()) return null;
    return { username: String(s.u), role: s.role === "admin" ? "admin" : "user", via: "user" };
  } catch { return null; }
}
export const allowed = (req) => Boolean(session(req));

// Checks a sign-in attempt. Returns { username, role } or null.
// The control code only works with the username "admin", and only when it is set up.
export async function authenticate(username, password) {
  const u = String(username || "").trim().toLowerCase();
  if (u === "admin" && pin() && same(String(password || ""), pin())) return { username: "admin", role: "admin" };
  const rec = await findUser(u);
  if (!rec || rec.active === false) return null;
  if (!(await verifyPassword(password, rec))) return null;
  return { username: rec.u, role: rec.role === "admin" ? "admin" : "user" };
}

// Each try is written down before the password is checked, so firing many at once can't slip past the limit.
const today = () => new Date().toISOString().slice(0, 10);
export async function startTry(ip) {
  const store = getStore({ name: "lewis-tv-access", consistency: "strong" });
  const who = createHash("sha256").update(env("TV_CONTROL_SECRET") + (ip || "unknown")).digest("hex").slice(0, 16);
  const key = `try/${today()}/${who}/${Date.now()}-${randomUUID().slice(0, 8)}`;
  await store.set(key, "1");
  const { blobs } = await store.list({ prefix: "try/" });
  const old = blobs.filter((b) => b.key.split("/")[1] < today());
  const now = blobs.filter((b) => b.key.split("/")[1] === today());
  const since = Date.now() - LIMITS.minutes * 60000;
  const mine = now.filter((b) => b.key.split("/")[2] === who && Number(b.key.split("/")[3].split("-")[0]) >= since);
  const blocked = now.length > LIMITS.perDay ? "day" : mine.length > LIMITS.perAddress ? "address" : "";
  if (blocked) await store.delete(key);
  await Promise.all(old.slice(0, 50).map((b) => store.delete(b.key)));
  return { blocked, clear: () => store.delete(key) };
}
