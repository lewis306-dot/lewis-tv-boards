import { createHash, createHmac, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { env, same } from "./fleet.mjs";

// The control page changes what every TV shows, so it has its own code: TV_CONTROL_PIN, 6 to 12 digits.
// Changing the PIN signs everyone out.
export const LIMITS = { perAddress: 10, minutes: 15, perDay: 100 };
export const pin = () => (/^\d{6,12}$/.test(env("TV_CONTROL_PIN")) ? env("TV_CONTROL_PIN") : "");
export const configured = () => Boolean(pin() && env("TV_CONTROL_SECRET").length >= 24);
export const token = () => createHmac("sha256", env("TV_CONTROL_SECRET")).update("control:" + pin()).digest("hex");
export const allowed = (req) => configured() && same(req.headers.get("x-control-token"), token());

// Each try is written down before the code is checked, so firing many at once can't slip past the limit.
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
