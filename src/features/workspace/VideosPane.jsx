import { useMemo, useState } from "react";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { reviewVideo } from "../../services/kamApi.js";
import { formatDateTime, timeAgo } from "../../lib/format.js";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { Avatar, Icon, SocialButtons, safeUrl } from "../creators/CreatorParts.jsx";
import { useKamData } from "./KamDataProvider.jsx";

/** Copy for each KAM decision on a video. */
const DECISIONS = {
  approved: {
    title: "Approve and send to the brand?",
    confirm: "Approve & forward",
    tone: "primary",
    toast: (v) => `${v.application.creator.name}'s video sent to ${v.application.companyName}`,
  },
  changes_requested: {
    title: "Send back for changes?",
    confirm: "Send back",
    tone: "primary",
    toast: (v) => `${v.application.creator.name}'s video sent back for changes`,
    placeholder: "e.g. Keep it to 30 seconds and show the product in the first 3 seconds.",
  },
  rejected: {
    title: "Reject this video?",
    confirm: "Reject",
    tone: "danger",
    toast: (v) => `${v.application.creator.name}'s video rejected`,
    placeholder: "e.g. The video doesn't feature the product at all.",
  },
};

/**
 * Watermarked videos waiting in one campaign. The KAM approves (to the brand),
 * sends back for changes, or rejects for good.
 */
export function VideosPane({ videos, params, setParam }) {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const { removeVideo } = useKamData();
  const [pending, setPending] = useState(null); // { video, decision }
  const [reason, setReason] = useState("");
  const [deciding, setDeciding] = useState(false);
  const query = params.get("q") || "";
  const selectedId = params.get("video");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter((v) => [v.application.creator.name, v.application.creator.username].filter(Boolean).some((s) => s.toLowerCase().includes(q)));
  }, [videos, query]);

  const index = Math.max(0, filtered.findIndex((v) => v.id === selectedId));
  const selected = filtered[index] || null;
  const select = (id) => setParam({ video: id });

  const confirm = async () => {
    const { video, decision } = pending;
    setDeciding(true);
    try {
      await reviewVideo(config, video.id, decision, reason.trim());
      const nextUp = filtered[index + 1] || filtered[index - 1] || null;
      removeVideo(video.id);
      select(nextUp?.id || "");
      addToast(DECISIONS[decision].toast(video));
      setPending(null);
      setReason("");
    } catch (err) {
      addToast(err.message || "Failed to save decision", "error");
    } finally {
      setDeciding(false);
    }
  };

  if (!videos.length) {
    return (
      <div className="kam-card kam-empty kam-pane-empty">
        <Icon name="smart_display" size={40} className="kam-muted" />
        <div className="kam-empty__title">No videos waiting</div>
        <div className="kam-muted small">When a creator uploads, the watermarked video appears here.</div>
      </div>
    );
  }

  return (
    <div className={`kam-split ${selectedId ? "kam-split--detail" : ""}`}>
      <aside className="kam-side kam-card">
        <div className="kam-side__controls kam-side__controls--top">
          <div className="kam-search kam-search--soft">
            <Icon name="search" size={18} className="kam-muted" />
            <input type="search" placeholder="Search creator…" value={query} onChange={(e) => setParam({ q: e.target.value })} aria-label="Search videos" />
          </div>
        </div>
        <div className="kam-side__list" role="listbox" aria-label="Videos">
          {filtered.length === 0 ? (
            <div className="kam-side__empty">No videos match.</div>
          ) : (
            filtered.map((v) => (
              <button
                key={v.id}
                type="button"
                role="option"
                aria-selected={selected?.id === v.id}
                className={`kam-applicant ${selected?.id === v.id ? "kam-applicant--active" : ""}`}
                onClick={() => select(v.id)}
              >
                <VideoThumb video={v} />
                <span className="kam-applicant__body">
                  <span className="kam-applicant__row">
                    <span className="kam-applicant__name">{v.application.creator.name}</span>
                    <span className="kam-applicant__time">{timeAgo(v.submitted_at)}</span>
                  </span>
                  <span className="kam-applicant__sub">{v.application.creator.headline || "Uploaded video"}</span>
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      {selected ? (
        <VideoDetail
          key={selected.id}
          video={selected}
          position={index + 1}
          total={filtered.length}
          onPrev={() => filtered[index - 1] && select(filtered[index - 1].id)}
          onNext={() => filtered[index + 1] && select(filtered[index + 1].id)}
          onDecide={(decision) => setPending({ video: selected, decision })}
          deciding={deciding}
          onBack={() => select("")}
        />
      ) : (
        <div className="kam-card kam-empty">
          <Icon name="smart_display" size={36} className="kam-muted" />
          <div>No video selected.</div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pending)}
        busy={deciding}
        tone={pending ? DECISIONS[pending.decision].tone : "primary"}
        title={pending ? DECISIONS[pending.decision].title : ""}
        confirmLabel={pending ? DECISIONS[pending.decision].confirm : ""}
        confirmDisabled={Boolean(pending) && pending.decision !== "approved" && !reason.trim()}
        autoFocusConfirm={pending?.decision === "approved"}
        onConfirm={confirm}
        onCancel={() => {
          if (deciding) return;
          setPending(null);
          setReason("");
        }}
      >
        {pending ? (
          pending.decision !== "approved" ? (
            <>
              {pending.decision === "changes_requested" ? (
                <p>
                  <strong>{pending.video.application.companyName}</strong> won't see it. <strong>{pending.video.application.creator.name}</strong> gets your
                  reason and can upload a new video, which comes back to you.
                </p>
              ) : (
                <p>
                  <strong>{pending.video.application.companyName}</strong> won't see it, and <strong>{pending.video.application.creator.name}</strong>{" "}
                  <strong>can't upload again</strong> for this campaign. To let them fix it, use <em>Review</em> instead.
                </p>
              )}
              <label className="form-label small fw-semibold" htmlFor="kam-reject-reason">
                Reason for the creator
              </label>
              <textarea
                id="kam-reject-reason"
                className="form-control"
                rows={3}
                autoFocus
                maxLength={1000}
                placeholder={DECISIONS[pending.decision].placeholder}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </>
          ) : (
            <p>
              <strong>{pending.video.application.creator.name}</strong>'s video for “{pending.video.application.campaign?.title}” will be sent to{" "}
              <strong>{pending.video.application.companyName}</strong>, who is emailed to review it.
            </p>
          )
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function VideoThumb({ video }) {
  const thumb = safeUrl(video.thumbnail_url);
  return (
    <span className="kam-video-thumb" style={thumb ? { backgroundImage: `url("${encodeURI(thumb)}")` } : undefined} aria-hidden="true">
      {thumb ? null : <Avatar src={video.application.creator.avatarUrl} name={video.application.creator.name} size={42} />}
      <span className="kam-video-thumb__play">
        <Icon name="play_arrow" size={14} />
      </span>
    </span>
  );
}

export function VideoDecisionBadge({ video }) {
  if (video.kam_review_status === "rejected") return <span className="kam-badge kam-badge--danger">Rejected by KAM</span>;
  if (video.kam_review_status === "changes_requested") return <span className="kam-badge kam-badge--warning">Sent back for changes</span>;
  const brand = { approved: ["success", "Approved by brand"], rejected: ["danger", "Rejected by brand"], revision_requested: ["warning", "Brand asked for changes"] }[
    video.status
  ] || ["info", "With the brand"];
  return <span className={`kam-badge kam-badge--${brand[0]}`}>{brand[1]}</span>;
}

/** What the brief asks of the video next to what the upload actually is. */
function BriefCheck({ campaign, duration }) {
  const target = campaign?.video_duration_seconds;
  const rows = [
    target && {
      label: `Length: brief asks ${target}s`,
      value: duration == null ? "Checking…" : `${Math.round(duration)}s`,
      status: duration == null ? "info" : Math.abs(duration - target) <= Math.max(5, target * 0.15) ? "pass" : "manual",
    },
    campaign?.content_type && { label: "Content type", value: campaign.content_type, status: "info" },
    campaign?.platforms?.length && { label: "For", value: campaign.platforms.join(", "), status: "info" },
  ].filter(Boolean);
  if (!rows.length) return null;
  const icon = { pass: "check", manual: "priority_high", info: "info" };
  return (
    <section className="kam-scorecard">
      <div className="kam-scorecard__title">Against the brief</div>
      <ul className="kam-scorecard__list">
        {rows.map((r) => (
          <li key={r.label} className={`kam-signal kam-signal--${r.status}`}>
            <span className="kam-signal__icon">
              <Icon name={icon[r.status]} size={14} />
            </span>
            <div className="kam-signal__body">
              <div className="kam-signal__label">{r.label}</div>
              <div className="kam-signal__detail">{r.value}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function VideoDetail({ video, reviewed, position, total, onPrev, onNext, onDecide, deciding, onBack }) {
  const { application } = video;
  const { creator, campaign } = application;
  const [duration, setDuration] = useState(null);
  const src = safeUrl(video.watermarked_video_url);
  const pitch = (application.pitch || "").trim();

  return (
    <article className="kam-detail" aria-label={`Video from ${creator.name}`}>
      <header className="kam-detail__bar">
        {onBack ? (
          <button type="button" className="kam-icon-btn kam-detail__back" onClick={onBack} aria-label="Back to the list">
            <Icon name="arrow_back" />
          </button>
        ) : null}
        {total > 1 ? (
        <div className="kam-detail__nav">
          <button type="button" className="kam-icon-btn" onClick={onPrev} disabled={position <= 1} title="Previous video" aria-label="Previous video">
            <Icon name="chevron_left" />
          </button>
          <span className="kam-detail__position">
            {position} of {total}
          </span>
          <button type="button" className="kam-icon-btn" onClick={onNext} disabled={position >= total} title="Next video" aria-label="Next video">
            <Icon name="chevron_right" />
          </button>
        </div>
        ) : null}
        <span className="kam-detail__applied" title={formatDateTime(video.submitted_at)}>
          Uploaded {timeAgo(video.submitted_at)}
        </span>
        <div className="kam-detail__decide">
          {reviewed ? (
            <VideoDecisionBadge video={video} />
          ) : (
            <>
              <button type="button" className="btn kam-btn-danger-outline" onClick={() => onDecide("rejected")} disabled={deciding}>
                <Icon name="close" size={18} /> Reject
              </button>
              <button type="button" className="btn kam-btn-ghost" onClick={() => onDecide("changes_requested")} disabled={deciding} title="Send back to the creator to fix and upload again">
                <Icon name="replay" size={18} /> Review
              </button>
              <button type="button" className="btn kam-btn-success" onClick={() => onDecide("approved")} disabled={deciding}>
                <Icon name="check" size={18} /> Approve &amp; forward
              </button>
            </>
          )}
        </div>
      </header>

      <div className="kam-detail__scroll">
        <div className="kam-detail__grid kam-video-grid">
          <div className="kam-detail__main">
            <div className="kam-player">
              {src ? (
                <video
                  key={src}
                  src={src}
                  poster={safeUrl(video.thumbnail_url) || undefined}
                  controls
                  controlsList="nodownload"
                  preload="metadata"
                  playsInline
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                />
              ) : (
                <div className="kam-soft-empty">The watermarked video isn't available.</div>
              )}
              <span className="kam-player__tag">
                <Icon name="verified_user" size={13} /> Watermarked copy
              </span>
            </div>

            {reviewed && video.kam_feedback ? (
              <section className="kam-quote">
                <div className="kam-quote__label">{video.kam_review_status === "rejected" ? "Reason for rejecting" : "Changes asked of the creator"}</div>
                <blockquote className="kam-quote__text">{video.kam_feedback}</blockquote>
              </section>
            ) : null}

            <section className="kam-quote">
              <div className="kam-quote__label">Their pitch when applying</div>
              {pitch ? <blockquote className="kam-quote__text">{pitch}</blockquote> : <div className="kam-soft-empty">No pitch written.</div>}
            </section>
          </div>

          <aside className="kam-detail__side">
            <section className="kam-video-creator">
              <Avatar src={creator.avatarUrl} name={creator.name} size={48} />
              <div>
                <div className="kam-video-creator__name">{creator.name}</div>
                <div className="kam-muted small">{[creator.username && `@${creator.username}`, creator.headline].filter(Boolean).join(" · ")}</div>
              </div>
            </section>
            <SocialButtons socials={creator.socials} />
            <BriefCheck campaign={campaign} duration={duration} />
          </aside>
        </div>
      </div>
    </article>
  );
}
