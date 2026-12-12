import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { listCreatorVideos } from "../../services/kamApi.js";
import { formatDate, formatDateTime, formatMoney, formatNumber, timeAgo } from "../../lib/format.js";
import { CreatorHeader, Icon, Section, SocialLinks, VideoGrid, safeUrl } from "../creators/CreatorParts.jsx";
import { buildFitChecks, summarizeChecks } from "./fitCheck.js";

const CHECK_ICON = { pass: "check_circle", fail: "cancel", manual: "help", info: "info" };

export function FitChecklist({ checks }) {
  if (!checks.length) return <div className="kam-muted small">The campaign lists no requirements to compare against.</div>;
  return (
    <ul className="kam-checks">
      {checks.map((c, i) => (
        <li key={i} className={`kam-check kam-check--${c.status}`}>
          <Icon name={CHECK_ICON[c.status]} size={18} className="kam-check__icon" />
          <div className="kam-check__body">
            <div>{c.label}</div>
            {c.detail ? <div className="kam-muted small">{c.detail}</div> : null}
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

export function CampaignBrief({ campaign, companyName }) {
  const [expanded, setExpanded] = useState(false);
  if (!campaign) return <div className="kam-muted small">Campaign details unavailable.</div>;

  const facts = [
    ["Budget per winner", formatMoney(campaign.budget_per_winner)],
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
    ["Target audience", campaign.target_audience],
    ["Eligibility", campaign.eligibility_criteria],
    ["Usage rights", campaign.content_usage_rights],
  ].filter(([, v]) => v);

  return (
    <div>
      <div className="kam-muted small mb-2">
        {companyName} · {campaign.status}
      </div>
      <dl className="kam-facts-grid">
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
            {expanded ? "Show less" : "Show full brief"}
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
      <header className="kam-detail__top">
        <div className="kam-detail__nav">
          <button type="button" className="kam-icon-btn" onClick={onPrev} disabled={position <= 1} title="Previous (K)">
            <Icon name="chevron_left" />
          </button>
          <span className="kam-muted small">
            {position} of {total}
          </span>
          <button type="button" className="kam-icon-btn" onClick={onNext} disabled={position >= total} title="Next (J)">
            <Icon name="chevron_right" />
          </button>
        </div>
        <div className="kam-muted small">
          Applied {timeAgo(application.applied_at)} · {formatDateTime(application.applied_at)}
        </div>
      </header>

      <div className="kam-detail__scroll">
        <CreatorHeader creator={creator}>
          <Link to={`/creators/${creator.id}`} className="btn kam-btn-ghost btn-sm">
            <Icon name="person" size={16} /> Full profile
          </Link>
        </CreatorHeader>

        <div className="kam-applied-to">
          <Icon name="campaign" size={18} className="kam-muted" />
          <div>
            <div className="kam-applied-to__title">{campaign?.title || "Unknown campaign"}</div>
            <div className="kam-muted small">
              {application.companyName}
              {campaign?.budget_per_winner != null ? ` · ${formatMoney(campaign.budget_per_winner)} per winner` : ""}
            </div>
          </div>
        </div>

        <Section title="Pitch">
          <p className="kam-pitch">{application.pitch || <span className="kam-muted">No pitch written.</span>}</p>
        </Section>

        <Section
          title="Campaign fit"
          aside={
            <span className="kam-muted small">
              <span className="kam-text-success">{summary.pass} match</span> ·{" "}
              <span className="kam-text-danger">{summary.fail} gap</span> ·{" "}
              <span className="kam-text-warning">{summary.manual} to verify</span>
            </span>
          }
        >
          <FitChecklist checks={checks} />
        </Section>

        <Section title="Social accounts">
          <SocialLinks socials={creator.socials} />
        </Section>

        {creator.bio ? (
          <Section title="About the creator">
            <p className="kam-bio">{creator.bio}</p>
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
        ) : null}

        <Section title={`Portfolio${creator.videoCount ? ` (${creator.videoCount})` : ""}`}>
          <VideoGrid videos={shownVideos} emptyText={creator.videoCount ? "Loading videos…" : "No portfolio videos uploaded."} />
        </Section>

        <Section title="Campaign brief">
          <CampaignBrief campaign={campaign} companyName={application.companyName} />
        </Section>
      </div>

      <footer className="kam-detail__actions">
        <div className="kam-muted small kam-detail__hint">
          <kbd>A</kbd> approve · <kbd>R</kbd> reject · <kbd>J</kbd>/<kbd>K</kbd> next/previous
        </div>
        <button type="button" className="btn kam-btn-danger-outline" onClick={() => onDecide("rejected")} disabled={deciding}>
          <Icon name="close" size={18} /> Reject
        </button>
        <button type="button" className="btn kam-btn-success" onClick={() => onDecide("approved")} disabled={deciding}>
          <Icon name="send" size={18} /> Approve &amp; forward to {application.companyName}
        </button>
      </footer>
    </article>
  );
}
