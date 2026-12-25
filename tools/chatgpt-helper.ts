import { logger } from "../src/lib/logger.ts";
import { startChatGPTCallbackServer } from "./chatgpt-callback-server.ts";

const callback = await startChatGPTCallbackServer();

if (!callback) {
  logger.error("Could not start the ChatGPT sign-in listener: ports 1456-1460 are all in use.");
  process.exit(1);
}

logger.log(`ChatGPT sign-in listener running at ${callback.redirectUri}`);
logger.log("Keep this process running while you sign in, then press Ctrl+C to stop it.");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void callback.close().then(() => process.exit(0));
  });
}
