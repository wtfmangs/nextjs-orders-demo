import { createHash, randomBytes } from "node:crypto";
import { redis } from "./redis";

export { SESSION_COOKIE } from "./session-cookie";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// We store only a SHA-256 hash of the token in Redis. A leaked Redis dump cannot be used to sign in.
const key = (token: string) => `session:${createHash("sha256").update(token).digest("hex")}`;

/** Makes a random 256-bit token and maps it to the user in Redis with an expiry. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await (await redis()).set(key(token), userId, { EX: SESSION_TTL_SECONDS });
  return token;
}

export async function getSessionUserId(token: string | undefined) {
  if (!token || token.length > 100) return null;
  return (await redis()).get(key(token));
}

export async function deleteSession(token: string | undefined) {
  if (token) await (await redis()).del(key(token));
}
