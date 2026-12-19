"use client";

import { createContext, useContext, useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/database.types";

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** False until the session AND its profile (role) have finished loading. */
  ready: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Returns { error } or { needsConfirmation } when email confirmation is on. */
  signUp: (email: string, password: string, fullName: string) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  /** Emails a password-reset link that lands on /reset-password. Returns an error message or null. */
  sendPasswordReset: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const user = session?.user ?? null;
  const userId = user?.id;

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setProfileUserId(null);
      return;
    }
    const { data } = await getSupabase().from("profiles").select("*").eq("id", userId).maybeSingle();
    setProfile(data);
    setProfileUserId(userId);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProfile();
  }, [loadProfile]);

  const value = useMemo<AuthState>(() => ({
    user, profile, loading,
    ready: !loading && (!user || profileUserId === user.id),
    isAdmin: profile?.role === "admin",
    signIn: async (email, password) => {
      const { error } = await getSupabase().auth.signInWithPassword({ email, password });
      return error?.message ?? null;
    },
    signUp: async (email, password, fullName) => {
      const { data, error } = await getSupabase().auth.signUp({
        email, password, options: { data: { full_name: fullName } },
      });
      if (error) return { error: error.message };
      return { needsConfirmation: !data.session };
    },
    sendPasswordReset: async (email) => {
      // NEXT_PUBLIC_SITE_URL pins the live domain; otherwise the site the shopper is on.
      const site = (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, "");
      const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${site}/reset-password` });
      return error?.message ?? null;
    },
    signOut: async () => { await getSupabase().auth.signOut(); },
    refreshProfile: loadProfile,
  }), [user, profile, loading, profileUserId, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/**
 * Route guard for pages that need a signed-in user. Logged-out visitors are
 * redirected to /login and sent back afterwards. Row Level Security remains the
 * real protection for the data itself.
 */
export function useRequireAuth() {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { loading, user } = auth;
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);
  return auth;
}
