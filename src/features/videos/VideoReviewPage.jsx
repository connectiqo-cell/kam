import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { listPendingVideos, listReviewedVideos, reviewVideo, VideoReviewUnavailableError } from "../../services/kamApi.js";
import { formatDateTime, timeAgo } from "../../lib/format.js";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { Avatar, Icon, SocialButtons, safeUrl } from "../creators/CreatorParts.jsx";
import { CampaignCard } from "../review/ApplicationDetail.jsx";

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

const TABS = [
  { key: "waiting", label: "Waiting" },
  { key: "reviewed", label: "Reviewed" },
];

/**
 * Uploaded campaign videos, reviewed like applications: the KAM watches the
 * watermarked copy and either sends it to the brand or returns it to the
 * creator with a reason. Each list loads once; selecting a video makes no
 * further requests.
 */
export function VideoReviewPage() {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "reviewed" ? "reviewed" : "waiting";
  const query = params.get("q") || "";
  const selectedId = params.get("video");

  const [lists, setLists] = useState({ waiting: null, reviewed: null });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [pending, setPending] = useState(null); // { video, decision }
  const [reason, setReason] = useState("");
  const [deciding, setDeciding] = useState(false);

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

  const load = useCallback(
    async (which) => {
      setLoading(true);
      setLoadError(null);
      try {
        const rows = await (which === "reviewed" ? listReviewedVideos(config) : listPendingVideos(config));
        setLists((prev) => ({ ...prev, [which]: rows }));
      } catch (err) {
        setLoadError(err);
      } finally {
        setLoading(false);
      }
    },
    [config],
  );

  // Each tab loads the first time it's opened, then stays in memory until Refresh.
  // The waiting count is always shown, so the waiting list loads even when Reviewed is opened first.
  useEffect(() => {
    if (loadError) return;
    if (lists.waiting === null) load("waiting");
    else if (lists[tab] === null) load(tab);
  }, [tab, lists, load, loadError]);

  const videos = useMemo(() => lists[tab] || [], [lists, tab]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter((v) =>
      [v.application.creator.name, v.application.creator.username, v.application.campaign?.title, v.application.companyName]
        .filter(Boolean)
        .some((s) => s.toLowerCase().includes(q)),
    );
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
      // The decided video moves to Reviewed, which reloads next time it's opened.
      setLists((prev) => ({ waiting: (prev.waiting || []).filter((v) => v.id !== video.id), reviewed: null }));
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

  const waitingCount = lists.waiting?.length;
  const notSetUp = loadError instanceof VideoReviewUnavailableError;

  return (
    <div className="kam-queue">
      {notSetUp || (loadError && lists[tab] === null) ? (
        <div className="kam-card kam-empty">
          <Icon name={notSetUp ? "construction" : "error_outline"} size={32} className={notSetUp ? "kam-muted" : "kam-text-danger"} />
          <div>{notSetUp ? "Video review is coming soon." : loadError.message || "Failed to load videos"}</div>
          {notSetUp ? (
            <div className="kam-muted small">Uploads go straight to the brand until it's switched on.</div>
          ) : (
            <button type="button" className="btn kam-btn-primary btn-sm" onClick={() => load(tab)}>
              Try again
            </button>
          )}
        </div>
      ) : (
        <div className="kam-split">
          <aside className="kam-side kam-card">
            <div className="kam-side__head">
              <div>
                <h1 className="kam-side__title">Video Review</h1>
                <div className="kam-side__sub">{waitingCount == null ? "Loading…" : `${waitingCount} waiting`}</div>
              </div>
              <button type="button" className="kam-icon-btn" onClick={() => load(tab)} disabled={loading} title="Refresh" aria-label="Refresh">
                <Icon name="refresh" size={18} />
              </button>
            </div>

            <div className="kam-side__controls">
              <div className="kam-fit-tabs" role="tablist" aria-label="Videos">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={`kam-fit-tab ${tab === t.key ? "kam-fit-tab--active" : ""}`}
                    onClick={() => setParam({ tab: t.key === "waiting" ? "" : t.key, video: "" })}
                  >
                    {t.label}
                    {t.key === "waiting" && waitingCount != null ? <span className="kam-fit-tab__count">{waitingCount}</span> : null}
                  </button>
                ))}
              </div>
              <div className="kam-search kam-search--soft">
                <Icon name="search" size={18} className="kam-muted" />
                <input type="search" placeholder="Search creator or campaign…" value={query} onChange={(e) => setParam({ q: e.target.value })} aria-label="Search videos" />
              </div>
            </div>

            <div className="kam-side__list" role="listbox" aria-label="Videos">
              {lists[tab] === null ? (
                <div className="kam-side__empty">
                  <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading videos…
                </div>
              ) : filtered.length === 0 ? (
                <div className="kam-side__empty">
                  {query ? "No videos match." : tab === "waiting" ? "No videos waiting. New uploads appear here once watermarked." : "No reviewed videos yet."}
                </div>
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
                        <span className="kam-applicant__time">{timeAgo(tab === "waiting" ? v.submitted_at : v.kam_reviewed_at)}</span>
                      </span>
                      <span className="kam-applicant__sub">{v.application.campaign?.title || "Unknown campaign"}</span>
                      <span className="kam-applicant__row kam-applicant__row--meta">
                        {tab === "waiting" ? <span className="kam-muted small">{v.application.companyName}</span> : <VideoDecisionBadge video={v} />}
                      </span>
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
              reviewed={tab === "reviewed"}
              position={index + 1}
              total={filtered.length}
              onPrev={() => filtered[index - 1] && select(filtered[index - 1].id)}
              onNext={() => filtered[index + 1] && select(filtered[index + 1].id)}
              onDecide={(decision) => setPending({ video: selected, decision })}
              deciding={deciding}
            />
          ) : (
            <div className="kam-card kam-empty">
              <Icon name="smart_display" size={36} className="kam-muted" />
              <div>{lists[tab] === null ? "Loading…" : "No video selected."}</div>
            </div>
          )}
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

function VideoDecisionBadge({ video }) {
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

function VideoDetail({ video, reviewed, position, total, onPrev, onNext, onDecide, deciding }) {
  const { application } = video;
  const { creator, campaign } = application;
  const [duration, setDuration] = useState(null);
  const src = safeUrl(video.watermarked_video_url);
  const pitch = (application.pitch || "").trim();

  return (
    <article className="kam-detail" aria-label={`Video from ${creator.name}`}>
      <header className="kam-detail__bar">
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
            <CampaignCard campaign={campaign} companyName={application.companyName} companyLogoUrl={application.companyLogoUrl} />
          </aside>
        </div>
      </div>
    </article>
  );
}
