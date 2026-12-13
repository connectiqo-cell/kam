import { Link, Navigate, useParams } from "react-router-dom";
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
      <div className="kam-card kam-empty">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading your brands…
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="kam-card kam-empty">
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
      <div className="kam-card kam-empty">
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

/** Step 2: one brand's campaigns, the ones with work waiting first. */
export function BrandCampaignsPage() {
  const { brandId } = useParams();
  const { companies, campaigns, stats, videosEnabled } = useKamData();
  const company = companies.find((c) => c.companyId === brandId);
  if (!company) return <Navigate to="/" replace />;

  const rows = campaigns
    .filter((c) => c.brand_id === brandId)
    .map((c) => ({ campaign: c, stats: stats.byCampaign[c.id] || EMPTY_STATS }))
    .sort(
      (a, b) =>
        waitingTotal(b.stats) - waitingTotal(a.stats) ||
        (a.campaign.status === "closed") - (b.campaign.status === "closed") ||
        a.campaign.title.localeCompare(b.campaign.title),
    );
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
              {[company.industry, plural(rows.length, "campaign"), waitingTotal(brandStats) ? `${waitingTotal(brandStats)} waiting` : "all caught up"]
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
        <div className="kam-tile-grid">
          {rows.map(({ campaign: c, stats: s }) => {
            const cover = safeUrl(c.cover_image_url);
            const closed = c.status === "closed";
            const facts = [c.budget_per_winner != null && `${formatMoney(c.budget_per_winner)}/winner`, c.winner_count && plural(c.winner_count, "winner")].filter(Boolean);
            return (
              <Link
                key={c.id}
                to={`/brands/${brandId}/campaigns/${c.id}`}
                className={`kam-card kam-camp-tile ${waitingTotal(s) ? "" : "kam-camp-tile--idle"}`}
              >
                <div className="kam-camp-tile__cover" style={cover ? { backgroundImage: `url("${encodeURI(cover)}")` } : undefined}>
                  {cover ? null : <Icon name="campaign" size={34} />}
                  <span className={`kam-camp-tile__status ${closed ? "kam-camp-tile__status--closed" : ""}`}>{closed ? "Closed" : "Live"}</span>
                  {waitingTotal(s) ? <span className="kam-count-pill kam-camp-tile__pill">{waitingTotal(s)}</span> : null}
                </div>
                <div className="kam-camp-tile__body">
                  <div className="kam-camp-tile__title">{c.title}</div>
                  <div className="kam-muted small">
                    {[facts.join(" · "), c.application_deadline && `${closed ? "Closed" : "Closes"} ${formatDate(c.application_deadline)}`].filter(Boolean).join(" · ")}
                  </div>
                  <WaitingLines stats={s} videosEnabled={videosEnabled} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
