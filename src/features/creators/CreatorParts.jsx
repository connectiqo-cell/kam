import { useId } from "react";
import { BRAND_STATUS, formatDate } from "../../lib/format.js";

const capitalize = (s) => s.replace(/(^|[\s,])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());

export function Icon({ name, size = 18, className = "" }) {
  return (
    <span className={`material-icons ${className}`} style={{ fontSize: size }} aria-hidden="true">
      {name}
    </span>
  );
}

export function Avatar({ src, name, size = 44, ring = false }) {
  const initials = (name || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const cls = `kam-avatar${ring ? " kam-avatar--ring" : ""}`;
  return src ? (
    <img src={src} alt="" width={size} height={size} className={cls} loading="lazy" />
  ) : (
    <div className={`${cls} kam-avatar--initials`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials || "?"}
    </div>
  );
}

export function safeUrl(url) {
  if (!url) return null;
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Small recognisable platform marks, so the KAM spots each account at a glance. */
export function BrandIcon({ platform, size = 18 }) {
  // Each icon gets its own gradient id: a shared id breaks when the first copy is hidden.
  const gradientId = `kam-ig-${useId().replace(/:/g, "")}`;
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, focusable: false };
  switch (platform) {
    case "instagram":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#feda75" />
              <stop offset="0.35" stopColor="#fa7e1e" />
              <stop offset="0.6" stopColor="#d62976" />
              <stop offset="1" stopColor="#4f5bd5" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill={`url(#${gradientId})`} />
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="1.9" />
          <circle cx="17.3" cy="6.7" r="1.2" fill="#fff" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          <rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0000" />
          <path d="M10 9v6l5.2-3z" fill="#fff" />
        </svg>
      );
    case "x":
      return (
        <svg {...common}>
          <path
            fill="#111"
            d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24H16.17l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25H8.08l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z"
          />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...common}>
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#0a66c2" />
          <path fill="#fff" d="M7 10h2.6v7.5H7zM8.3 6.2a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM11.2 10h2.5v1.1c.4-.7 1.3-1.3 2.6-1.3 2.6 0 3.1 1.7 3.1 3.9v3.8h-2.6v-3.4c0-.8 0-1.9-1.2-1.9s-1.4.9-1.4 1.8v3.5h-2.6z" />
        </svg>
      );
    default:
      return <Icon name="language" size={size} className="kam-muted" />;
  }
}

const SOCIALS = [
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "x", label: "X" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "website", label: "Website" },
];

export function socialLinks(socials) {
  return SOCIALS.map((s) => ({ ...s, href: safeUrl(socials?.[s.key]) })).filter((s) => s.href);
}

/** Large branded buttons: a creator's accounts are the main evidence of reach. */
export function SocialButtons({ socials, compact = false }) {
  const links = socialLinks(socials);
  if (!links.length) {
    return (
      <div className="kam-social-empty">
        <Icon name="link_off" size={16} /> No social accounts linked on Connectiqo
      </div>
    );
  }
  return (
    <div className={`kam-social-buttons ${compact ? "kam-social-buttons--compact" : ""}`}>
      {links.map((s) => (
        <a
          key={s.key}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          className="kam-social-icon"
          title={`Open ${s.label}`}
          aria-label={`Open ${s.label}`}
        >
          <BrandIcon platform={s.key} size={20} />
        </a>
      ))}
    </div>
  );
}

function StatTiles({ creator }) {
  const hasRating = Number(creator.rating) > 0 && creator.totalSessions > 0;
  const tiles = [
    { label: "Rating", value: hasRating ? `★ ${Number(creator.rating).toFixed(1)}` : "—" },
    { label: "Sessions", value: creator.totalSessions ?? 0 },
    {
      label: "Experience",
      value: creator.experienceYears != null ? `${Number(creator.experienceYears)} ${Number(creator.experienceYears) === 1 ? "yr" : "yrs"}` : "—",
    },
    { label: "Joined", value: creator.memberSince ? formatDate(creator.memberSince) : "—" },
  ];
  return (
    <div className="kam-stats">
      {tiles.map((t) => (
        <div key={t.label} className="kam-stat">
          <div className="kam-stat__value">{t.value}</div>
          <div className="kam-stat__label">{t.label}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * Profile-style header: banner, large photo, name, short bio, stats and
 * social accounts. Shared by the review panel and the full profile page.
 */
export function CreatorHero({ creator, actions, bioLines = 2, compact = false }) {
  const subtitle = [creator.headline, creator.location && capitalize(creator.location), creator.category].filter(Boolean);
  if (compact) return <CompactHero creator={creator} subtitle={subtitle} />;
  return (
    <section className="kam-hero">
      <div
        className="kam-hero__banner"
        style={creator.coverImageUrl ? { backgroundImage: `url("${encodeURI(creator.coverImageUrl)}")` } : undefined}
      />
      <div className="kam-hero__body">
        <div className="kam-hero__top">
          <Avatar src={creator.avatarUrl} name={creator.name} size={84} ring />
          <div className="kam-hero__ident">
            <h2 className="kam-hero__name">{creator.name}</h2>
            <div className="kam-hero__sub">
              {creator.username ? <span className="kam-hero__handle">@{creator.username}</span> : null}
              {subtitle.map((s, i) => (
                <span key={s}>
                  {creator.username || i > 0 ? <span className="kam-dot">·</span> : null}
                  {s}
                </span>
              ))}
            </div>
          </div>
          {actions ? <div className="kam-hero__actions">{actions}</div> : null}
        </div>
        {creator.bio ? (
          <p className="kam-hero__bio" style={{ WebkitLineClamp: bioLines }}>
            {creator.bio}
          </p>
        ) : null}
        <div className="kam-hero__meta">
          <StatTiles creator={creator} />
          <SocialButtons socials={creator.socials} />
        </div>
      </div>
    </section>
  );
}

/** Facts worth showing; empty ones ("— Rating", "0 Sessions") are left out. */
function heroFacts(creator) {
  const years = creator.experienceYears != null ? Number(creator.experienceYears) : null;
  return [
    Number(creator.rating) > 0 && creator.totalSessions > 0 && { icon: "star", text: `${Number(creator.rating).toFixed(1)} rating` },
    creator.totalSessions > 0 && { icon: "videocam", text: `${creator.totalSessions} sessions` },
    years != null && years > 0 && { icon: "work_history", text: `${years} ${years === 1 ? "yr" : "yrs"} experience` },
    creator.memberSince && { icon: "event", text: `Joined ${formatDate(creator.memberSince)}` },
  ].filter(Boolean);
}

/** Review-panel header: photo beside the name, one line of facts, no banner. */
function CompactHero({ creator, subtitle }) {
  const facts = heroFacts(creator);
  return (
    <section className="kam-hero-c">
      <Avatar src={creator.avatarUrl} name={creator.name} size={64} ring />
      <div className="kam-hero-c__main">
        <h2 className="kam-hero-c__name">{creator.name}</h2>
        <div className="kam-hero__sub">
          {creator.username ? <span className="kam-hero__handle">@{creator.username}</span> : null}
          {subtitle.map((s, i) => (
            <span key={s}>
              {creator.username || i > 0 ? <span className="kam-dot">·</span> : null}
              {s}
            </span>
          ))}
        </div>
        {creator.bio ? <p className="kam-hero-c__bio">{creator.bio}</p> : null}
        {facts.length ? (
          <div className="kam-hero-c__facts">
            {facts.map((f) => (
              <span key={f.text}>
                <Icon name={f.icon} size={15} />
                {f.text}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <SocialButtons socials={creator.socials} compact />
    </section>
  );
}

export function VideoGrid({ videos, emptyText = "No portfolio videos uploaded." }) {
  if (!videos?.length) {
    return (
      <div className="kam-soft-empty">
        <Icon name="movie" size={18} /> {emptyText}
      </div>
    );
  }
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

/** Where an application stands: KAM decision first, then the brand's. */
export function DecisionBadge({ application }) {
  if (application.kam_review_status === "pending") return <span className="kam-badge kam-badge--warning">Awaiting KAM review</span>;
  if (application.kam_review_status === "rejected") return <span className="kam-badge kam-badge--danger">Rejected by KAM</span>;
  const brand = BRAND_STATUS[application.status] || BRAND_STATUS.pending;
  return <span className={`kam-badge kam-badge--${brand.tone}`}>{brand.label}</span>;
}
