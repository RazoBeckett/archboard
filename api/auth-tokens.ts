import { createHash } from "node:crypto";

import { z } from "zod";

import { execute, row } from "./db.js";

export async function getOrCreateAuthToken(userId: string, email: string) {
  const existing = row(
    z.looseObject({ token: z.unknown().optional() }),
    (await execute("SELECT token FROM user_auth_tokens WHERE user_id = ?", [userId])).rows[0],
  );
  if (typeof existing?.token === "string" && existing.token) {
    return existing.token;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const timestamp = Date.now() + attempt;
    const digest = createHash("md5").update(`${email}${timestamp}`).digest("hex");
    const token = `sk_${digest}`;
    try {
      await execute("INSERT OR IGNORE INTO user_auth_tokens(user_id, token, created_at) VALUES (?, ?, ?)", [
        userId,
        token,
        timestamp,
      ]);
      const created = row(
        z.looseObject({ token: z.unknown().optional() }),
        (await execute("SELECT token FROM user_auth_tokens WHERE user_id = ?", [userId])).rows[0],
      );
      if (typeof created?.token === "string" && created.token) {
        return created.token;
      }
    } catch {
      // Retry with the next timestamp if a practically impossible token collision occurs.
    }
  }
  throw new Error("Could not create an authentication token.");
}

export async function isValidAuthToken(token: string) {
  const result = row(
    z.looseObject({ valid: z.number().optional() }),
    (await execute("SELECT 1 AS valid FROM user_auth_tokens WHERE token = ? LIMIT 1", [token.trim()])).rows[0],
  );
  return result?.valid === 1;
}
