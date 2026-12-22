import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { SESSION_COOKIE, getSessionUserId } from "./session-store";

export type User = { id: string; name: string; email: string };

/**
 * Data Access Layer entry point. Reads the session cookie, checks it in Redis, loads the user.
 * React `cache` runs it once per request, even when many components call it.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = await getSessionUserId(token);
  if (!userId) return null;
  const { rows } = await db().query<User>("SELECT id, name, email FROM users WHERE id = $1", [userId]);
  return rows[0] ?? null;
});

/** Use in every page, action and route that shows or changes data. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
