import { NextResponse } from "next/server";
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  for (const name of [
    SESSION_COOKIE_NAME,
    "authjs.session-token",
    "__Secure-authjs.session-token",
  ]) {
    response.cookies.set(name, "", {
      ...getSessionCookieOptions(0),
      secure: name.startsWith("__Secure-") || process.env.NODE_ENV === "production",
    });
  }
  return response;
}
