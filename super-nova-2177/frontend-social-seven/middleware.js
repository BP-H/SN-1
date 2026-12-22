import { NextResponse } from "next/server";
import { creatorRoute, mainOrigin, profilePath, segment, siteHost } from "./utils/profileAddresses.mjs";

const privateHeaders = { "Cache-Control": "private, no-store", "Vercel-CDN-Cache-Control": "no-store" };

function unavailable(status) {
  return new NextResponse(status === 404
    ? "This address has no connected SuperNova profile."
    : "Profile lookup is temporarily unavailable. Please try again.", {
    status, headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" },
  });
}

// Reuse the actual profile, including the profile tabs, public posts and media.
// Rewriting avoids a second profile, redirect or cross-origin iframe.
export async function middleware(request) {
  const raw = (request.headers.get("host") || "").toLowerCase();
  const host = raw.replace(/:\d+$/, "").replace(/\.$/, "");
  const { pathname } = request.nextUrl;
  const regular = siteHost(host);
  const direct = regular && profilePath(pathname);
  const id = regular && /^\/id\/([1-9][0-9]{0,9})\/?$/.exec(pathname);
  if (regular && direct === null && !id) return NextResponse.next();
  if (regular && direct === "") return unavailable(404);
  if (!regular) {
    if (!/^[a-z0-9.-]{1,239}$/.test(host)) return unavailable(404);
    if (!["GET", "HEAD"].includes(request.method)) return unavailable(404);
  }
  const target = request.nextUrl.clone();
  if (direct) {
    target.pathname = direct;
  } else {
    const api = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
    const key = id ? "id/" + id[1] : "resolve?host=" + encodeURIComponent(host);
    try {
      const response = await fetch(api + "/profile-addresses/" + key, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return unavailable([404, 422].includes(response.status) ? 404 : 503);
      const profile = await response.json();
      const user = segment(profile.username);
      if (!user || (id && String(profile.account_number) !== id[1])) return unavailable(404);
      const route = regular ? "/users/" + user : creatorRoute(pathname, profile);
      if (!route) {
        const dest = new URL(mainOrigin);
        dest.pathname = pathname;
        if (/^\/(users|proposals|shops|messages|search)\//.test(pathname)) {
          dest.search = request.nextUrl.search;
          dest.searchParams.delete("_rsc");
        }
        return NextResponse.redirect(dest, { status: 307, headers: privateHeaders });
      }
      if (route === pathname) return NextResponse.next({ headers: privateHeaders });
      target.pathname = route;
    } catch {
      return unavailable(503);
    }
  }
  return NextResponse.rewrite(target, { headers: privateHeaders });
}

export const config = {
  matcher: ["/((?!_next/|_vercel/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2|mp4)$).*)"],
};
