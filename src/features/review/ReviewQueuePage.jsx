import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../app/providers/AuthProvider.jsx";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listPendingApplications, reviewApplication } from "../../services/kamApi.js";
import { ApplicationCard } from "./ApplicationCard.jsx";

export function ReviewQueuePage() {
  const { config } = useEnvironment();
  const { session } = useAuth();
  const { addToast } = useToast();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [decidingId, setDecidingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setApplications(await listPendingApplications(config));
    } catch (err) {
      addToast(err.message || "Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [config, addToast]);

  useEffect(() => { load(); }, [load]);

  const decide = async (applicationId, decision) => {
    setDecidingId(applicationId);
    try {
      await reviewApplication(config, applicationId, decision, session.user.id);
      setApplications((prev) => prev.filter((a) => a.id !== applicationId));
      addToast(decision === "approved" ? "Forwarded to the company" : "Application rejected");
    } catch (err) {
      addToast(err.message || "Failed to save decision", "error");
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h4 className="mb-0">Review Queue</h4>
          <div className="text-muted small">{applications.length} waiting for your decision</div>
        </div>
        <button className="btn btn-outline-primary btn-sm" onClick={load} disabled={loading}>Refresh</button>
      </div>

      {loading ? (
        <div className="d-flex align-items-center gap-2 text-muted py-3">
          <div className="spinner-border spinner-border-sm" role="status" />
          <span>Loading…</span>
        </div>
      ) : applications.length === 0 ? (
        <div className="kam-card p-4 text-center text-muted">Nothing waiting for review right now.</div>
      ) : (
        applications.map((application) => (
          <ApplicationCard
            key={application.id}
            application={application}
            actions={
              <>
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => decide(application.id, "approved")}
                  disabled={decidingId === application.id}
                >
                  Approve &amp; forward
                </button>
                <button
                  className="btn btn-outline-danger btn-sm"
                  onClick={() => decide(application.id, "rejected")}
                  disabled={decidingId === application.id}
                >
                  Reject
                </button>
              </>
            }
          />
        ))
      )}
    </div>
  );
}
