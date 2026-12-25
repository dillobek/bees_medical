import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    "";

  const hostname = host.toLowerCase().split(":")[0];
  const pathname = request.nextUrl.pathname;

  // localhost'da bloklash yo'q
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return NextResponse.next();
  }

  if (hostname.startsWith("ai.") && pathname === "/") {
    return NextResponse.rewrite(new URL("/ai", request.url));
  }

  // plus.bees.uz — Bee's Plus paneli
  if (hostname.startsWith("plus.") && pathname === "/") {
    return NextResponse.rewrite(new URL("/plus", request.url));
  }

  const blockedPaths = ["/admin", "/doctor", "/nurse", "/ai", "/plus"];
  const isBlocked = blockedPaths.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );

  if (isBlocked) {
    // Production uses admin.bees.uz; keep the short ad.* alias supported too.
    const isAdminDomain = hostname === "admin.bees.uz" || hostname.startsWith("ad.");
    const isDoctorDomain = hostname === "my.bees.uz" || hostname.startsWith("mis.");
    const isNurseDomain = hostname.startsWith("ham.");
    const isAiDomain = hostname.startsWith("ai.");
    const isPlusDomain = hostname.startsWith("plus.");

    const allowed =
      (pathname.startsWith("/admin") && isAdminDomain) ||
      (pathname.startsWith("/doctor") && isDoctorDomain) ||
      (pathname.startsWith("/nurse") && isNurseDomain) ||
      (pathname.startsWith("/ai") && isAiDomain) ||
      (pathname.startsWith("/plus") && (isPlusDomain || isAdminDomain));

    if (!allowed) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/admin/:path*", "/doctor/:path*", "/nurse/:path*", "/ai/:path*", "/plus/:path*"],
};
