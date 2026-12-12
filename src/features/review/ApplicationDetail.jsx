import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { listCreatorVideos } from "../../services/kamApi.js";
import { formatDate, formatDateTime, formatMoney, formatNumber, timeAgo } from "../../lib/format.js";
import { CreatorHeader, Icon, Section, SocialLinks, VideoGrid, safeUrl } from "../creators/CreatorParts.jsx";
import { buildFitChecks, summarizeChecks } from "./fitCheck.js";

const CHECK_ICON = { pass: "check_circle", fail: "cancel", manual: "help", info: "info" };

export function FitPills({ summary }) {
  return (
    <span className="kam-fit-summary">
      {summary.pass ? <span className="kam-pill kam-pill--pass" title="Requirements met">✓ {summary.pass}</span> : null}
      {summary.fail ? <span className="kam-pill kam-pill--fail" title="Gaps">✕ {summary.fail}</span> : null}
      {summary.manual ? <span className="kam-pill kam-pill--manual" title="To verify by hand">? {summary.manual}</span> : null}
    </span>
  );
}

export function FitChecklist({ checks }) {
  if (!checks.length) return <div className="kam-muted small">The campaign lists no requirements to compare against.</div>;
  return (
    <ul className="kam-checks">
      {checks.map((c, i) => (
        <li key={i} className={`kam-check kam-check--${c.status}`}>
          <Icon name={CHECK_ICON[c.status]} size={18} className="kam-check__icon" />
          <div className="kam-check__body">
            <div>{c.label}</div>
            {c.detail ? <div className="kam-check__detail">{c.detail}</div> : null}
          </div>
          {c.link && safeUrl(c.link) ? (
            <a href={safeUrl(c.link)} target="_blank" rel="noopener noreferrer" className="kam-check__link">
              {c.linkLabel || "Open"} <Icon name="open_in_new" size={13} />
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function CampaignBrief({ campaign }) {
  const [expanded, setExpanded] = useState(false);
  if (!campaign) return <div className="kam-muted small">Campaign details unavailable.</div>;

  const facts = [
    ["Budget / winner", formatMoney(campaign.budget_per_winner)],
    ["Winners", campaign.winner_count],
    ["Platforms", (campaign.platforms || []).join(", ")],
    ["Min. followers", formatNumber(campaign.min_followers)],
    ["Content", campaign.content_type],
    ["Video length", campaign.video_duration_seconds ? `${campaign.video_duration_seconds}s` : null],
    ["Category", campaign.category],
    ["Location", campaign.location],
    ["Applications close", campaign.application_deadline ? formatDate(campaign.application_deadline) : null],
  ].filter(([, v]) => v != null && v !== "");

  const longText = [
    ["About", campaign.description],
    ["Objectives", campaign.objectives],
    ["Audience", campaign.target_audience],
    ["Eligibility", campaign.eligibility_criteria],
    ["Usage rights", campaign.content_usage_rights],
  ].filter(([, v]) => v);

  return (
    <div>
      <dl className="kam-facts-list">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {longText.length ? (
        <>
          <div className={`kam-brief-text ${expanded ? "" : "kam-brief-text--clamped"}`}>
            {longText.map(([k, v]) => (
              <p key={k}>
                <strong>{k}: </strong>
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
  const summary = summarizeChecks(checks);
  const shownVideos = videos.creatorId === creator.id ? videos.items : [];

  return (
    <article className="kam-detail" aria-label={`Application from ${creator.name}`}>
      {/* Decision bar stays at the top so it's visible on any screen height. */}
      <header className="kam-detail__bar">
        <div className="kam-detail__nav">
          <button type="button" className="kam-icon-btn" onClick={onPrev} disabled={position <= 1} title="Previous (K)" aria-label="Previous application">
            <Icon name="chevron_left" />
          </button>
          <span className="kam-detail__position">
            {position} / {total}
          </span>
          <button type="button" className="kam-icon-btn" onClick={onNext} disabled={position >= total} title="Next (J)" aria-label="Next application">
            <Icon name="chevron_right" />
          </button>
        </div>
        <span className="kam-detail__applied" title={formatDateTime(application.applied_at)}>
          Applied {timeAgo(application.applied_at)}
        </span>
        <div className="kam-detail__decide">
          <button type="button" className="btn kam-btn-danger-outline" onClick={() => onDecide("rejected")} disabled={deciding} title="Reject (R)">
            <Icon name="close" size={18} /> Reject <kbd>R</kbd>
          </button>
          <button type="button" className="btn kam-btn-success" onClick={() => onDecide("approved")} disabled={deciding} title="Approve and forward (A)">
            <Icon name="check" size={18} /> Approve &amp; forward <kbd>A</kbd>
          </button>
        </div>
      </header>

      <div className="kam-detail__scroll">
        <div className="kam-detail__hero">
          <CreatorHeader creator={creator} size={56}>
            <Link to={`/creators/${creator.id}`} className="btn kam-btn-ghost btn-sm">
              <Icon name="person" size={16} /> View full profile
            </Link>
          </CreatorHeader>
        </div>

        <div className="kam-detail__grid">
          <div className="kam-detail__main">
            <div className="kam-campaign-line">
              <Icon name="campaign" size={17} className="kam-muted" />
              <span>
                Applied to <strong>{campaign?.title || "Unknown campaign"}</strong> · {application.companyName}
              </span>
            </div>

            <Section title="Pitch">
              <p className="kam-pitch">{application.pitch || <span className="kam-muted">No pitch written.</span>}</p>
            </Section>

            <Section title="Campaign fit" aside={<FitPills summary={summary} />}>
              <FitChecklist checks={checks} />
            </Section>

            <Section title={`Portfolio${creator.videoCount ? ` · ${creator.videoCount}` : ""}`}>
              <VideoGrid videos={shownVideos} emptyText={creator.videoCount ? "Loading videos…" : "No portfolio videos uploaded on Connectiqo."} />
            </Section>
          </div>

          <aside className="kam-detail__side">
            <Section title="Social accounts">
              <SocialLinks socials={creator.socials} />
            </Section>

            <Section title="About">
              {creator.bio ? <p className="kam-bio small">{creator.bio}</p> : <div className="kam-muted small">No bio written.</div>}
              {creator.skills?.length ? (
                <div className="kam-socials mt-2">
                  {creator.skills.map((s) => (
                    <span key={s} className="kam-chip">
                      {s}
                    </span>
                  ))}
                </div>
              ) : null}
            </Section>

            <Section title="Campaign brief">
              <CampaignBrief campaign={campaign} />
            </Section>
          </aside>
        </div>
      </div>
    </article>
  );
}
