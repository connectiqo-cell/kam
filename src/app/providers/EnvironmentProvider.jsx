import { createContext, useContext, useMemo } from "react";

const EnvironmentContext = createContext(null);

const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL_PRODUCTION || "",
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY_PRODUCTION || "",
};

export function EnvironmentProvider({ children }) {
  const value = useMemo(() => ({ config }), []);
  return <EnvironmentContext.Provider value={value}>{children}</EnvironmentContext.Provider>;
}

export function useEnvironment() {
  const ctx = useContext(EnvironmentContext);
  if (!ctx) throw new Error("useEnvironment must be used within EnvironmentProvider");
  return ctx;
}
