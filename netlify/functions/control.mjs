import { randomUUID } from "node:crypto";
import { STORES, boardLink, bumpRev, clean, fleet, json, library, validId } from "../lib/fleet.mjs";
import { LIMITS, authenticate, configured, issueToken, session, startTry } from "../lib/access.mjs";
import { createUser, findUser, listUsers, normUser, removeUser, setUserActive, setUserPassword, verifyPassword } from "../lib/users.mjs";

const readAll = async (store, prefix) => {
  const { blobs } = await store.list({ prefix });
  const vals = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return blobs.map((b, i) => [b.key.slice(prefix.length), vals[i]]).filter((x) => x[1]);
};
const oops = (m, s = 400) => json({ error: m }, s);
const pickStore = (s) => (STORES.includes(s) ? s : STORES[0]);
const seconds = (n, d) => Math.min(3600, Math.max(10, Math.round(Number(n)) || d));

function screensFrom(list, boards) {
  return (Array.isArray(list) ? list : []).slice(0, 25).flatMap((s) => {
    const b = boards.find((x) => x.id === (s && s.id));
    return b ? [{ id: b.id, dwell: seconds(s.dwell, b.dwell) }] : [];
  }).filter((s, i, a) => a.findIndex((x) => x.id === s.id) === i);
}
function webLink(v) {
  let u;
  try { u = new URL(String(v || "").trim()); } catch { return ""; }
  return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
}

// Some sites refuse to be shown inside another page; catch that here instead of on 50 TVs.
async function refusesFrames(url) {
  if (/\.(png|jpe?g|webp|gif|mp4|webm)(\?|$)/i.test(url)) return false;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    await r.body?.cancel();
    const csp = r.headers.get("content-security-policy") || "", rule = /frame-ancestors([^;]*)/i.exec(csp);
    return rule ? !/\*(\s|$)|https:(\s|$)/.test(rule[1].trim()) : Boolean(r.headers.get("x-frame-options"));
  } catch { return false; }
}

async function state(store, me) {
  const [tvs, seen, pending, lib, beats, arch] = await Promise.all([readAll(store, "tv/"), readAll(store, "seen/"), readAll(store, "pending/"), library(store), readAll(store, "beat/"), readAll(store, "archive/")]);
  const last = Object.fromEntries(seen), beatAt = Object.fromEntries(beats.map(([k, v]) => [k, (v && v.at) || 0])), now = Date.now();
  const stale = pending.filter(([, p]) => now - p.at > 2 * 86400000);
  await Promise.all(stale.map(([k]) => store.delete("pending/" + k)));
  return {
    now, stores: STORES, me: me || null,
    archive: arch.map(([, v]) => ({ month: v.month, boards: (v.boards || []).map((x) => x.id) })).sort((a, b) => (a.month < b.month ? 1 : -1)),
    boards: lib.boards.map((b) => ({ id: b.id, name: b.name, sub: b.sub || "", group: b.group, url: b.url, dwell: b.dwell, password: !!b.password, archive: !!b.archive, extra: lib.extra.includes(b), saved: !!lib.codes[b.id] })),
    tvs: tvs.map(([id, t]) => ({ id, name: t.name, store: t.store, screens: t.screens, seen: last[id] || null, beat: beatAt[id] || 0 })),
    waiting: pending.filter(([, p]) => now - p.at < 15 * 60000).map(([code, p]) => ({ code, at: p.at, model: p.model, app: p.app }))
  };
}

// POST /api/control { do, ... }
export default async (req, context) => {
  let b = {};
  try { b = (await req.json()) || {}; } catch {}

  if (b.do === "unlock") {
    if (!configured()) return oops("Sign-in is not set up yet. Add TV_CONTROL_SECRET in Netlify and redeploy.", 503);
    const username = String(b.username || "").trim(), password = String(b.password ?? b.pin ?? "");
    if (!username || !password) return oops("Enter your username and password.");
    const t = await startTry(context?.ip);
    if (t.blocked) return oops(t.blocked === "day" ? "Too many wrong tries today. Try again tomorrow." : `Too many wrong tries. Wait ${LIMITS.minutes} minutes.`, 429);
    const who = await authenticate(username, password);
    if (!who) return oops("That username or password didn't work.", 401);
    await t.clear();
    return json({ token: issueToken(who.username, who.role), me: who });
  }
  const me = session(req);
  if (!me) return oops("Sign in first.", 401);
  const isAdmin = me.role === "admin";

  // ---- individual accounts ----
  if (b.do === "users" || b.do === "addUser" || b.do === "resetPassword" || b.do === "setUserActive" || b.do === "removeUser") {
    if (!isAdmin) return oops("Only an admin can manage users.", 403);
    try {
      if (b.do === "users") return json({ users: await listUsers(), me });
      if (b.do === "addUser") return json({ users: [await createUser(b.username, b.password, b.role)], me });
      if (b.do === "resetPassword") { await setUserPassword(b.username, b.password); return json({ ok: true, me }); }
      if (b.do === "setUserActive") {
        if (normUser(b.username) === me.username && !b.active) return oops("You can't turn off your own account.");
        await setUserActive(b.username, b.active); return json({ ok: true, me });
      }
      if (b.do === "removeUser") {
        if (normUser(b.username) === me.username) return oops("You can't remove your own account.");
        await removeUser(b.username); return json({ ok: true, me });
      }
    } catch (e) { return oops(e.message || "Something went wrong."); }
  }
  if (b.do === "changePassword") {
    if (me.via === "code" || me.username === "admin") return oops("You're signed in with the control code, which is changed in Netlify, not here.");
    try {
      const rec = await findUser(me.username);
      if (!rec || !(await verifyPassword(b.current, rec))) return oops("Your current password didn't match.", 401);
      await setUserPassword(me.username, b.password);
      return json({ ok: true, me });
    } catch (e) { return oops(e.message || "Something went wrong."); }
  }

  const store = fleet();
  const lib = () => library(store);
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter(validId).slice(0, 200);
  const each = async (change) => {
    const got = await Promise.all(ids.map(async (id) => {
      const tv = await store.get("tv/" + id, { type: "json" });
      if (!tv) return false;
      await store.setJSON("tv/" + id, { ...tv, ...change(tv) });
      return true;
    }));
    return got.filter(Boolean).length;
  };

  switch (b.do) {
    case "state": return json(await state(store, me));

    case "open": {
      // The control page's Open button: hand back the address a TV would open
      // (board key / saved code added here on the server), never the raw URL.
      const { codes, boards } = await lib();
      const x = boards.find((y) => y.id === b.id);
      if (!x) return oops("That screen is gone.", 404);
      return json({ url: boardLink(x, codes) });
    }

    case "openArchive": {
      // Previous Months: the same keyed address as Open, plus ?month=YYYY-MM so the
      // board serves its stored final snapshot for that month instead of the live feed.
      const month = String(b.month || "");
      if (!/^\d{4}-\d{2}$/.test(month)) return oops("Bad month.", 400);
      const { codes, boards } = await lib();
      const x = boards.find((y) => y.id === b.id);
      if (!x) return oops("That screen is gone.", 404);
      if (!x.archive) return oops("That screen doesn't have a previous-months viewer yet.", 400);
      const entry = await store.get("archive/" + month, { type: "json" });
      if (!entry || !(entry.boards || []).some((y) => y.id === x.id)) return oops("No snapshot of that screen was captured for that month.", 404);
      const u = new URL(boardLink(x, codes));
      u.searchParams.set("month", month);
      return json({ url: u.href });
    }

    case "add": {
      const code = clean(b.code, 8).toUpperCase(), name = clean(b.name, 40);
      if (!name) return oops("Give this TV a name.");
      const p = /^[2-9B-Z]{5}$/.test(code) ? await store.get("pending/" + code, { type: "json" }) : null;
      if (!p) return oops("No TV is showing that code. Check the code on the TV and try again.", 404);
      await store.setJSON("tv/" + p.id, { name, store: pickStore(b.store), screens: screensFrom(b.screens, (await lib()).boards) });
      await store.delete("pending/" + code);
      break;
    }
    case "rename": {
      const name = clean(b.name, 40);
      if (!name) return oops("Give this TV a name.");
      if (!(await each(() => ({ name, store: pickStore(b.store) })))) return oops("That TV was removed.", 404);
      break;
    }
    case "screens": {
      const screens = screensFrom(b.screens, (await lib()).boards);
      if (!screens.length) return oops("Pick at least one screen.");
      if (!(await each(() => ({ screens })))) return oops("Those TVs were removed.", 404);
      break;
    }
    case "command": {
      if (!["reload", "identify"].includes(b.cmd)) return oops("Unknown command.");
      await each(() => ({ cmd: { type: b.cmd, at: Date.now() } }));
      break;
    }
    case "remove":
      await Promise.all(ids.flatMap((id) => [store.delete("tv/" + id), store.delete("seen/" + id)]));
      break;

    case "addBoard": {
      const { extra, codes } = await lib();
      const name = clean(b.name, 40), url = webLink(b.url);
      if (!name) return oops("Give this screen a name.");
      if (!url) return oops("Use a full web address that starts with https://");
      if (await refusesFrames(url)) return oops("That website doesn't allow its pages to be shown on the TVs. If it has an \"embed\" link, try that instead.");
      extra.push({ id: "x-" + randomUUID().slice(0, 8), name, sub: clean(b.sub, 60), group: "Other", url, dwell: seconds(b.dwell, 30) });
      await store.setJSON("library", { extra, codes });
      break;
    }
    case "removeBoard": {
      const { extra, codes } = await lib();
      await store.setJSON("library", { extra: extra.filter((x) => x.id !== b.id), codes });
      break;
    }
    case "saveCode": {
      const { extra, codes, boards } = await lib();
      const x = boards.find((y) => y.id === b.id && y.password), v = String(b.code || "");
      if (!x) return oops("That screen doesn't use a code.");
      if (v && !/^\d{5}$/.test(v)) return oops("Enter all 5 digits.");
      if (v) codes[x.id] = v; else delete codes[x.id];
      await store.setJSON("library", { extra, codes });
      break;
    }
    default: return oops("Unknown request.");
  }
  await bumpRev(store);
  return json(await state(store, me));
};
export const config = { path: "/api/control", method: "POST" };
