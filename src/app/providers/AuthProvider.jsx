import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "./EnvironmentProvider.jsx";
import { getSupabaseClient } from "../../services/supabaseClientFactory.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { config } = useEnvironment();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseClient(config);

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // Also fires once Supabase parses an invite/recovery link's access_token
    // out of the URL hash on first load (detectSessionInUrl, on by default) —
    // that's how AcceptInvitePage ends up with a session to set a password on.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, [config]);

  const login = async (email, password) => {
    const supabase = getSupabaseClient(config);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);

    const { data: kamRow } = await supabase
      .from("kam_users")
      .select("id, active")
      .eq("id", data.user.id)
      .maybeSingle();

    if (!kamRow || !kamRow.active) {
      await supabase.auth.signOut();
      throw new Error("Access denied: this account is not an active KAM user");
    }
  };

  const logout = async () => {
    const supabase = getSupabaseClient(config);
    await supabase.auth.signOut();
    setSession(null);
  };

  const value = useMemo(
    () => ({
      session,
      isAuthenticated: Boolean(session),
      loading,
      login,
      logout,
    }),
    [session, loading, config],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
