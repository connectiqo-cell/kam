import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "./EnvironmentProvider.jsx";
import { getSupabaseClient } from "../../services/supabaseClientFactory.js";

const AuthContext = createContext(null);

const NOT_A_KAM = "Access denied: this account is not an active KAM user";

/**
 * A Supabase session alone does not make someone a KAM: every new session
 * (password login, a restored session on reload, an invite link) is checked
 * against kam_users.active before the app treats the user as signed in.
 * The database enforces the same rule through RLS; this check only makes the
 * UI say so instead of showing a deactivated KAM empty pages.
 */
export function AuthProvider({ children }) {
  const { config } = useEnvironment();
  const [session, setSession] = useState(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  // Which user id passed the KAM check; compared against the current session's.
  const [verifiedUserId, setVerifiedUserId] = useState(null);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient(config);

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setSessionLoaded(true);
    });

    // Also fires once Supabase parses an invite/recovery link's access_token
    // out of the URL hash on first load (detectSessionInUrl, on by default) —
    // that's how AcceptInvitePage ends up with a session to set a password on.
    // No Supabase calls in here: awaiting one inside this callback can deadlock.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setSessionLoaded(true);
    });

    return () => subscription.unsubscribe();
  }, [config]);

  const userId = session?.user?.id ?? null;

  // Runs once per signed-in user, not on every token refresh.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const supabase = getSupabaseClient(config);

    supabase
      .from("kam_users")
      .select("id, active")
      .eq("id", userId)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (!error && data?.active) {
          setAccessError("");
          setVerifiedUserId(userId);
          return;
        }
        setAccessError(error ? `Couldn't verify your KAM access: ${error.message}` : NOT_A_KAM);
        await supabase.auth.signOut();
      });

    return () => {
      cancelled = true;
    };
  }, [userId, config]);

  const login = useCallback(
    async (email, password) => {
      setAccessError("");
      const { error } = await getSupabaseClient(config).auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      // The KAM check above runs on the new session; ProtectedRoute waits for it.
    },
    [config],
  );

  const logout = useCallback(async () => {
    setAccessError("");
    await getSupabaseClient(config).auth.signOut();
    setSession(null);
  }, [config]);

  const isAuthenticated = Boolean(userId) && verifiedUserId === userId;
  const loading = !sessionLoaded || (Boolean(userId) && !isAuthenticated);

  const value = useMemo(
    () => ({ session, isAuthenticated, loading, accessError, login, logout }),
    [session, isAuthenticated, loading, accessError, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
