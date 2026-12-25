import { NextResponse, type NextRequest } from "next/server";

const LOGIN_PATHS = ["/login", "/auth/login"];
const PUBLIC_PATHS = ["/", "/guide"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLoginPath = LOGIN_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
  const isPublicPath = PUBLIC_PATHS.some(
    (path) => pathname === path || (path !== "/" && pathname.startsWith(`${path}/`))
  );
  const accessToken = request.cookies.get("access")?.value;

  if (!accessToken && !isLoginPath && !isPublicPath) {
    const loginUrl = new URL("/auth/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (accessToken && isLoginPath) {
    const dashboardUrl = new URL("/dashboard", request.url);
    return NextResponse.redirect(dashboardUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|sw\\.js|icons/|logo/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|js)$).*)",
  ],
};
