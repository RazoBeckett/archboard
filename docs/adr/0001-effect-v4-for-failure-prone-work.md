# Use Effect v4 for failure-prone work and new code

Work that can fail, such as saves, sync, retries, auth, network calls, and assistant sessions, uses Effect v4, and so does any new or changed code. Pure diagram geometry, compression, and UI state stay in plain TypeScript. We chose Effect over Promises because it types each operation's expected errors and dependencies, and over `zod` because `Schema` from Effect uses the same error channel. The existing code still mixes Effect and `async`/`await`, and migrating the rest to Effect v4 is the goal, done as code is touched.
