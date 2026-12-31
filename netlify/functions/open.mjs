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
  return new Response(null, { status: 302, headers: { location: boardLink(x, codes), "cache-control": "no-store" } });
};
export const config = { path: "/api/open", method: "GET" };
