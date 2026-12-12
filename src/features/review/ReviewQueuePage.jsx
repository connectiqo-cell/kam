import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listPendingApplications, reviewApplication } from "../../services/kamApi.js";
import { timeAgo } from "../../lib/format.js";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { Avatar, Icon, safeUrl } from "../creators/CreatorParts.jsx";
import { ApplicationDetail, CampaignCard, VerdictChip } from "./ApplicationDetail.jsx";
import { Modal } from "../../components/common/Modal.jsx";
import { formatMoney, formatNumber } from "../../lib/format.js";
import { buildFitChecks, fitVerdict, summarizeChecks } from "./fitCheck.js";

const isTyping = (el) => el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export function ReviewQueuePage() {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const [params, setParams] = useSearchParams();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(null); // { application, decision } awaiting confirmation
  const [deciding, setDeciding] = useState(false);
  const [decidedCount, setDecidedCount] = useState(0);
  const [briefOpen, setBriefOpen] = useState(false);

  const query = params.get("q") || "";
  const company = params.get("company") || "";
  const campaignId = params.get("campaign") || "";
  const selectedId = params.get("app");

  const setParam = useCallback(
    (key, value) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setApplications(await listPendingApplications(config));
    } catch (err) {
      setLoadError(err.message || "Failed to load applications");
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    load();
  }, [load]);

  const companies = useMemo(() => {
    const map = new Map();
    for (const a of applications) if (a.companyId) map.set(a.companyId, a.companyName);
    return [...map].sort((x, y) => x[1].localeCompare(y[1]));
  }, [applications]);

  const campaigns = useMemo(() => {
    const map = new Map();
    for (const a of applications) {
      if (company && a.companyId !== company) continue;
      if (!a.campaign) continue;
      const entry = map.get(a.campaign.id) || { campaign: a.campaign, title: a.campaign.title, companyName: a.companyName, companyLogoUrl: a.companyLogoUrl, count: 0 };
      entry.count += 1;
      map.set(a.campaign.id, entry);
    }
    return [...map];
  }, [applications, company]);

  // Campaign shown once at the top of the list: the filtered one, or the only one there is.
  const activeCampaignId = campaignId || (campaigns.length === 1 ? campaigns[0][0] : "");
  const activeCampaign = campaigns.find(([id]) => id === activeCampaignId)?.[1] || null;
  const grouped = !activeCampaignId && campaigns.length > 1;

  // Verdicts computed once per load, not on every render.
  const verdictById = useMemo(() => {
    const out = {};
    for (const a of applications) out[a.id] = fitVerdict(summarizeChecks(buildFitChecks(a.campaign, a.creator, a.pitch)));
    return out;
  }, [applications]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      if (company && a.companyId !== company) return false;
      if (campaignId && a.campaign_id !== campaignId) return false;
      if (!q) return true;
      return [a.creator.name, a.creator.username, a.creator.email, a.campaign?.title, a.pitch]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [applications, query, company, campaignId]);

  // In the grouped view, order by campaign so J/K follows what's on screen.
  const ordered = useMemo(() => {
    if (!grouped) return visible;
    const rank = new Map(campaigns.map(([id], i) => [id, i]));
    return [...visible].sort((x, y) => (rank.get(x.campaign_id) ?? 999) - (rank.get(y.campaign_id) ?? 999));
  }, [visible, grouped, campaigns]);

  const selectedIndex = Math.max(
    0,
    ordered.findIndex((a) => a.id === selectedId),
  );
  const selected = ordered[selectedIndex] || null;

  const select = useCallback((id) => setParam("app", id), [setParam]);
  const move = useCallback(
    (delta) => {
      const next = ordered[selectedIndex + delta];
      if (next) select(next.id);
    },
    [ordered, selectedIndex, select],
  );

  const requestDecision = useCallback((decision) => {
    if (selected) setPending({ application: selected, decision });
  }, [selected]);

  const confirmDecision = async () => {
    const { application, decision } = pending;
    setDeciding(true);
    try {
      await reviewApplication(config, application.id, decision);
      // Move on to the next application in the current view, like an inbox.
      const index = ordered.findIndex((a) => a.id === application.id);
      const nextUp = ordered[index + 1] || ordered[index - 1] || null;
      setApplications((prev) => prev.filter((a) => a.id !== application.id));
      select(nextUp?.id || null);
      setDecidedCount((n) => n + 1);
      addToast(
        decision === "approved"
          ? `${application.creator.name} forwarded to ${application.companyName}`
          : `${application.creator.name}'s application rejected`,
      );
      setPending(null);
    } catch (err) {
      addToast(err.message || "Failed to save decision", "error");
    } finally {
      setDeciding(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (pending || e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return;
      const key = e.key.toLowerCase();
      if (key === "j" || e.key === "ArrowDown") move(1);
      else if (key === "k" || e.key === "ArrowUp") move(-1);
      else if (key === "a") requestDecision("approved");
      else if (key === "r") requestDecision("rejected");
      else if (key === "/") document.getElementById("kam-queue-search")?.focus();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, move, requestDecision]);

  const filtersActive = query || company || campaignId;

  return (
    <div className="kam-queue">
      {loadError || loading || applications.length === 0 ? (
        <div className="kam-page-head">
          <div>
            <h1 className="kam-page-title">Review Queue</h1>
            <div className="kam-muted">
              {loading ? "Loading…" : "You're all caught up"}
              {decidedCount ? ` · ${decidedCount} reviewed this session` : ""}
            </div>
          </div>
          <button type="button" className="btn kam-btn-ghost btn-sm" onClick={load} disabled={loading}>
            <Icon name="refresh" size={16} /> Refresh
          </button>
        </div>
      ) : null}

      {loadError ? (
        <div className="kam-card kam-empty">
          <Icon name="error_outline" size={32} className="kam-text-danger" />
          <div>{loadError}</div>
          <button type="button" className="btn kam-btn-primary btn-sm" onClick={load}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="kam-card kam-empty">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading applications…
        </div>
      ) : applications.length === 0 ? (
        <div className="kam-card kam-empty">
          <Icon name="task_alt" size={40} className="kam-text-success" />
          <div className="kam-empty__title">Nothing waiting for review</div>
          <div className="kam-muted small">New applications to your companies' campaigns will appear here.</div>
        </div>
      ) : (
        <div className="kam-split">
          <aside className="kam-list kam-card">
            <div className="kam-list__head">
              <h1 className="kam-list__title">
                Review Queue<span className="kam-list__count">{applications.length}</span>
              </h1>
              <button type="button" className="kam-icon-btn" onClick={load} disabled={loading} title="Refresh" aria-label="Refresh">
                <Icon name="refresh" size={18} />
              </button>
            </div>
            <div className="kam-list__filters">
              <div className="kam-search">
                <Icon name="search" size={18} className="kam-muted" />
                <input
                  id="kam-queue-search"
                  type="search"
                  placeholder="Search creators, campaigns…"
                  value={query}
                  onChange={(e) => setParam("q", e.target.value)}
                  aria-label="Search applications"
                />
              </div>
              <div className="kam-list__selects">
                {companies.length > 1 ? (
                  <select
                    className="form-select form-select-sm"
                    value={company}
                    onChange={(e) => {
                      setParam("company", e.target.value);
                      setParam("campaign", "");
                    }}
                    aria-label="Filter by company"
                  >
                    <option value="">All companies</option>
                    {companies.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : null}
                <select
                  className="form-select form-select-sm"
                  value={campaignId}
                  onChange={(e) => setParam("campaign", e.target.value)}
                  aria-label="Filter by campaign"
                >
                  <option value="">All campaigns</option>
                  {campaigns.map(([id, c]) => (
                    <option key={id} value={id}>
                      {c.title} ({c.count})
                    </option>
                  ))}
                </select>
              </div>
              {activeCampaign ? <CampaignContext entry={activeCampaign} onOpenBrief={() => setBriefOpen(true)} /> : null}
            </div>

            <div className="kam-list__items" role="listbox" aria-label="Applications">
              {visible.length === 0 ? (
                <div className="kam-muted small p-3">
                  No applications match.{" "}
                  {filtersActive ? (
                    <button type="button" className="kam-link-btn" onClick={() => setParams({}, { replace: true })}>
                      Clear filters
                    </button>
                  ) : null}
                </div>
              ) : (
                ordered.map((a, i) => {
                  const active = selected?.id === a.id;
                  const groupStart = grouped && (i === 0 || ordered[i - 1].campaign_id !== a.campaign_id);
                  const groupEntry = groupStart ? campaigns.find(([id]) => id === a.campaign_id)?.[1] : null;
                  return (
                    <Fragment key={a.id}>
                    {groupStart ? (
                      <button type="button" className="kam-group-head" onClick={() => setParam("campaign", a.campaign_id)} title="Show only this campaign">
                        <span className="kam-group-head__title">{a.campaign?.title || "Unknown campaign"}</span>
                        <span className="kam-group-head__count">{groupEntry?.count}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`kam-list-item ${active ? "kam-list-item--active" : ""}`}
                      onClick={() => select(a.id)}
                    >
                      <Avatar src={a.creator.avatarUrl} name={a.creator.name} size={38} />
                      <span className="kam-list-item__body">
                        <span className="kam-list-item__row">
                          <span className="kam-list-item__name">{a.creator.name}</span>
                          <span className="kam-list-item__time">{timeAgo(a.applied_at)}</span>
                        </span>
                        <span className="kam-list-item__campaign">
                          {a.creator.headline || a.creator.category || (a.creator.username ? `@${a.creator.username}` : "")}
                        </span>
                        <span className="kam-list-item__meta">
                          <VerdictChip verdict={verdictById[a.id]} size="sm" />
                        </span>
                      </span>
                    </button>
                    </Fragment>
                  );
                })
              )}
            </div>
            <div className="kam-list__foot">
              <kbd>J</kbd> <kbd>K</kbd> move · <kbd>A</kbd> approve · <kbd>R</kbd> reject · <kbd>/</kbd> search
              {decidedCount ? <span className="float-end">{decidedCount} done</span> : null}
            </div>
          </aside>

          {selected ? (
            <ApplicationDetail
              key={selected.id}
              application={selected}
              position={selectedIndex + 1}
              total={ordered.length}
              showCampaign={!activeCampaign}
              onPrev={() => move(-1)}
              onNext={() => move(1)}
              onDecide={requestDecision}
              deciding={deciding}
            />
          ) : (
            <div className="kam-card kam-empty">Select an application.</div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pending)}
        busy={deciding}
        tone={pending?.decision === "rejected" ? "danger" : "primary"}
        title={pending?.decision === "rejected" ? "Reject this application?" : "Approve and forward?"}
        confirmLabel={pending?.decision === "rejected" ? "Reject" : "Approve & forward"}
        onConfirm={confirmDecision}
        onCancel={() => !deciding && setPending(null)}
      >
        {pending ? (
          pending.decision === "rejected" ? (
            <p>
              <strong>{pending.application.creator.name}</strong> won't be shown to{" "}
              <strong>{pending.application.companyName}</strong> for “{pending.application.campaign?.title}”.
            </p>
          ) : (
            <p>
              <strong>{pending.application.creator.name}</strong>'s application to “{pending.application.campaign?.title}” will be sent to{" "}
              <strong>{pending.application.companyName}</strong> to shortlist or accept.
            </p>
          )
        ) : null}
        <p className="kam-muted small mb-0">Once saved, only an admin can change this decision.</p>
      </ConfirmDialog>
      <Modal open={briefOpen && Boolean(activeCampaign)} onClose={() => setBriefOpen(false)} title="Campaign brief">
        {activeCampaign ? (
          <CampaignCard campaign={activeCampaign.campaign} companyName={activeCampaign.companyName} companyLogoUrl={activeCampaign.companyLogoUrl} defaultExpanded />
        ) : null}
      </Modal>
    </div>
  );
}

/** The selected campaign, shown once above its applicants. */
function CampaignContext({ entry, onOpenBrief }) {
  const c = entry.campaign;
  const cover = safeUrl(c.cover_image_url);
  const facts = [
    c.budget_per_winner != null && `${formatMoney(c.budget_per_winner)} / winner`,
    c.winner_count && `${c.winner_count} winners`,
    c.min_followers && `${formatNumber(c.min_followers)}+ followers`,
  ].filter(Boolean);
  return (
    <div className="kam-ctx">
      <div className="kam-ctx__thumb" style={cover ? { backgroundImage: `url("${encodeURI(cover)}")` } : undefined} />
      <div className="kam-ctx__body">
        <div className="kam-ctx__title" title={c.title}>
          {c.title}
        </div>
        <div className="kam-ctx__meta">
          {entry.companyName} · {entry.count} applicant{entry.count === 1 ? "" : "s"}
        </div>
        {facts.length ? <div className="kam-ctx__facts">{facts.join(" · ")}</div> : null}
        <button type="button" className="kam-link-btn kam-ctx__brief" onClick={onOpenBrief}>
          View brief <Icon name="north_east" size={13} />
        </button>
      </div>
    </div>
  );
}
