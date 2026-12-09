import { startChatGPTCallbackServer } from "./chatgpt-callback-server.mjs";

const callback = await startChatGPTCallbackServer();

if (!callback) {
  process.stderr.write("Could not start the ChatGPT sign-in listener: ports 1456-1460 are all in use.\n");
  process.exit(1);
}

process.stdout.write(`ChatGPT sign-in listener running at ${callback.redirectUri}\n`);
process.stdout.write("Keep this process running while you sign in, then press Ctrl+C to stop it.\n");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    void callback.close().then(() => process.exit(0));
  });
}
