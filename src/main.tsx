import { AuthKitProvider } from "@workos-inc/authkit-react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { DevAuthProvider, ProdAuthBridge } from "./useAppAuth";

const isDevelopment = import.meta.env.DEV;
const clientId = isDevelopment
  ? "client_01H000000000000000000000000"
  : (import.meta.env.VITE_WORKOS_CLIENT_ID as string);
const isLocalPreview = !isDevelopment && ["localhost", "127.0.0.1"].includes(window.location.hostname);
const redirectUri = isDevelopment || isLocalPreview
  ? `${window.location.origin}/callback`
  : (import.meta.env.VITE_WORKOS_PROD_REDIRECT_URI as string | undefined) ||
    `${window.location.origin}/callback`;

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found.");

const isDev =
  (import.meta.env.VITE_ARCHBOARD_ENVIRONMENT as string | undefined)?.trim().toLowerCase() === "dev";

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
      apiHostname={
        isDevelopment ? "localhost" : (import.meta.env.VITE_WORKOS_API_HOSTNAME as string | undefined) || undefined
      }
      port={isDevelopment ? 4100 : undefined}
      https={isDevelopment ? false : undefined}
      redirectUri={redirectUri}
      devMode={isDevelopment || undefined}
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
        // Do not trigger a redirect loop. The unauthenticated UI will offer sign-in.
      }}
    >
      <ProdAuthBridge>
        <App />
      </ProdAuthBridge>
    </AuthKitProvider>,
  );
}
