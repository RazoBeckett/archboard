import { createHash } from "node:crypto";

import { Data, Effect, Schedule, Schema } from "effect";

import { execute, row } from "./db.js";

class TokenError extends Data.TaggedError("TokenError")<{ message: string }> {}

function readToken(userId: string) {
  return Effect.gen(function* () {
    const result = yield* execute("SELECT token FROM user_auth_tokens WHERE user_id = ?", [userId]);
    const stored = yield* row(Schema.Struct({ token: Schema.String }), result.rows[0]);
    return stored?.token;
  }).pipe(Effect.withSpan("auth.readToken"));
}

export function getOrCreateAuthToken(userId: string, email: string) {
  return Effect.gen(function* () {
    const existing = yield* readToken(userId);
    if (existing) {
      return existing;
    }
    let attempt = 0;
    const create = Effect.gen(function* () {
      const timestamp = Date.now() + attempt++;
      const digest = createHash("md5").update(`${email}${timestamp}`).digest("hex");
      yield* execute("INSERT OR IGNORE INTO user_auth_tokens(user_id, token, created_at) VALUES (?, ?, ?)", [
        userId,
        `sk_${digest}`,
        timestamp,
      ]);
      const token = yield* readToken(userId);
      if (!token) {
        return yield* new TokenError({ message: "Could not create an authentication token." });
      }
      return token;
    }).pipe(Effect.withSpan("auth.createToken"));
    return yield* create.pipe(Effect.retry(Schedule.recurs(4)));
  }).pipe(Effect.withSpan("auth.getOrCreateToken"));
}

export function isValidAuthToken(token: string) {
  return Effect.gen(function* () {
    const result = yield* execute("SELECT 1 AS valid FROM user_auth_tokens WHERE token = ? LIMIT 1", [token.trim()]);
    return result.rows[0]?.valid === 1;
  }).pipe(Effect.withSpan("auth.validateToken"));
}
