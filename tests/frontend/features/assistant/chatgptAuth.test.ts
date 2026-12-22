import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { completeChatGPTSignIn, defaultChatGPTSignInRedirect } from "../../../../src/features/assistant/chatgptAuth";

vi.mock("../../../../src/features/assistant/assistant.constants", () => ({
  CHATGPT_PLAN_USAGE_ENABLED: true,
  CHATGPT_PLAN_DISABLED_MESSAGE: "Disabled",
}));

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["http://127.0.0.1:1457/auth/callback?state=expected", "redirect URL"],
  [defaultChatGPTSignInRedirect + "?state=wrong", "didn't match"],
])("rejects an unrelated callback before exchanging its code at %s", async (callback, message) => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("sessionStorage", {
    getItem: () =>
      JSON.stringify({
        clientId: "client",
        redirectUri: defaultChatGPTSignInRedirect,
        state: "expected",
        verifier: "test",
        nonce: "nonce",
      }),
  });
  await expect(Effect.runPromise(completeChatGPTSignIn(callback + "&code=test"))).rejects.toThrow(message);
  expect(request).not.toHaveBeenCalled();
});
