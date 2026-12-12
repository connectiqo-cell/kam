import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../app/providers/AuthProvider.jsx";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { listReviewedApplications } from "../../services/kamApi.js";
import { formatDateTime, timeAgo } from "../../lib/format.js";
import { Avatar, Icon } from "../creators/CreatorParts.jsx";
import { DecisionBadge } from "../creators/CreatorProfilePage.jsx";

const TABS = [
  { key: "all", label: "All" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

export function ReviewedPage() {
  const { config } = useEnvironment();
  const { session } = useAuth();
  const [params, setParams] = useSearchParams();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const tab = params.get("tab") || "all";
  const query = params.get("q") || "";
  const mineOnly = params.get("mine") === "1";

  const setParam = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setApplications(await listReviewedApplications(config));
    } catch (err) {
      setError(err.message || "Failed to load applications");
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: applications.length,
      approved: applications.filter((a) => a.kam_review_status === "approved").length,
      rejected: applications.filter((a) => a.kam_review_status === "rejected").length,
    }),
    [applications],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      if (tab !== "all" && a.kam_review_status !== tab) return false;
      if (mineOnly && a.kam_reviewed_by !== session?.user?.id) return false;
      if (!q) return true;
      return [a.creator.name, a.creator.username, a.campaign?.title, a.companyName].filter(Boolean).some((v) => v.toLowerCase().includes(q));
    });
  }, [applications, tab, query, mineOnly, session]);

  return (
    <div className="kam-page">
      <div className="kam-page-head">
        <div>
          <h1 className="kam-page-title">Reviewed</h1>
          <div className="kam-muted">Decisions on your companies' applications, and what the brand did next.</div>
        </div>
        <button type="button" className="btn kam-btn-ghost btn-sm" onClick={load} disabled={loading}>
          <Icon name="refresh" size={16} /> Refresh
        </button>
      </div>

      <div className="kam-toolbar">
        <div className="kam-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`kam-tab ${tab === t.key ? "kam-tab--active" : ""}`}
              onClick={() => setParam("tab", t.key === "all" ? "" : t.key)}
            >
              {t.label} <span className="kam-tab__count">{counts[t.key]}</span>
            </button>
          ))}
        </div>
        <label className="kam-toggle">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setParam("mine", e.target.checked ? "1" : "")} />
          Only my decisions
        </label>
        <div className="kam-search kam-search--compact">
          <Icon name="search" size={18} className="kam-muted" />
          <input type="search" placeholder="Search…" value={query} onChange={(e) => setParam("q", e.target.value)} aria-label="Search reviewed" />
        </div>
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
      ) : visible.length === 0 ? (
        <div className="kam-card kam-empty">
          <Icon name="history" size={36} className="kam-muted" />
          <div>{applications.length ? "No decisions match these filters." : "No decisions made yet."}</div>
        </div>
      ) : (
        <div className="kam-card kam-table-wrap">
          <table className="kam-table">
            <thead>
              <tr>
                <th>Creator</th>
                <th>Campaign</th>
                <th>Outcome</th>
                <th>Decided</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link to={`/creators/${a.creator_id}`} className="kam-person">
                      <Avatar src={a.creator.avatarUrl} name={a.creator.name} size={34} />
                      <span>
                        <span className="kam-person__name">{a.creator.name}</span>
                        {a.creator.username ? <span className="kam-muted small d-block">@{a.creator.username}</span> : null}
                      </span>
                    </Link>
                  </td>
                  <td>
                    <div>{a.campaign?.title || "Unknown campaign"}</div>
                    <div className="kam-muted small">{a.companyName}</div>
                  </td>
                  <td>
                    <DecisionBadge application={a} />
                  </td>
                  <td>
                    {a.kam_reviewed_at ? (
                      <span title={formatDateTime(a.kam_reviewed_at)}>{timeAgo(a.kam_reviewed_at)}</span>
                    ) : (
                      <span className="kam-muted" title="Approved automatically: no KAM was assigned when the creator applied">
                        Auto-approved
                      </span>
                    )}
                    {a.kam_reviewed_by && a.kam_reviewed_by === session?.user?.id ? <div className="kam-muted small">by you</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
