import { NextResponse, type NextRequest } from "next/server";
import { resolveRouteAccess } from "@/data/navigation";
import { decodeSessionToken, SESSION_COOKIE } from "@/lib/session-token";

// Next.js 16 proxy (the middleware successor): runs before every matched page.
// The session cookie mirrors the token in localStorage, so we can guard routes
// before a page is ever served. The token signature is still verified by the
// API on every call — here the claims only decide which page to send.
//
//   signed out + protected page  -> /login?next=<path>
//   signed in + /login           -> /dashboard (unless a password change is due)
//   cashier + /owner...          -> /dashboard?denied=owner (never rendered)
//   forced password change       -> /login

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const claims = decodeSessionToken(token ? decodeURIComponent(token) : null);
  const access = resolveRouteAccess(pathname, claims);

  if (access.action === "login") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (access.action === "redirect") {
    const url = request.nextUrl.clone();
    const [toPath, toQuery = ""] = access.to.split("?");
    url.pathname = toPath ?? "/";
    url.search = toQuery ? `?${toQuery}` : "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Everything except Next internals, static files and the API.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|images/|robots.txt|sitemap.xml).*)"],
};
