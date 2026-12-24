# Use Drizzle for Turso and local SQLite

Use Drizzle ORM with `@libsql/client` for database access. Define tables in `api/schema.ts`, use the typed query builder in API code, and keep versioned schema migrations under `drizzle/`. This replaces handwritten query strings and schema bootstrap statements with one typed schema and an explicit migration history.

Production continues to use Turso. Local development uses the same libSQL client against a SQLite file, so handlers use one query API in both environments. The Turso CLI is not part of the application or migration toolchain.

The API may apply migrations when it initializes a local development database. Production startup does not run migrations; a deployment applies them explicitly with `pnpm db:migrate` and `DRIZZLE_DATABASE_URL` set to the intended database URL. Without that override, Drizzle Kit targets the local development database.
