import { AuthKitProvider } from "@workos-inc/authkit-react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { DevAuthProvider, ProdAuthBridge } from "./useAppAuth";

const environment = (import.meta.env.ENVIRONMENT as string | undefined)?.trim().toLowerCase() === "dev" ? "dev" : "prod";
const clientId = (import.meta.env.ARCHBOARD_WORKOS_CLIENT_ID as string | undefined) || "";
const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const redirectUri = isLocal ? `${window.location.origin}/callback` : "https://archboard-iota.vercel.app/callback";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found.");

const isDev = environment === "dev";

if (isDev) {
  createRoot(rootElement).render(
    <DevAuthProvider>
      <App />
    </DevAuthProvider>,
  );
} else {
  createRoot(rootElement).render(
    <AuthKitProvider
      clientId={clientId}
      redirectUri={redirectUri}
      onRedirectCallback={({ state }) => {
        console.info("[Archboard auth] callback completed");
        const callbackState = state as { returnTo?: string } | undefined;
        const returnTo = callbackState?.returnTo || sessionStorage.getItem("archboard-post-auth-return") || "/";
        sessionStorage.removeItem("archboard-post-auth-return");
        const safeReturn =
          returnTo.startsWith("/") &&
          !returnTo.startsWith("//") &&
          returnTo !== "/callback" &&
          returnTo !== "/login"
            ? returnTo
            : "/";
        const callbackHash = sessionStorage.getItem("archboard-profile-hash");
        const postAuthPath = callbackHash ? `/${callbackHash}` : safeReturn;
        sessionStorage.removeItem("archboard-profile-hash");
        window.history.replaceState({}, "", postAuthPath);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }}
      refreshBufferInterval={0}
      onRefreshFailure={() => {
        // AuthKit removes the invalid refresh session before this callback. Reloading
        // lets the provider settle into its signed-out state instead of leaving stale
        // user data visible while API calls fail with "No access token available".
        if (window.location.pathname !== "/auth") window.location.replace("/auth");
      }}
    >
      <ProdAuthBridge>
        <App />
      </ProdAuthBridge>
    </AuthKitProvider>,
  );
}
