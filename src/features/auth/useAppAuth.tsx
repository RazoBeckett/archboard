import { useAuth as useWorkOSAuth } from "@workos-inc/authkit-react";
import { createContext, useContext, useMemo } from "react";

type AppAuth = {
  isLoading: boolean;
  isDev: boolean;
  user: null | { id: string; email: string; firstName?: string | null; lastName?: string | null };
  signIn: (options?: { state?: unknown }) => void | Promise<void>;
  signOut: () => void | Promise<void>;
  getAccessToken: (options?: { forceRefresh?: boolean }) => Promise<string | null>;
};

const anonymousAuth: AppAuth = {
  isLoading: false,
  isDev: true,
  user: null,
  signIn: () => {},
  signOut: () => {},
  getAccessToken: async () => "dev-token",
};

const AppAuthContext = createContext<AppAuth>(anonymousAuth);

export function useAppAuth() {
  return useContext(AppAuthContext);
}

export function DevAuthProvider({ children }: { children: React.ReactNode }) {
  return <AppAuthContext.Provider value={anonymousAuth}>{children}</AppAuthContext.Provider>;
}

export function ProdAuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoading, user, signIn, signOut, getAccessToken } = useWorkOSAuth();
  const value = useMemo<AppAuth>(
    () => ({ isLoading, user, signIn, signOut, getAccessToken, isDev: false }),
    [isLoading, user, signIn, signOut, getAccessToken],
  );
  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}
