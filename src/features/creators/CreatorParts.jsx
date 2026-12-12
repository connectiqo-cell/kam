import { formatDate } from "../../lib/format.js";

const capitalize = (s) => s.replace(/(^|[\s,])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());

export function Icon({ name, size = 18, className = "" }) {
  return (
    <span className={`material-icons ${className}`} style={{ fontSize: size }} aria-hidden="true">
      {name}
    </span>
  );
}

export function Avatar({ src, name, size = 44 }) {
  const initials = (name || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return src ? (
    <img src={src} alt="" width={size} height={size} className="kam-avatar" loading="lazy" />
  ) : (
    <div className="kam-avatar kam-avatar--initials" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials || "?"}
    </div>
  );
}

const SOCIALS = [
  { key: "instagram", label: "Instagram", icon: "photo_camera" },
  { key: "youtube", label: "YouTube", icon: "smart_display" },
  { key: "x", label: "X", icon: "alternate_email" },
  { key: "linkedin", label: "LinkedIn", icon: "work" },
  { key: "website", label: "Website", icon: "language" },
];

function safeUrl(url) {
  if (!url) return null;
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

export function SocialLinks({ socials, emptyText = "No social accounts linked" }) {
  const links = SOCIALS.map((s) => ({ ...s, href: safeUrl(socials?.[s.key]) })).filter((s) => s.href);
  if (!links.length) return <span className="kam-muted small">{emptyText}</span>;
  return (
    <div className="kam-socials">
      {links.map((s) => (
        <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" className="kam-chip kam-chip--link">
          <Icon name={s.icon} size={15} />
          {s.label}
          <Icon name="open_in_new" size={12} className="kam-muted" />
        </a>
      ))}
    </div>
  );
}

export { safeUrl };

export function RatingText({ rating, sessions }) {
  if (!sessions && !Number(rating)) return <span className="kam-muted">No sessions yet</span>;
  return (
    <span>
      <Icon name="star" size={15} className="kam-star" /> {Number(rating || 0).toFixed(1)}
      <span className="kam-muted"> · {sessions} session{sessions === 1 ? "" : "s"}</span>
    </span>
  );
}

/** Name, handle and key facts: shared by the review panel and the profile page. */
export function CreatorHeader({ creator, size = 64, children }) {
  const facts = [
    creator.location && { icon: "place", text: capitalize(creator.location) },
    creator.category && { icon: "sell", text: creator.category },
    creator.experienceYears != null && { icon: "workspace_premium", text: `${Number(creator.experienceYears)} ${Number(creator.experienceYears) === 1 ? "yr" : "yrs"} experience` },
    creator.memberSince && { icon: "calendar_today", text: `Joined ${formatDate(creator.memberSince)}` },
  ].filter(Boolean);

  return (
    <div className="kam-creator-header">
      <Avatar src={creator.avatarUrl} name={creator.name} size={size} />
      <div className="kam-creator-header__body">
        <div className="kam-creator-header__name">{creator.name}</div>
        <div className="kam-creator-header__sub">
          {creator.username ? `@${creator.username}` : null}
          {creator.username && creator.headline ? " · " : null}
          {creator.headline}
        </div>
        <div className="kam-facts">
          <span className="kam-fact">
            <RatingText rating={creator.rating} sessions={creator.totalSessions} />
          </span>
          {facts.map((f) => (
            <span key={f.icon} className="kam-fact">
              <Icon name={f.icon} size={15} className="kam-muted" />
              {f.text}
            </span>
          ))}
        </div>
      </div>
      {children ? <div className="kam-creator-header__actions">{children}</div> : null}
    </div>
  );
}

export function VideoGrid({ videos, emptyText = "No portfolio videos uploaded." }) {
  if (!videos?.length) return <div className="kam-muted small">{emptyText}</div>;
  return (
    <div className="kam-video-grid">
      {videos.map((v) => (
        <figure key={v.id} className="kam-video">
          {v.video_url ? (
            <video src={v.video_url} poster={v.thumbnail_url || undefined} controls preload="none" playsInline />
          ) : v.thumbnail_url ? (
            <img src={v.thumbnail_url} alt="" loading="lazy" />
          ) : (
            <div className="kam-video__empty">
              <Icon name="movie" size={28} />
            </div>
          )}
          {v.title ? <figcaption title={v.title}>{v.title}</figcaption> : null}
        </figure>
      ))}
    </div>
  );
}

export function Section({ title, aside, children }) {
  return (
    <section className="kam-section">
      <div className="kam-section__head">
        <h3 className="kam-section__title">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
