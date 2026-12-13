import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../app/providers/AuthProvider.jsx";
import { campaignPhase } from "../../lib/campaign.js";
import { formatDate, formatMoney, formatNumber, timeAgo } from "../../lib/format.js";
import { Modal } from "../../components/common/Modal.jsx";
import { Avatar, DecisionBadge, Icon, safeUrl } from "../creators/CreatorParts.jsx";
import { CampaignCard } from "../review/ApplicationDetail.jsx";
import { Breadcrumb, DataGate } from "../brands/BrandPages.jsx";
import { useKamData } from "./KamDataProvider.jsx";
import { ApplicationsPane } from "./ApplicationsPane.jsx";
import { VideoDecisionBadge, VideosPane } from "./VideosPane.jsx";

export function CampaignWorkspacePage() {
  return (
    <DataGate>
      <CampaignWorkspace />
    </DataGate>
  );
}

/** Step 3: one campaign. Applications, videos and past decisions as tabs. */
function CampaignWorkspace() {
  const { brandId, campaignId } = useParams();
  const { companies, campaigns, applications, videos, videosEnabled, status, refresh } = useKamData();
  const [params, setParams] = useSearchParams();
  const [briefOpen, setBriefOpen] = useState(false);

  const setParam = useCallback(
    (updates) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(updates)) (v ? next.set(k, v) : next.delete(k));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const company = companies.find((c) => c.companyId === brandId);
  const campaign = campaigns.find((c) => c.id === campaignId && c.brand_id === brandId);
  const campaignApps = useMemo(() => applications.filter((a) => a.campaign_id === campaignId), [applications, campaignId]);
  const campaignVideos = useMemo(() => videos.filter((v) => v.application.campaign_id === campaignId), [videos, campaignId]);

  if (!company || !campaign) return <Navigate to={company ? `/brands/${brandId}` : "/"} replace />;

  const tabs = [
    { key: "applications", label: "Applications", icon: "person_add", count: campaignApps.length },
    videosEnabled && { key: "videos", label: "Videos", icon: "smart_display", count: campaignVideos.length },
    { key: "reviewed", label: "Reviewed", icon: "history" },
  ].filter(Boolean);
  const requested = params.get("tab") || "applications";
  const tab = tabs.some((t) => t.key === requested) ? requested : "applications";
  // Search, filters and selection belong to one tab; switching starts clean.
  const switchTab = (key) => setParams(key === "applications" ? {} : { tab: key }, { replace: true });

  const cover = safeUrl(campaign.cover_image_url);
  const phase = campaignPhase(campaign);
  const facts = [
    campaign.budget_per_winner != null && `${formatMoney(campaign.budget_per_winner)}/winner`,
    campaign.winner_count && `${campaign.winner_count} winner${campaign.winner_count === 1 ? "" : "s"}`,
    campaign.min_followers && `${formatNumber(campaign.min_followers)}+ followers`,
    campaign.application_deadline && `${phase.open ? "Closes" : "Closed"} ${formatDate(campaign.application_deadline)}`,
  ].filter(Boolean);

  const crumbs = [
    ...(companies.length > 1 ? [{ label: "Brands", to: "/" }] : []),
    { label: company.companyName, to: `/brands/${brandId}` },
    { label: campaign.title },
  ];

  return (
    <div className="kam-workspace">
      <header className="kam-ws-head">
        <Breadcrumb items={crumbs} />
        <div className="kam-ws-head__row">
          <span className="kam-ws-head__thumb" style={cover ? { backgroundImage: `url("${encodeURI(cover)}")` } : undefined} aria-hidden="true">
            {cover ? null : <Icon name="campaign" size={22} />}
          </span>
          <div className="kam-ws-head__text">
            <h1 className="kam-ws-head__title">
              {campaign.title}
              <span className={`kam-camp-tile__status kam-camp-tile__status--inline kam-camp-tile__status--${phase.key}`}>
                <span className="kam-camp-tile__status-dot" />
                {phase.label}
              </span>
            </h1>
            <div className="kam-ws-head__facts">
              <Avatar src={company.logoUrl} name={company.companyName} size={18} />
              {[company.companyName, ...facts].join(" · ")}
            </div>
          </div>
          <div className="kam-ws-head__actions">
            <button type="button" className="btn kam-btn-ghost btn-sm" onClick={() => setBriefOpen(true)}>
              <Icon name="description" size={16} /> Brief
            </button>
            <button type="button" className="kam-icon-btn" onClick={refresh} disabled={status === "loading"} title="Refresh" aria-label="Refresh">
              <Icon name="refresh" size={18} />
            </button>
          </div>
        </div>
        <div className="kam-ws-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`kam-ws-tab ${tab === t.key ? "kam-ws-tab--active" : ""}`}
              onClick={() => switchTab(t.key)}
            >
              <Icon name={t.icon} size={17} />
              {t.label}
              {t.count != null ? <span className={`kam-ws-tab__count ${t.count ? "kam-ws-tab__count--hot" : ""}`}>{t.count}</span> : null}
            </button>
          ))}
        </div>
      </header>

      <div className="kam-ws-body">
        {tab === "applications" ? (
          <ApplicationsPane applications={campaignApps} params={params} setParam={setParam} />
        ) : tab === "videos" ? (
          <VideosPane videos={campaignVideos} params={params} setParam={setParam} />
        ) : (
          <ReviewedPane campaignId={campaignId} />
        )}
      </div>

      <Modal open={briefOpen} onClose={() => setBriefOpen(false)} title="Campaign brief">
        <CampaignCard campaign={campaign} companyName={company.companyName} companyLogoUrl={company.logoUrl} defaultExpanded />
      </Modal>
    </div>
  );
}

/** Decisions already made in this campaign: applications, then videos. */
function ReviewedPane({ campaignId }) {
  const { reviewed, loadReviewed, videosEnabled } = useKamData();
  const { session } = useAuth();

  useEffect(() => {
    if (reviewed.status === "idle") loadReviewed();
  }, [reviewed.status, loadReviewed]);

  if (reviewed.status === "idle" || reviewed.status === "loading") {
    return (
      <div className="kam-card kam-empty kam-pane-empty">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading decisions…
      </div>
    );
  }
  if (reviewed.status === "error") {
    return (
      <div className="kam-card kam-empty kam-pane-empty">
        <div>{reviewed.error}</div>
        <button type="button" className="btn kam-btn-primary btn-sm" onClick={loadReviewed}>
          Try again
        </button>
      </div>
    );
  }

  const apps = reviewed.applications.filter((a) => a.campaign_id === campaignId);
  const vids = reviewed.videos.filter((v) => v.application.campaign_id === campaignId);
  const by = (id) => (id && id === session?.user?.id ? " · by you" : "");

  return (
    <div className="kam-ws-scroll">
      <section className="kam-card kam-reviewed-block">
        <h2 className="kam-block__title">
          Applications <span className="kam-block__count">{apps.length}</span>
        </h2>
        {apps.length ? (
          <ul className="kam-reviewed-list">
            {apps.map((a) => (
              <li key={a.id}>
                <Link to={`/creators/${a.creator_id}`} className="kam-person">
                  <Avatar src={a.creator.avatarUrl} name={a.creator.name} size={36} />
                  <span>
                    <span className="kam-person__name">{a.creator.name}</span>
                    <span className="kam-muted small d-block">
                      {a.kam_reviewed_at ? `Decided ${timeAgo(a.kam_reviewed_at)}${by(a.kam_reviewed_by)}` : "Approved automatically (no KAM then)"}
                    </span>
                  </span>
                </Link>
                <DecisionBadge application={a} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="kam-soft-empty">No decisions on applications yet.</div>
        )}
      </section>

      {videosEnabled ? (
        <section className="kam-card kam-reviewed-block">
          <h2 className="kam-block__title">
            Videos <span className="kam-block__count">{vids.length}</span>
          </h2>
          {vids.length ? (
            <ul className="kam-reviewed-list">
              {vids.map((v) => {
                const src = safeUrl(v.watermarked_video_url);
                return (
                  <li key={v.id}>
                    <span className="kam-person">
                      <Avatar src={v.application.creator.avatarUrl} name={v.application.creator.name} size={36} />
                      <span>
                        <span className="kam-person__name">{v.application.creator.name}</span>
                        <span className="kam-muted small d-block">
                          Decided {timeAgo(v.kam_reviewed_at)}
                          {v.kam_feedback ? ` · “${v.kam_feedback}”` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="kam-reviewed-list__end">
                      {src ? (
                        <a href={src} target="_blank" rel="noopener noreferrer" className="kam-link-btn small">
                          Watch <Icon name="open_in_new" size={13} />
                        </a>
                      ) : null}
                      <VideoDecisionBadge video={v} />
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="kam-soft-empty">No decisions on videos yet.</div>
          )}
        </section>
      ) : null}
    </div>
  );
}
