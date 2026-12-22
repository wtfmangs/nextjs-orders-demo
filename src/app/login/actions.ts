"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, createSession, deleteSession } from "@/lib/session-store";
import { loginSchema } from "@/lib/validation";

export type LoginState = { error?: string; email?: string };

// Compared when the email does not exist, so a wrong email and a wrong password take the same time.
const DUMMY_HASH = "$2b$12$a8wcadS7FkwZKwMH8P1yQeVGWbfQAQzCGfSWUnpexQBm9TJYkprge";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: String(formData.get("email") ?? "") };
  const { email, password } = parsed.data;

  // 5 tries per 15 minutes for each IP + email pair. Stops password guessing.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = await rateLimit(`login:${ip}:${email}`, 5, 15 * 60);
  if (!limit.ok) return { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.`, email };

  const { rows } = await db().query<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  const user = rows[0];
  const valid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) return { error: "Email or password is wrong.", email };

  const token = await createSession(user.id);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript in the page cannot read it (protects against XSS theft).
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  redirect("/dashboard");
}

export async function logout() {
  const store = await cookies();
  await deleteSession(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
