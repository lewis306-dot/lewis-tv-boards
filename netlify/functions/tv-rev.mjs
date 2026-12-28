import { fleet, getRev } from "../lib/fleet.mjs";

// GET /api/tv/rev: has anything changed? Every TV asks this often, so the answer is shared for 15 seconds
// across all of them instead of running once per TV.
export default async () => {
  const rev = await getRev(fleet());
  return new Response(JSON.stringify({ rev }), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": "public, s-maxage=15"
    }
  });
};
export const config = { path: "/api/tv/rev", method: "GET" };
