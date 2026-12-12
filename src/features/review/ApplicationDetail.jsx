import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { listCreatorVideos } from "../../services/kamApi.js";
import { formatDate, formatDateTime, formatMoney, formatNumber, timeAgo } from "../../lib/format.js";
import { Avatar, CreatorHero, Icon, VideoGrid, safeUrl } from "../creators/CreatorParts.jsx";
import { buildFitChecks, fitVerdict, summarizeChecks } from "./fitCheck.js";

const CHECK_ICON = { pass: "check", fail: "close", manual: "priority_high", info: "info" };

export function VerdictChip({ verdict, size = "md" }) {
  return (
    <span className={`kam-verdict kam-verdict--${verdict.key} kam-verdict--${size}`} title={verdict.hint}>
      <span className="kam-verdict__dot" />
      {verdict.label}
    </span>
  );
}

/** Scorecard: verdict on top, then a plain checklist with small status icons. */
export function FitScorecard({ checks }) {
  const summary = summarizeChecks(checks);
  const verdict = fitVerdict(summary);
  return (
    <section className="kam-scorecard">
      <header className="kam-scorecard__head">
        <div>
          <div className="kam-scorecard__title">Campaign fit</div>
          <div className="kam-scorecard__counts">
            {summary.pass} met · {summary.fail} gap{summary.fail === 1 ? "" : "s"} · {summary.manual} to verify
          </div>
        </div>
        <VerdictChip verdict={verdict} />
      </header>
      {checks.length ? (
        <ul className="kam-scorecard__list">
          {checks.map((c, i) => (
            <li key={i} className={`kam-signal kam-signal--${c.status}`}>
              <span className="kam-signal__icon">
                <Icon name={CHECK_ICON[c.status]} size={14} />
              </span>
              <div className="kam-signal__body">
                <div className="kam-signal__label">{c.label}</div>
                {c.detail ? <div className="kam-signal__detail">{c.detail}</div> : null}
              </div>
              {c.link && safeUrl(c.link) ? (
                <a href={safeUrl(c.link)} target="_blank" rel="noopener noreferrer" className="kam-signal__link">
                  {c.linkLabel || "Open"} <Icon name="north_east" size={13} />
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="kam-soft-empty">The campaign lists no requirements to compare against.</div>
      )}
    </section>
  );
}

/** The campaign the creator applied to, as a card with its cover image. */
export function CampaignCard({ campaign, companyName, companyLogoUrl }) {
  const [expanded, setExpanded] = useState(false);
  if (!campaign) return <div className="kam-soft-empty">Campaign details unavailable.</div>;

  const chips = [
    campaign.budget_per_winner != null && { icon: "payments", text: `${formatMoney(campaign.budget_per_winner)} per winner` },
    campaign.winner_count && { icon: "emoji_events", text: `${campaign.winner_count} winner${campaign.winner_count === 1 ? "" : "s"}` },
    campaign.content_type && { icon: "movie", text: campaign.content_type },
    campaign.video_duration_seconds && { icon: "timer", text: `${campaign.video_duration_seconds}s video` },
    campaign.min_followers && { icon: "group", text: `${formatNumber(campaign.min_followers)}+ followers` },
    campaign.platforms?.length && { icon: "devices", text: campaign.platforms.join(", ") },
    campaign.location && { icon: "place", text: campaign.location },
    campaign.application_deadline && { icon: "event", text: `Closes ${formatDate(campaign.application_deadline)}` },
  ].filter(Boolean);

  const brief = [
    ["About", campaign.description],
    ["Objectives", campaign.objectives],
    ["Audience", campaign.target_audience],
    ["Eligibility", campaign.eligibility_criteria],
    ["Usage rights", campaign.content_usage_rights],
  ].filter(([, v]) => v);

  const cover = safeUrl(campaign.cover_image_url);

  return (
    <section className="kam-campaign">
      <div className="kam-campaign__cover" style={cover ? { backgroundImage: `url("${encodeURI(cover)}")` } : undefined}>
        {campaign.category ? <span className="kam-campaign__tag">{campaign.category}</span> : null}
      </div>
      <div className="kam-campaign__body">
        <div className="kam-campaign__brand">
          <Avatar src={companyLogoUrl} name={companyName} size={22} />
          {companyName}
        </div>
        <h3 className="kam-campaign__title">{campaign.title}</h3>
        <div className="kam-campaign__chips">
          {chips.map((c) => (
            <span key={c.text} className="kam-campaign__chip">
              <Icon name={c.icon} size={14} />
              {c.text}
            </span>
          ))}
        </div>
        {brief.length ? (
          <>
            <div className={`kam-campaign__brief ${expanded ? "" : "kam-campaign__brief--clamped"}`}>
              {brief.map(([k, v]) => (
                <p key={k}>
                  <strong>{k}. </strong>
                  {v}
                </p>
              ))}
            </div>
            <button type="button" className="kam-link-btn" onClick={() => setExpanded((x) => !x)}>
              {expanded ? "Show less" : "Read full brief"}
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}

/** Right-hand panel of the review queue: everything needed to decide one application. */
export function ApplicationDetail({ application, position, total, onPrev, onNext, onDecide, deciding }) {
  const { config } = useEnvironment();
  const { creator, campaign } = application;
  const [videos, setVideos] = useState({ creatorId: null, items: [] });

  useEffect(() => {
    if (!creator.id || !creator.videoCount) return;
    let cancelled = false;
    listCreatorVideos(config, creator.id)
      .then((items) => !cancelled && setVideos({ creatorId: creator.id, items }))
      .catch(() => !cancelled && setVideos({ creatorId: creator.id, items: [] }));
    return () => {
      cancelled = true;
    };
  }, [config, creator.id, creator.videoCount]);

  const checks = useMemo(() => buildFitChecks(campaign, creator, application.pitch), [campaign, creator, application.pitch]);
  const shownVideos = videos.creatorId === creator.id ? videos.items : [];
  const pitch = (application.pitch || "").trim();

  return (
    <article className="kam-detail" aria-label={`Application from ${creator.name}`}>
      {/* Decision bar stays at the top so it's visible on any screen height. */}
      <header className="kam-detail__bar">
        <div className="kam-detail__nav">
          <button type="button" className="kam-icon-btn" onClick={onPrev} disabled={position <= 1} title="Previous (K)" aria-label="Previous application">
            <Icon name="chevron_left" />
          </button>
          <span className="kam-detail__position">
            {position} of {total}
          </span>
          <button type="button" className="kam-icon-btn" onClick={onNext} disabled={position >= total} title="Next (J)" aria-label="Next application">
            <Icon name="chevron_right" />
          </button>
        </div>
        <span className="kam-detail__applied" title={formatDateTime(application.applied_at)}>
          <VerdictChip verdict={fitVerdict(summarizeChecks(checks))} size="sm" />
          Applied {timeAgo(application.applied_at)}
        </span>
        <div className="kam-detail__decide">
          <button type="button" className="btn kam-btn-danger-outline" onClick={() => onDecide("rejected")} disabled={deciding} title="Reject (R)">
            <Icon name="close" size={18} /> Reject
          </button>
          <button type="button" className="btn kam-btn-success" onClick={() => onDecide("approved")} disabled={deciding} title="Approve and forward (A)">
            <Icon name="check" size={18} /> Approve &amp; forward
          </button>
        </div>
      </header>

      <div className="kam-detail__scroll">
        <CreatorHero
          creator={creator}
          actions={
            <Link to={`/creators/${creator.id}`} className="btn kam-btn-ghost btn-sm">
              View full profile <Icon name="arrow_forward" size={16} />
            </Link>
          }
        />

        <div className="kam-detail__grid">
          <div className="kam-detail__main">
            <section className="kam-quote">
              <div className="kam-quote__label">
                Pitch for <strong>{campaign?.title || "this campaign"}</strong>
              </div>
              {pitch ? (
                <blockquote className="kam-quote__text">{pitch}</blockquote>
              ) : (
                <div className="kam-soft-empty">No pitch written.</div>
              )}
            </section>

            <FitScorecard checks={checks} />

            <section className="kam-block">
              <h3 className="kam-block__title">
                Portfolio{creator.videoCount ? <span className="kam-block__count">{creator.videoCount}</span> : null}
              </h3>
              <VideoGrid videos={shownVideos} emptyText={creator.videoCount ? "Loading videos…" : "No portfolio videos on Connectiqo yet."} />
            </section>
          </div>

          <aside className="kam-detail__side">
            <CampaignCard campaign={campaign} companyName={application.companyName} companyLogoUrl={application.companyLogoUrl} />
            {creator.skills?.length ? (
              <section className="kam-block">
                <h3 className="kam-block__title">Skills</h3>
                <div className="kam-tags">
                  {creator.skills.map((s) => (
                    <span key={s} className="kam-tag">
                      {s}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </article>
  );
}
