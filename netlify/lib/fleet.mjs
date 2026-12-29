import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { BOARDS } from "./boards.mjs";

// Everything about the TVs lives in one store:
//   tv/<id>         name, store and screens (written only by the control page)
//   seen/<id>       last check-in (written only by that TV)
//   pending/<code>  a TV waiting to be added
//   library         extra screens and saved board codes
//   rev             changes whenever the control page saves something; TVs watch this
export const fleet = () => getStore({ name: "lewis-tv-fleet", consistency: "strong" });

export const STORES = ["Lewis Ford", "Lewis CDJR", "Springdale Ford", "Supercenter", "Farm", "Commercial Truck Shop", "Recon"];
export const env = (k) => (process.env[k] || "").trim();
export const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra } });
export function same(a, b) {
  if (!a || !b) return false;
  const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(x, y);
}

const ID = /^[A-Za-z0-9_-]{8,80}$/;
export const validId = (id) => typeof id === "string" && ID.test(id);
export const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Code shown on a new TV. Same TV, same code. No 0/O, 1/I/L, or vowels.
const ABC = "23456789BCDFGHJKMNPQRSTVWXZ";
export function codeFor(id) {
  const h = createHmac("sha256", env("TV_CONTROL_SECRET") || "lewis-tv").update("pair:" + id).digest();
  let out = "";
  for (let i = 0; i < 5; i++) out += ABC[h.readUInt32BE(i * 4) % ABC.length];
  return out;
}

export async function library(store = fleet()) {
  const lib = (await store.get("library", { type: "json" })) || {};
  const extra = Array.isArray(lib.extra) ? lib.extra : [];
  return { extra, codes: lib.codes || {}, boards: [...BOARDS, ...extra] };
}

// The address a TV opens, with the board's key added on the server so the control page never shows it.
export function boardLink(b, codes) {
  const key = codes[b.id] || (b.shared ? env("TV_BOARD_KEY") : "");
  if (!key) return b.url;
  const u = new URL(b.url);
  u.searchParams.set("key", key);
  return u.href;
}

export const bumpRev = async (store) => store.set("rev", Date.now().toString(36));
export const getRev = async (store) => (await store.get("rev")) || "0";
