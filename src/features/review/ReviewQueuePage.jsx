import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listPendingApplications, reviewApplication } from "../../services/kamApi.js";
import { formatMoney, formatNumber, timeAgo } from "../../lib/format.js";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { Modal } from "../../components/common/Modal.jsx";
import { Avatar, BrandIcon, Icon, safeUrl } from "../creators/CreatorParts.jsx";
import { ApplicationDetail, CampaignCard, VerdictChip } from "./ApplicationDetail.jsx";
import { buildFitChecks, fitVerdict, summarizeChecks } from "./fitCheck.js";

const FIT_TABS = [
  { key: "", label: "All" },
  { key: "strong", label: "Strong" },
  { key: "mixed", label: "Mixed" },
  { key: "weak", label: "Weak" },
];
const FIT_RANK = { strong: 0, mixed: 1, weak: 2 };
const SORTS = [
  { key: "oldest", label: "Oldest first" },
  { key: "newest", label: "Newest first" },
  { key: "fit", label: "Best fit first" },
];

const capitalize = (s) => (s ? s.replace(/(^|[\s,])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase()) : s);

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
  const fit = params.get("fit") || "";
  const sort = params.get("sort") || "oldest";
  const selectedId = params.get("app");

  const setParam = useCallback(
    (updates) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(updates)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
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

  // Verdicts computed once per load, not on every render.
  const verdictById = useMemo(() => {
    const out = {};
    for (const a of applications) out[a.id] = fitVerdict(summarizeChecks(buildFitChecks(a.campaign, a.creator, a.pitch)));
    return out;
  }, [applications]);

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
      const entry = map.get(a.campaign.id) || { id: a.campaign.id, campaign: a.campaign, companyName: a.companyName, companyLogoUrl: a.companyLogoUrl, count: 0 };
      entry.count += 1;
      map.set(a.campaign.id, entry);
    }
    return [...map.values()];
  }, [applications, company]);

  // The campaign shown once at the top of the list: the chosen one, or the only one there is.
  const activeCampaignId = campaignId || (campaigns.length === 1 ? campaigns[0].id : "");
  const activeCampaign = campaigns.find((c) => c.id === activeCampaignId) || null;
  const grouped = !activeCampaignId && campaigns.length > 1;

  // Applications in the current campaign/company/search scope (before the fit tab).
  const inScope = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      if (company && a.companyId !== company) return false;
      if (activeCampaignId && a.campaign_id !== activeCampaignId) return false;
      if (!q) return true;
      return [a.creator.name, a.creator.username, a.creator.headline, a.creator.location, a.campaign?.title, a.pitch]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [applications, query, company, activeCampaignId]);

  const fitCounts = useMemo(() => {
    const out = { "": inScope.length, strong: 0, mixed: 0, weak: 0 };
    for (const a of inScope) out[verdictById[a.id].key] += 1;
    return out;
  }, [inScope, verdictById]);

  const ordered = useMemo(() => {
    const list = fit ? inScope.filter((a) => verdictById[a.id].key === fit) : [...inScope];
    const byTime = (x, y) => new Date(x.applied_at) - new Date(y.applied_at);
    const compare =
      sort === "newest"
        ? (x, y) => -byTime(x, y)
        : sort === "fit"
          ? (x, y) => FIT_RANK[verdictById[x.id].key] - FIT_RANK[verdictById[y.id].key] || byTime(x, y)
          : byTime;
    if (!grouped) return list.sort(compare);
    const rank = new Map(campaigns.map((c, i) => [c.id, i]));
    return list.sort((x, y) => (rank.get(x.campaign_id) ?? 999) - (rank.get(y.campaign_id) ?? 999) || compare(x, y));
  }, [inScope, fit, sort, grouped, campaigns, verdictById]);

  const selectedIndex = Math.max(
    0,
    ordered.findIndex((a) => a.id === selectedId),
  );
  const selected = ordered[selectedIndex] || null;

  const select = useCallback((id) => setParam({ app: id }), [setParam]);
  const move = (delta) => {
    const next = ordered[selectedIndex + delta];
    if (next) select(next.id);
  };

  const requestDecision = (decision) => {
    if (selected) setPending({ application: selected, decision });
  };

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

  const filtersActive = query || fit;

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
          <aside className="kam-side kam-card">
            <div className="kam-side__head">
              <div>
                <h1 className="kam-side__title">Review Queue</h1>
                <div className="kam-side__sub">
                  {applications.length} waiting{decidedCount ? ` · ${decidedCount} done today` : ""}
                </div>
              </div>
              <button type="button" className="kam-icon-btn" onClick={load} disabled={loading} title="Refresh" aria-label="Refresh">
                <Icon name="refresh" size={18} />
              </button>
            </div>

            <div className="kam-side__controls">
              {companies.length > 1 ? (
                <select
                  className="form-select form-select-sm"
                  value={company}
                  onChange={(e) => setParam({ company: e.target.value, campaign: "", app: "" })}
                  aria-label="Company"
                >
                  <option value="">All companies</option>
                  {companies.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : null}

              <CampaignPicker
                campaigns={campaigns}
                active={activeCampaign}
                total={campaigns.reduce((n, c) => n + c.count, 0)}
                canClear={campaigns.length > 1}
                onChange={(id) => setParam({ campaign: id, app: "" })}
                onOpenBrief={() => setBriefOpen(true)}
              />

              <div className="kam-search kam-search--soft">
                <Icon name="search" size={18} className="kam-muted" />
                <input
                  type="search"
                  placeholder="Search name, city, pitch…"
                  value={query}
                  onChange={(e) => setParam({ q: e.target.value })}
                  aria-label="Search applicants"
                />
              </div>

              <div className="kam-side__row">
                <div className="kam-fit-tabs" role="tablist" aria-label="Filter by fit">
                  {FIT_TABS.map((t) => (
                    <button
                      key={t.key || "all"}
                      type="button"
                      role="tab"
                      aria-selected={fit === t.key}
                      className={`kam-fit-tab ${t.key ? `kam-fit-tab--${t.key}` : ""} ${fit === t.key ? "kam-fit-tab--active" : ""}`}
                      onClick={() => setParam({ fit: t.key, app: "" })}
                      disabled={t.key && !fitCounts[t.key]}
                    >
                      {t.label}
                      <span className="kam-fit-tab__count">{fitCounts[t.key]}</span>
                    </button>
                  ))}
                </div>
              </div>
              <label className="kam-sort">
                <Icon name="sort" size={16} className="kam-muted" />
                <select value={sort} onChange={(e) => setParam({ sort: e.target.value === "oldest" ? "" : e.target.value })} aria-label="Sort">
                  {SORTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="kam-side__list" role="listbox" aria-label="Applicants">
              {ordered.length === 0 ? (
                <div className="kam-side__empty">
                  No applicants match.
                  {filtersActive ? (
                    <button type="button" className="kam-link-btn" onClick={() => setParam({ q: "", fit: "" })}>
                      Clear filters
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  {ordered.map((a, i) => {
                    const active = selected?.id === a.id;
                    const groupStart = grouped && (i === 0 || ordered[i - 1].campaign_id !== a.campaign_id);
                    const groupEntry = groupStart ? campaigns.find((c) => c.id === a.campaign_id) : null;
                    const sub = [a.creator.headline || a.creator.category, capitalize(a.creator.location)].filter(Boolean).join(" · ");
                    return (
                      <Fragment key={a.id}>
                        {groupStart ? (
                          <button type="button" className="kam-group-head" onClick={() => setParam({ campaign: a.campaign_id })} title="Show only this campaign">
                            <span className="kam-group-head__title">{a.campaign?.title || "Unknown campaign"}</span>
                            <span className="kam-group-head__count">{groupEntry?.count}</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`kam-applicant ${active ? "kam-applicant--active" : ""}`}
                          onClick={() => select(a.id)}
                        >
                          <Avatar src={a.creator.avatarUrl} name={a.creator.name} size={42} />
                          <span className="kam-applicant__body">
                            <span className="kam-applicant__row">
                              <span className="kam-applicant__name">{a.creator.name}</span>
                              <span className="kam-applicant__time">{timeAgo(a.applied_at)}</span>
                            </span>
                            {sub ? <span className="kam-applicant__sub">{sub}</span> : null}
                            <span className="kam-applicant__row kam-applicant__row--meta">
                              <VerdictChip verdict={verdictById[a.id]} size="sm" />
                              <span className="kam-applicant__socials">
                                {["instagram", "youtube", "x"].map((p) =>
                                  a.creator.socials?.[p] ? <BrandIcon key={p} platform={p} size={14} /> : null,
                                )}
                              </span>
                            </span>
                          </span>
                        </button>
                      </Fragment>
                    );
                  })}
                  <div className="kam-side__end">
                    <Icon name="done_all" size={16} />
                    {ordered.length === 1 ? "That's the only applicant here" : `That's all ${ordered.length} applicants`}
                  </div>
                </>
              )}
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
            <div className="kam-card kam-empty">
              <Icon name="person_search" size={36} className="kam-muted" />
              <div>No applicant selected.</div>
            </div>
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
              <strong>{pending.application.creator.name}</strong> won't be shown to <strong>{pending.application.companyName}</strong> for “
              {pending.application.campaign?.title}”.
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

function CampaignThumb({ campaign, size = 48 }) {
  const cover = safeUrl(campaign?.cover_image_url);
  return (
    <span
      className="kam-camp-thumb"
      style={{ width: size, height: size, ...(cover ? { backgroundImage: `url("${encodeURI(cover)}")` } : {}) }}
      aria-hidden="true"
    >
      {cover ? null : <Icon name="campaign" size={size * 0.45} />}
    </span>
  );
}

/**
 * One control for choosing the campaign and seeing what it is: a card that
 * opens a list of campaigns. Replaces a separate dropdown + context card.
 */
function CampaignPicker({ campaigns, active, total, canClear, onChange, onOpenBrief }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const c = active?.campaign;
  const facts = c
    ? [
        c.budget_per_winner != null && `${formatMoney(c.budget_per_winner)}/winner`,
        c.winner_count && `${c.winner_count} winners`,
        c.min_followers && `${formatNumber(c.min_followers)}+ followers`,
      ].filter(Boolean)
    : [];

  return (
    <div className="kam-picker" ref={ref}>
      <div className={`kam-picker__card ${open ? "kam-picker__card--open" : ""}`}>
        <button type="button" className="kam-picker__trigger" onClick={() => setOpen((x) => !x)} aria-haspopup="listbox" aria-expanded={open}>
          {active ? (
            <CampaignThumb campaign={c} />
          ) : (
            <span className="kam-camp-thumb kam-camp-thumb--all" style={{ width: 48, height: 48 }}>
              <Icon name="layers" size={22} />
            </span>
          )}
          <span className="kam-picker__text">
            <span className="kam-picker__eyebrow">{active ? active.companyName : "Showing"}</span>
            <span className="kam-picker__title">{active ? c.title : "All campaigns"}</span>
            <span className="kam-picker__meta">
              {active ? `${active.count} applicant${active.count === 1 ? "" : "s"}` : `${total} applicants · ${campaigns.length} campaigns`}
            </span>
          </span>
          {campaigns.length > 1 ? <Icon name={open ? "expand_less" : "expand_more"} size={20} className="kam-picker__chev" /> : null}
        </button>
        {active ? (
          <div className="kam-picker__foot">
            <span className="kam-picker__facts">{facts.join(" · ")}</span>
            <button type="button" className="kam-link-btn" onClick={onOpenBrief}>
              Brief <Icon name="north_east" size={13} />
            </button>
          </div>
        ) : null}
      </div>

      {open && campaigns.length > 1 ? (
        <div className="kam-picker__menu" role="listbox">
          {canClear ? (
            <button
              type="button"
              role="option"
              aria-selected={!active}
              className={`kam-picker__option ${!active ? "kam-picker__option--active" : ""}`}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <span className="kam-camp-thumb kam-camp-thumb--all" style={{ width: 34, height: 34 }}>
                <Icon name="layers" size={17} />
              </span>
              <span className="kam-picker__option-text">All campaigns</span>
              <span className="kam-picker__option-count">{total}</span>
            </button>
          ) : null}
          {campaigns.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="option"
              aria-selected={active?.id === entry.id}
              className={`kam-picker__option ${active?.id === entry.id ? "kam-picker__option--active" : ""}`}
              onClick={() => {
                onChange(entry.id);
                setOpen(false);
              }}
            >
              <CampaignThumb campaign={entry.campaign} size={34} />
              <span className="kam-picker__option-text">
                {entry.campaign.title}
                <span className="kam-picker__option-sub">{entry.companyName}</span>
              </span>
              <span className="kam-picker__option-count">{entry.count}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
