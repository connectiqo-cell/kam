import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { getCreatorProfile } from "../../services/kamApi.js";
import { BRAND_STATUS, formatDate } from "../../lib/format.js";
import { CreatorHeader, Icon, Section, SocialLinks, VideoGrid } from "./CreatorParts.jsx";

export function DecisionBadge({ application }) {
  if (application.kam_review_status === "pending") return <span className="kam-badge kam-badge--warning">Awaiting your review</span>;
  if (application.kam_review_status === "rejected") return <span className="kam-badge kam-badge--danger">Rejected by KAM</span>;
  const brand = BRAND_STATUS[application.status] || BRAND_STATUS.pending;
  return <span className={`kam-badge kam-badge--${brand.tone}`}>{brand.label}</span>;
}

/**
 * Everything a KAM can see about one creator. Applications are limited (by
 * RLS) to campaigns of companies assigned to this KAM.
 */
export function CreatorProfilePage() {
  const { creatorId } = useParams();
  const { config } = useEnvironment();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, error: "", data: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      setState({ loading: false, error: "", data: await getCreatorProfile(config, creatorId) });
    } catch (err) {
      setState({ loading: false, error: err.message || "Failed to load creator", data: null });
    }
  }, [config, creatorId]);

  useEffect(() => {
    load();
  }, [load]);

  const back = (
    <button type="button" className="kam-link-btn mb-3" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}>
      <Icon name="arrow_back" size={16} /> Back
    </button>
  );

  if (state.loading) {
    return (
      <div className="kam-page">
        {back}
        <div className="kam-card kam-empty">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading creator…
        </div>
      </div>
    );
  }
  if (state.error || !state.data) {
    return (
      <div className="kam-page">
        {back}
        <div className="kam-card kam-empty">
          <Icon name="person_off" size={36} className="kam-muted" />
          <div>{state.error || "Creator not found."}</div>
        </div>
      </div>
    );
  }

  const { creator, videos, reviews, applications } = state.data;
  const pendingHere = applications.filter((a) => a.kam_review_status === "pending");

  return (
    <div className="kam-page">
      {back}

      <div className="kam-card kam-profile">
        {creator.coverImageUrl ? <div className="kam-profile__cover" style={{ backgroundImage: `url("${encodeURI(creator.coverImageUrl)}")` }} /> : null}
        <div className="kam-profile__body">
          <CreatorHeader creator={creator} size={84}>
            {pendingHere.length ? (
              <Link to={`/?app=${pendingHere[0].id}`} className="btn kam-btn-primary btn-sm">
                <Icon name="fact_check" size={16} /> Review pending ({pendingHere.length})
              </Link>
            ) : null}
          </CreatorHeader>

          <div className="kam-profile__grid">
            <div>
              <Section title="About">
                {creator.bio ? <p className="kam-bio">{creator.bio}</p> : <div className="kam-muted small">No bio written.</div>}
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

              <Section title={`Portfolio (${videos.length})`}>
                <VideoGrid videos={videos} />
              </Section>

              <Section title={`Session reviews (${reviews.length})`}>
                {reviews.length ? (
                  <ul className="kam-reviews">
                    {reviews.map((r) => (
                      <li key={r.id}>
                        <div>
                          <span className="kam-star">{"★".repeat(r.rating)}</span>
                          <span className="kam-muted">{"★".repeat(Math.max(0, 5 - r.rating))}</span>
                          <span className="kam-muted small ms-2">{formatDate(r.created_at)}</span>
                        </div>
                        {r.comment ? <div className="small">{r.comment}</div> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="kam-muted small">No reviews yet.</div>
                )}
              </Section>
            </div>

            <div>
              <Section title="Social accounts">
                <SocialLinks socials={creator.socials} />
                <div className="kam-muted small mt-2">Follower counts aren't stored on Connectiqo. Open the account to check reach.</div>
              </Section>

              <Section title="Contact">
                <div className="small">{creator.email || <span className="kam-muted">No email</span>}</div>
              </Section>

              {creator.completeness != null ? (
                <Section title="Profile completeness">
                  <div className="kam-progress" aria-label={`${creator.completeness}% complete`}>
                    <div style={{ width: `${Math.min(100, creator.completeness)}%` }} />
                  </div>
                  <div className="kam-muted small mt-1">{creator.completeness}%</div>
                </Section>
              ) : null}

              <Section title={`Applications to your companies (${applications.length})`}>
                {applications.length ? (
                  <ul className="kam-history">
                    {applications.map((a) => (
                      <li key={a.id}>
                        <div className="kam-history__title">{a.campaign?.title || "Unknown campaign"}</div>
                        <div className="kam-muted small">
                          {a.companyName} · applied {formatDate(a.applied_at)}
                        </div>
                        <DecisionBadge application={a} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="kam-muted small">None.</div>
                )}
              </Section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
