import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getStore } from "@netlify/blobs";

const scryptAsync = promisify(scrypt);

// Individual TV Control accounts, stored in Netlify Blobs (store: lewis-tv-users).
// Passwords are never stored in plain text: each record holds a random salt and a
// scrypt hash. Records: user/<username> -> { u, role, active, salt, hash, createdAt, updatedAt }
export const usersStore = () => getStore({ name: "lewis-tv-users", consistency: "strong" });

export const normUser = (u) => String(u || "").trim().toLowerCase();
export const validUser = (u) => /^[a-z0-9][a-z0-9._-]{2,31}$/.test(u);
export const validPassword = (p) => typeof p === "string" && p.length >= 8 && p.length <= 72;
export const validRole = (r) => (r === "admin" ? "admin" : "user");

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return { salt: salt.toString("base64"), hash: Buffer.from(hash).toString("base64") };
}

export async function verifyPassword(password, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  try {
    const hash = await scryptAsync(String(password || ""), Buffer.from(rec.salt, "base64"), 64);
    const want = Buffer.from(rec.hash, "base64");
    return hash.length === want.length && timingSafeEqual(hash, want);
  } catch { return false; }
}

export const publicUser = (rec) => rec ? { username: rec.u, role: rec.role === "admin" ? "admin" : "user", active: rec.active !== false, createdAt: rec.createdAt || null } : null;

export async function findUser(username) {
  const u = normUser(username);
  if (!validUser(u)) return null;
  return (await usersStore().get("user/" + u, { type: "json" })) || null;
}

export async function listUsers() {
  const store = usersStore();
  const { blobs } = await store.list({ prefix: "user/" });
  const recs = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return recs.filter(Boolean).map(publicUser).sort((a, b) => a.username.localeCompare(b.username));
}

export async function createUser(username, password, role) {
  const u = normUser(username);
  if (!validUser(u)) throw new Error("Usernames are 3-32 characters: lowercase letters, numbers, dot, dash or underscore.");
  if (!validPassword(password)) throw new Error("Passwords need at least 8 characters.");
  const store = usersStore();
  if (await store.get("user/" + u, { type: "json" })) throw new Error("That username is already taken.");
  const { salt, hash } = await hashPassword(password);
  const rec = { u, role: validRole(role), active: true, salt, hash, createdAt: Date.now(), updatedAt: Date.now() };
  await store.setJSON("user/" + u, rec);
  return publicUser(rec);
}

export async function setUserPassword(username, password) {
  const u = normUser(username);
  if (!validPassword(password)) throw new Error("Passwords need at least 8 characters.");
  const store = usersStore();
  const rec = await store.get("user/" + u, { type: "json" });
  if (!rec) throw new Error("That user no longer exists.");
  const { salt, hash } = await hashPassword(password);
  rec.salt = salt; rec.hash = hash; rec.updatedAt = Date.now();
  await store.setJSON("user/" + u, rec);
  return publicUser(rec);
}

export async function setUserActive(username, active) {
  const store = usersStore();
  const u = normUser(username);
  const rec = await store.get("user/" + u, { type: "json" });
  if (!rec) throw new Error("That user no longer exists.");
  rec.active = Boolean(active); rec.updatedAt = Date.now();
  await store.setJSON("user/" + u, rec);
  return publicUser(rec);
}

export async function removeUser(username) {
  await usersStore().delete("user/" + normUser(username));
}
