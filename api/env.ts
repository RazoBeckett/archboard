import { config } from "dotenv";
import { expand } from "dotenv-expand";
import { ZodError, z } from "zod";

const EnvSchema = z
  .object({
    // Configurable defaults
    PORT: z.coerce.number().int().positive().default(3000),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

    // Local SQLite database for development and tests
    ARCHBOARD_DEV_DB_PATH: z.string().trim().default("dev.db"),

    // Turso database used by the production deployment
    TURSO_DATABASE_URL: z.string().trim().default(""),
    TURSO_AUTH_TOKEN: z.string().trim().default(""),

    // WorkOS staging app, used outside production
    STAGE_WORKOS_CLIENT_ID: z.string().trim().default(""),
    STAGE_WORKOS_API_KEY: z.string().trim().default(""),

    // WorkOS Production-Testing app, used by production
    PROD_TEST_WORKOS_CLIENT_ID: z.string().trim().default(""),
    PROD_TEST_WORKOS_API_KEY: z.string().trim().default(""),

    // Optional: raises the Google Fonts catalog rate limit
    GOOGLE_FONTS_API_KEY: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") {
      return;
    }
    const required = [
      "PROD_TEST_WORKOS_CLIENT_ID",
      "PROD_TEST_WORKOS_API_KEY",
      "TURSO_DATABASE_URL",
      "TURSO_AUTH_TOKEN",
    ] as const;
    for (const key of required) {
      if (!value[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: "Required when NODE_ENV is production." });
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

expand(config({ quiet: true }));

const env = (() => {
  try {
    const parsed = EnvSchema.parse(process.env);
    const isProduction = parsed.NODE_ENV === "production";
    return Object.freeze({
      ...parsed,
      isProduction,
      isDev: !isProduction,
      workosClientId: isProduction ? parsed.PROD_TEST_WORKOS_CLIENT_ID : parsed.STAGE_WORKOS_CLIENT_ID,
      workosApiKey: isProduction ? parsed.PROD_TEST_WORKOS_API_KEY : parsed.STAGE_WORKOS_API_KEY,
      workosApiBaseUrl: "https://api.workos.com",
      devUserId: "dev-user",
      devUserEmail: "dev@localhost",
      devProfileHash: "098f6bcd4621d373cade4e832627b4f6",
    });
  } catch (error) {
    if (error instanceof ZodError) {
      let message = "\nEnvironment validation error(s):\n";
      for (const issue of error.issues) {
        message += `- ${issue.path.join(".")}: ${issue.message}\n`;
      }
      const e = new Error(`${message} \nCheck your .env file, then rerun the program (e.g., 'pnpm dev').`);
      // Bundlers such as Vite print `error.stack` only, so keep the message there
      // and drop the internal stack frames.
      e.stack = e.message;
      throw e;
    }
    throw error;
  }
})();

export default env;
