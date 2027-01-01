import { boardLink, fleet, library } from "../lib/fleet.mjs";
import { session } from "../lib/access.mjs";

// GET /api/open?id=<board> — the control page's Open link. The session rides
// in the cookie set at sign-in; answer with a redirect to the board's real
// address (board key / saved code added here, never shown on the page).
export default async (req) => {
  if (!session(req)) return new Response("Sign in to TV Control first, then try Open again.", { status: 401, headers: { "content-type": "text/plain" } });
  const id = new URL(req.url).searchParams.get("id") || "";
  const { codes, boards } = await library(fleet());
  const x = boards.find((y) => y.id === id);
  if (!x) return new Response("That screen is gone.", { status: 404, headers: { "content-type": "text/plain" } });
  let target = boardLink(x, codes);
  const month = new URL(req.url).searchParams.get("month") || "";
  if (month) {
    // Previous Months: same redirect, with the month attached so the board serves
    // its stored final snapshot. Only for boards with an archive viewer, and only
    // when a snapshot of that board was actually captured for that month.
    const plain = (t, s) => new Response(t, { status: s, headers: { "content-type": "text/plain" } });
    if (!/^\d{4}-\d{2}$/.test(month)) return plain("Bad month.", 400);
    if (!x.archive) return plain("That screen doesn't have a previous-months viewer yet.", 400);
    const entry = await fleet().get("archive/" + month, { type: "json" });
    if (!entry || !(entry.boards || []).some((y) => y.id === x.id)) return plain("No snapshot of that screen was captured for that month.", 404);
    const u = new URL(target);
    u.searchParams.set("month", month);
    target = u.href;
  }
  return new Response(null, { status: 302, headers: { location: target, "cache-control": "no-store" } });
};
export const config = { path: "/api/open", method: "GET" };
