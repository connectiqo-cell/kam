import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./AuthProvider.jsx";
import { EnvironmentProvider } from "./EnvironmentProvider.jsx";
import { ToastProvider } from "./ToastProvider.jsx";

export function AppProviders({ children }) {
  return (
    <BrowserRouter>
      <EnvironmentProvider>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </EnvironmentProvider>
    </BrowserRouter>
  );
}
