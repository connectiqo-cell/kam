import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { listMyCompanies, listPendingApplications } from "../../services/kamApi.js";
import { formatDate } from "../../lib/format.js";
import { Avatar, Icon, safeUrl } from "../creators/CreatorParts.jsx";

export function CompaniesPage() {
  const { config } = useEnvironment();
  const [companies, setCompanies] = useState([]);
  const [pendingByCompany, setPendingByCompany] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, pending] = await Promise.all([listMyCompanies(config), listPendingApplications(config)]);
      const counts = {};
      for (const a of pending) counts[a.companyId] = (counts[a.companyId] || 0) + 1;
      setCompanies(list);
      setPendingByCompany(counts);
    } catch (err) {
      setError(err.message || "Failed to load companies");
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="kam-page">
      <div className="kam-page-head">
        <div>
          <h1 className="kam-page-title">My Companies</h1>
          <div className="kam-muted">Brands assigned to you. You review every creator who applies to their campaigns.</div>
        </div>
        <button type="button" className="btn kam-btn-ghost btn-sm" onClick={load} disabled={loading}>
          <Icon name="refresh" size={16} /> Refresh
        </button>
      </div>

      {error ? (
        <div className="kam-card kam-empty">
          <div>{error}</div>
          <button type="button" className="btn kam-btn-primary btn-sm" onClick={load}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="kam-card kam-empty">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading…
        </div>
      ) : companies.length === 0 ? (
        <div className="kam-card kam-empty">
          <Icon name="business" size={36} className="kam-muted" />
          <div>No companies assigned to you yet. Ask an admin.</div>
        </div>
      ) : (
        <div className="kam-company-grid">
          {companies.map((c) => {
            const pending = pendingByCompany[c.companyId] || 0;
            const site = safeUrl(c.website);
            return (
              <div key={c.companyId} className="kam-card kam-company">
                <div className="kam-company__head">
                  <Avatar src={c.logoUrl} name={c.companyName} size={44} />
                  <div>
                    <div className="kam-company__name">{c.companyName}</div>
                    <div className="kam-muted small">
                      {c.industry || "Industry not set"} · assigned {formatDate(c.assignedAt)}
                    </div>
                  </div>
                </div>
                <div className="kam-company__foot">
                  {pending ? (
                    <Link to={`/?company=${c.companyId}`} className="btn kam-btn-primary btn-sm">
                      Review {pending} pending
                    </Link>
                  ) : (
                    <span className="kam-text-success small">
                      <Icon name="task_alt" size={16} /> All caught up
                    </span>
                  )}
                  {site ? (
                    <a href={site} target="_blank" rel="noopener noreferrer" className="kam-link-btn small">
                      Website <Icon name="open_in_new" size={13} />
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
