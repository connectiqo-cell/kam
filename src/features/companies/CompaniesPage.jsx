import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listMyCompanies } from "../../services/kamApi.js";

export function CompaniesPage() {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCompanies(await listMyCompanies(config));
    } catch (err) {
      addToast(err.message || "Failed to load companies", "error");
    } finally {
      setLoading(false);
    }
  }, [config, addToast]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h4 className="mb-0">My Companies</h4>
          <div className="text-muted small">Companies currently assigned to you by an admin.</div>
        </div>
        <button className="btn btn-outline-primary btn-sm" onClick={load} disabled={loading}>Refresh</button>
      </div>

      {loading ? (
        <div className="d-flex align-items-center gap-2 text-muted py-3">
          <div className="spinner-border spinner-border-sm" role="status" />
          <span>Loading…</span>
        </div>
      ) : companies.length === 0 ? (
        <div className="kam-card p-4 text-center text-muted">No companies assigned to you yet — ask an admin.</div>
      ) : (
        <div className="kam-card p-3">
          <table className="table table-sm table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Company</th>
                <th>Assigned</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.companyId}>
                  <td className="fw-semibold">{c.companyName}</td>
                  <td className="text-muted small">{new Date(c.assignedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
