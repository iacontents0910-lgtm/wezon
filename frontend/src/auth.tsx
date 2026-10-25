import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { api, saveToken, clearToken, loadToken } from "@/src/api";

WebBrowser.maybeCompleteAuthSession();

export type User = {
  user_id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  avatar?: string | null;
  role: string;
  phone_verified: boolean;
  profile_complete: boolean;
  identity_verified: boolean;
  rating_average?: number | null;
  rating_count: number;
  completed_sales: number;
  followers: number;
  since?: string;
  trust_level: number;
  trust_label: string;
  badges: string[];
  limits: { canBuy: boolean; canChat: boolean; maxActiveListings: number };
  totp_enabled?: boolean;
  mfa_setup_required?: boolean;
};

type AuthState = {
  user: User | null;
  loading: boolean;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  requestPhone: (phone: string) => Promise<string | undefined>;
  verifyPhone: (phone: string, code: string, name?: string) => Promise<void>;
  signInGoogle: () => Promise<"ok" | "cancelled" | "redirect">;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: User) => void;
  mfaChallenge: string | null;
  completeMfa: (code: string) => Promise<void>;
  applySession: (r: LoginResult) => Promise<"ok" | "mfa">;
};

export type LoginResult = { token?: string; user?: User; mfa_required?: boolean; challenge?: string; mfa_setup_required?: boolean };

const Ctx = createContext<AuthState>({} as AuthState);
export const useAuth = () => useContext(Ctx);

const sentSessions = new Set<string>();

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const t = await loadToken();
    if (!t) {
      setUserState(null);
      return;
    }
    try {
      const r = await api.get<{ user: User }>("/auth/me");
      setUserState(r.user);
    } catch {
      await clearToken();
      setUserState(null);
    }
  }, []);

  /** Every login answer goes through here: full session, 2FA challenge, or mandatory 2FA setup. */
  const applySession = useCallback(async (r: LoginResult): Promise<"ok" | "mfa"> => {
    if (r.mfa_required && r.challenge) {
      setMfaChallenge(r.challenge);
      router.push("/verification-2fa");
      return "mfa";
    }
    await saveToken(r.token!);
    setMfaChallenge(null);
    setUserState({ ...r.user!, mfa_setup_required: !!r.mfa_setup_required });
    return "ok";
  }, []);

  const exchange = useCallback(async (sessionId: string) => {
    if (sentSessions.has(sessionId)) return;
    sentSessions.add(sessionId);
    const r = await api.post<LoginResult>("/auth/session", { session_id: sessionId });
    await applySession(r);
  }, [applySession]);

  useEffect(() => {
    const findSession = (url?: string | null) => url?.match(/[?#&]session_id=([^&#]+)/)?.[1];
    (async () => {
      try {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const sid = findSession(window.location.href);
          if (sid) {
            await exchange(decodeURIComponent(sid));
            const clean = (s: string) => s.replace(/([?#&])session_id=[^&#]*&?/, "$1").replace(/[?#&]$/, "");
            const search = clean(window.location.search);
            const hash = clean(window.location.hash);
            window.history.replaceState(window.history.state, "", window.location.pathname + search + hash);
            return;
          }
        } else {
          const sid = findSession(await Linking.getInitialURL());
          if (sid) {
            await exchange(decodeURIComponent(sid));
            return;
          }
        }
      } catch {
        // échange Google échoué : on retombe sur la session existante
      }
      await refresh();
    })().finally(() => setLoading(false));

    if (Platform.OS === "web") return;
    const sub = Linking.addEventListener("url", (e) => {
      const sid = findSession(e.url);
      if (sid) exchange(decodeURIComponent(sid)).catch(() => {});
    });
    return () => sub.remove();
  }, [refresh, exchange]);

  const signInEmail = async (email: string, password: string) => {
    const r = await api.post<LoginResult>("/auth/login", { email, password });
    await applySession(r);
  };
  const completeMfa = async (code: string) => {
    const r = await api.post<LoginResult>("/auth/2fa/verify", { challenge: mfaChallenge, code });
    await applySession(r);
  };
  const signUp = async (email: string, password: string, name: string) => {
    const r = await api.post<{ token: string; user: User }>("/auth/register", { email, password, name, accept_terms: true });
    await saveToken(r.token);
    setUserState(r.user);
  };
  const requestPhone = async (phone: string) => {
    const r = await api.post<{ dev_code?: string }>("/auth/phone/request", { phone });
    return r.dev_code;
  };
  const verifyPhone = async (phone: string, code: string, name?: string) => {
    const r = await api.post<LoginResult>("/auth/phone/verify", { phone, code, name });
    await applySession(r);
  };

  const signInGoogle = async (): Promise<"ok" | "cancelled" | "redirect"> => {
    const redirectUrl = Platform.OS === "web" ? window.location.origin + "/" : Linking.createURL("");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === "web") {
      window.location.href = authUrl;
      return "redirect";
    }
    let captured: string | null = null;
    const sub = Linking.addEventListener("url", (e) => {
      captured = e.url;
    });
    try {
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      // Android often returns "dismiss" without URL even on success: fall back to the deep-link listener, then initial URL.
      if (result.type !== "success") await new Promise((r) => setTimeout(r, 600));
      const url: string | null = (result as any)?.url || captured || (await Linking.getInitialURL());
      const m = url?.match(/[?#&]session_id=([^&#]+)/);
      if (!m) return "cancelled";
      await exchange(decodeURIComponent(m[1]));
      return "ok";
    } finally {
      sub.remove();
    }
  };

  const signOut = async () => {
    await clearToken();
    setMfaChallenge(null);
    setUserState(null);
  };

  return (
    <Ctx.Provider
      value={{
        user,
        loading,
        signInEmail,
        signUp,
        requestPhone,
        verifyPhone,
        signInGoogle,
        signOut,
        refresh,
        mfaChallenge,
        completeMfa,
        applySession,
        setUser: setUserState,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
