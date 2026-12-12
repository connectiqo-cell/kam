import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listReviewedApplications } from "../../services/kamApi.js";
import { ApplicationCard } from "./ApplicationCard.jsx";

export function ReviewedPage() {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setApplications(await listReviewedApplications(config));
    } catch (err) {
      addToast(err.message || "Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [config, addToast]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h4 className="mb-0">Reviewed</h4>
        <button className="btn btn-outline-primary btn-sm" onClick={load} disabled={loading}>Refresh</button>
      </div>

      {loading ? (
        <div className="d-flex align-items-center gap-2 text-muted py-3">
          <div className="spinner-border spinner-border-sm" role="status" />
          <span>Loading…</span>
        </div>
      ) : applications.length === 0 ? (
        <div className="kam-card p-4 text-center text-muted">No decisions made yet.</div>
      ) : (
        applications.map((application) => (
          <ApplicationCard
            key={application.id}
            application={application}
            actions={
              <span className={`badge ${application.kam_review_status === "approved" ? "bg-success" : "bg-danger"}`}>
                {application.kam_review_status === "approved" ? "Approved" : "Rejected"}
              </span>
            }
          />
        ))
      )}
    </div>
  );
}
