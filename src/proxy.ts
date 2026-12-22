import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * Fast first check before any page renders: no session cookie means go to /login.
 * This is only a shortcut. The real check (is the session valid in Redis?) runs in requireUser(),
 * next to every data read, because a cookie can be old or fake.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except the login page, API routes (they answer 401 themselves) and static files.
  matcher: ["/((?!login|api|_next/static|_next/image|favicon.ico).*)"],
};
