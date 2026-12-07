import { AuthKitProvider } from "@workos-inc/authkit-react";
import { createRoot } from "react-dom/client";

import { ErrorBoundary } from "../components/AppErrorBoundary";

import "../styles/styles.css";
import { DevAuthProvider, ProdAuthBridge } from "../features/auth/useAppAuth";
import App from "./App";

const environmentValue: unknown = import.meta.env.ENVIRONMENT;
const environment =
  typeof environmentValue === "string" && environmentValue.trim().toLowerCase() === "dev" ? "dev" : "prod";
const clientIdValue: unknown = import.meta.env.ARCHBOARD_WORKOS_CLIENT_ID;
const clientId = typeof clientIdValue === "string" ? clientIdValue : "";
const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const redirectUri = isLocal ? "http://localhost:5173/callback" : "https://archboard-iota.vercel.app/callback";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found.");
}

const root = createRoot(rootElement, {
  onCaughtError() {
    // Don't log exception messages or stacks: they can contain application data.
  },
});

root.render(
  <ErrorBoundary>
    {environment === "dev" ? (
      <DevAuthProvider>
        <App />
      </DevAuthProvider>
    ) : (
      <AuthKitProvider
        clientId={clientId}
        redirectUri={redirectUri}
        onRedirectCallback={({ state }) => {
          const stateReturnTo =
            state && typeof state === "object" && "returnTo" in state && typeof state.returnTo === "string"
              ? state.returnTo
              : undefined;
          const returnTo = stateReturnTo || sessionStorage.getItem("archboard-post-auth-return") || "/";
          sessionStorage.removeItem("archboard-post-auth-return");
          const safeReturn =
            returnTo.startsWith("/") && !returnTo.startsWith("//") && returnTo !== "/callback" && returnTo !== "/login"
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
          // Keep the current route stable. The app's auth screen can offer sign-in
          // without creating a redirect loop when a refresh session is invalid.
        }}
      >
        <ProdAuthBridge>
          <App />
        </ProdAuthBridge>
      </AuthKitProvider>
    )}
  </ErrorBoundary>,
);
