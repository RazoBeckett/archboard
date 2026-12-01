import { startChatGPTCallbackServer } from "./chatgpt-callback-server.mjs";

const callback = await startChatGPTCallbackServer();

if (!callback) {
  console.error("Could not start the ChatGPT sign-in listener: ports 1456-1460 are all in use.");
  process.exit(1);
}

console.log(`ChatGPT sign-in listener running at ${callback.redirectUri}`);
console.log("Keep this process running while you sign in, then press Ctrl+C to stop it.");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    void callback.close().then(() => process.exit(0));
  });
}
