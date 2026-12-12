import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../app/providers/AuthProvider.jsx";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { getSupabaseClient } from "../../services/supabaseClientFactory.js";

/**
 * Supabase's invite email links here with an access_token in the URL hash;
 * the Supabase client auto-detects it on load and establishes a session
 * (see AuthProvider's onAuthStateChange) before this component ever renders.
 * All that's left is to set a real password on that session.
 */
export function AcceptInvitePage() {
  const { config } = useEnvironment();
  const { session, isAuthenticated, loading, accessError } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    setSaving(true);
    try {
      const supabase = getSupabaseClient(config);
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Failed to set password");
    } finally {
      setSaving(false);
    }
  };

  // Wait for Supabase to read the invite token from the link and for the KAM
  // check, instead of flashing "not recognized" while that is still running.
  if (loading) {
    return (
      <div className="kam-page-loader" role="status">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        <span>Checking your invite…</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="kam-auth-screen">
        <div className="kam-card p-4" style={{ width: 400 }}>
          <h1 className="h5 mb-2">{accessError ? "Access denied" : "Invite link not recognized"}</h1>
          <p className="text-muted small mb-0">
            {accessError
              ? "This account is not set up as an active KAM. Ask your admin to check your access."
              : "This link may have expired, or already been used. Ask your admin to send a new invite."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="kam-auth-screen">
      <form className="kam-card p-4" style={{ width: 400 }} onSubmit={handleSubmit}>
        <h1 className="h4 mb-1">Welcome to Connectiqo KAM</h1>
        <p className="text-muted small mb-4">Set a password for {session.user.email} to finish setting up your account.</p>

        {error ? <div className="alert alert-danger py-2">{error}</div> : null}

        <div className="mb-3">
          <label className="form-label small fw-semibold">New password</label>
          <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
        </div>
        <div className="mb-4">
          <label className="form-label small fw-semibold">Confirm password</label>
          <input type="password" className="form-control" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        <button type="submit" className="btn btn-primary w-100" disabled={saving}>
          {saving ? "Saving…" : "Set password & continue"}
        </button>
      </form>
    </div>
  );
}
