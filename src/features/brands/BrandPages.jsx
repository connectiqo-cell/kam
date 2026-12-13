import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { campaignPhase } from "../../lib/campaign.js";
import { formatDate, formatMoney, timeAgo } from "../../lib/format.js";
import { Avatar, Icon, safeUrl } from "../creators/CreatorParts.jsx";
import { EMPTY_STATS, useKamData } from "../workspace/KamDataProvider.jsx";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function Breadcrumb({ items }) {
  return (
    <nav className="kam-crumbs" aria-label="Breadcrumb">
      {items.map((item, i) => (
        <span key={item.label} className="kam-crumbs__item">
          {i > 0 ? <Icon name="chevron_right" size={16} className="kam-crumbs__sep" /> : null}
          {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** Loading / error / empty states shared by the brand screens. */
export function DataGate({ children }) {
  const { status, error, refresh, companies } = useKamData();
  if (status === "loading" && !companies.length) {
    return (
      <div className="kam-card kam-empty kam-gate">
        <span className="spinner-border kam-gate__spinner" aria-hidden="true" />
        <div className="kam-empty__title">Loading your brands…</div>
        <div className="kam-muted small">Fetching campaigns, applications and videos</div>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="kam-card kam-empty kam-gate">
        <Icon name="error_outline" size={32} className="kam-text-danger" />
        <div>{error}</div>
        <button type="button" className="btn kam-btn-primary btn-sm" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  }
  if (!companies.length) {
    return (
      <div className="kam-card kam-empty kam-gate">
        <Icon name="business" size={36} className="kam-muted" />
        <div className="kam-empty__title">No brands assigned to you yet</div>
        <div className="kam-muted small">Ask an admin to assign you a brand.</div>
      </div>
    );
  }
  return children;
}

function RefreshButton() {
  const { status, refresh } = useKamData();
  return (
    <button type="button" className="btn kam-btn-ghost btn-sm" onClick={refresh} disabled={status === "loading"}>
      <Icon name="refresh" size={16} /> {status === "loading" ? "Refreshing…" : "Refresh"}
    </button>
  );
}

function WaitingLines({ stats, videosEnabled }) {
  if (!stats.applications && !stats.videos) {
    return (
      <div className="kam-waiting kam-waiting--done">
        <Icon name="task_alt" size={16} /> All caught up
      </div>
    );
  }
  return (
    <div className="kam-waiting">
      {stats.applications ? (
        <span className="kam-waiting__item">
          <Icon name="person_add" size={16} /> {plural(stats.applications, "application")}
        </span>
      ) : null}
      {videosEnabled && stats.videos ? (
        <span className="kam-waiting__item">
          <Icon name="smart_display" size={16} /> {plural(stats.videos, "video")}
        </span>
      ) : null}
      {stats.oldest ? <span className="kam-waiting__oldest">Oldest from {timeAgo(stats.oldest)}</span> : null}
    </div>
  );
}

const waitingTotal = (s) => s.applications + s.videos;

/** Step 1: the KAM's brands, most waiting first. */
export function BrandsPage() {
  const { companies, campaigns, stats, videosEnabled } = useKamData();

  // One brand: nothing to choose, go straight to its campaigns.
  if (companies.length === 1) return <Navigate to={`/brands/${companies[0].companyId}`} replace />;

  const rows = companies
    .map((c) => ({ ...c, stats: stats.byBrand[c.companyId] || EMPTY_STATS, campaignCount: campaigns.filter((x) => x.brand_id === c.companyId).length }))
    .sort((a, b) => waitingTotal(b.stats) - waitingTotal(a.stats) || a.companyName.localeCompare(b.companyName));
  const total = rows.reduce((n, r) => n + waitingTotal(r.stats), 0);
  const busy = rows.filter((r) => waitingTotal(r.stats)).length;

  return (
    <div className="kam-page kam-page--wide">
      <div className="kam-page-head">
        <div>
          <h1 className="kam-page-title">Your brands</h1>
          <div className="kam-muted">{total ? `${plural(total, "item")} waiting across ${plural(busy, "brand")}` : "Nothing waiting. You're all caught up."}</div>
        </div>
        <RefreshButton />
      </div>

      <div className="kam-tile-grid">
        {rows.map((c) => (
          <Link key={c.companyId} to={`/brands/${c.companyId}`} className={`kam-card kam-brand-tile ${waitingTotal(c.stats) ? "" : "kam-brand-tile--idle"}`}>
            <div className="kam-brand-tile__head">
              <Avatar src={c.logoUrl} name={c.companyName} size={52} />
              <div className="kam-brand-tile__name-wrap">
                <div className="kam-brand-tile__name">{c.companyName}</div>
                <div className="kam-muted small">{c.industry || "Brand"}</div>
              </div>
              {waitingTotal(c.stats) ? <span className="kam-count-pill">{waitingTotal(c.stats)}</span> : null}
            </div>
            <WaitingLines stats={c.stats} videosEnabled={videosEnabled} />
            <div className="kam-brand-tile__foot">
              <span>{plural(c.campaignCount, "campaign")}</span>
              <span className="kam-brand-tile__go">
                Open <Icon name="arrow_forward" size={16} />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

const PHASE_TABS = [
  { key: "live", label: "Open", empty: "No campaigns are taking applications right now." },
  { key: "ended", label: "Applications closed", empty: "No campaigns are past their application deadline." },
  { key: "closed", label: "Closed", empty: "No closed campaigns." },
];

/** Step 2: one brand's campaigns, in Open / Applications closed / Closed tabs. */
export function BrandCampaignsPage() {
  const { brandId } = useParams();
  const { companies, campaigns, stats, videosEnabled } = useKamData();
  const [params, setParams] = useSearchParams();
  const company = companies.find((c) => c.companyId === brandId);
  if (!company) return <Navigate to="/" replace />;

  const rows = campaigns
    .filter((c) => c.brand_id === brandId)
    .map((c) => ({ campaign: c, phase: campaignPhase(c), stats: stats.byCampaign[c.id] || EMPTY_STATS }))
    .sort((a, b) => waitingTotal(b.stats) - waitingTotal(a.stats) || a.campaign.title.localeCompare(b.campaign.title));
  const groups = PHASE_TABS.map((t) => {
    const items = rows.filter((r) => r.phase.key === t.key);
    return { ...t, items, waiting: items.reduce((n, r) => n + waitingTotal(r.stats), 0) };
  });
  // Default to the first tab that has campaigns, Open first.
  const requested = params.get("status");
  const active = groups.find((g) => g.key === requested) || groups.find((g) => g.items.length) || groups[0];
  const counts = Object.fromEntries(groups.map((g) => [g.key, g.items.length]));
  const brandStats = stats.byBrand[brandId] || EMPTY_STATS;
  const site = safeUrl(company.website);

  return (
    <div className="kam-page kam-page--wide">
      {companies.length > 1 ? <Breadcrumb items={[{ label: "Brands", to: "/" }, { label: company.companyName }]} /> : null}
      <div className="kam-page-head">
        <div className="kam-brand-head">
          <Avatar src={company.logoUrl} name={company.companyName} size={48} />
          <div>
            <h1 className="kam-page-title">{company.companyName}</h1>
            <div className="kam-muted">
              {[company.industry, `${counts.live} open · ${counts.ended + counts.closed} closed`, waitingTotal(brandStats) ? `${waitingTotal(brandStats)} waiting` : "all caught up"]
                .filter(Boolean)
                .join(" · ")}
              {site ? (
                <>
                  {" · "}
                  <a href={site} target="_blank" rel="noopener noreferrer" className="kam-link-btn">
                    Website <Icon name="open_in_new" size={13} />
                  </a>
                </>
              ) : null}
            </div>
          </div>
        </div>
        <RefreshButton />
      </div>

      {rows.length === 0 ? (
        <div className="kam-card kam-empty">
          <Icon name="campaign" size={36} className="kam-muted" />
          <div>{company.companyName} hasn't created any campaigns yet.</div>
        </div>
      ) : (
        <>
          <div className="kam-phase-tabs" role="tablist" aria-label="Campaign status">
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={active.key === g.key}
                className={`kam-phase-tab kam-phase-tab--${g.key} ${active.key === g.key ? "kam-phase-tab--active" : ""}`}
                onClick={() => setParams(g.key === "live" ? {} : { status: g.key }, { replace: true })}
              >
                <span className="kam-phase-tab__dot" />
                {g.label}
                <span className="kam-phase-tab__count">{g.items.length}</span>
                {g.waiting ? (
                  <span className="kam-phase-tab__waiting" title="Applications and videos waiting for your review">
                    {g.waiting} waiting
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          {active.items.length ? (
            <div className="kam-tile-grid">
              {active.items.map((r) => (
                <CampaignTile key={r.campaign.id} row={r} brandId={brandId} videosEnabled={videosEnabled} />
              ))}
            </div>
          ) : (
            <div className="kam-card kam-empty">
              <Icon name="campaign" size={32} className="kam-muted" />
              <div>{active.empty}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CampaignTile({ row, brandId, videosEnabled }) {
  const { campaign: c, phase, stats: s } = row;
  const cover = safeUrl(c.cover_image_url);
  const facts = [c.budget_per_winner != null && `${formatMoney(c.budget_per_winner)}/winner`, c.winner_count && plural(c.winner_count, "winner")].filter(Boolean);
  const when = c.application_deadline ? `${phase.open ? "Closes" : "Closed"} ${formatDate(c.application_deadline)}` : null;
  return (
    <Link
      to={`/brands/${brandId}/campaigns/${c.id}`}
      className={`kam-card kam-camp-tile ${phase.open ? "" : "kam-camp-tile--closed"} ${waitingTotal(s) ? "" : "kam-camp-tile--idle"}`}
    >
      <div className="kam-camp-tile__cover">
        {cover ? (
          <span className="kam-camp-tile__img" style={{ backgroundImage: `url("${encodeURI(cover)}")` }} aria-hidden="true" />
        ) : (
          <Icon name="campaign" size={34} className="kam-camp-tile__img-icon" />
        )}
        <span className={`kam-camp-tile__status kam-camp-tile__status--${phase.key}`}>
          <span className="kam-camp-tile__status-dot" />
          {phase.label}
        </span>
        {waitingTotal(s) ? <span className="kam-count-pill kam-camp-tile__pill">{waitingTotal(s)}</span> : null}
      </div>
      <div className="kam-camp-tile__body">
        <div className="kam-camp-tile__title">{c.title}</div>
        <div className="kam-muted small">{[facts.join(" · "), when].filter(Boolean).join(" · ")}</div>
        <WaitingLines stats={s} videosEnabled={videosEnabled} />
      </div>
    </Link>
  );
}
