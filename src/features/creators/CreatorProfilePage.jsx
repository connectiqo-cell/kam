import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { getCreatorProfile } from "../../services/kamApi.js";
import { BRAND_STATUS, formatDate } from "../../lib/format.js";
import { CreatorHero, Icon, VideoGrid } from "./CreatorParts.jsx";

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

  if (state.loading || state.error || !state.data) {
    return (
      <div className="kam-page kam-page--narrow">
        {back}
        <div className="kam-card kam-empty">
          {state.loading ? (
            <>
              <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading creator…
            </>
          ) : (
            <>
              <Icon name="person_off" size={36} className="kam-muted" />
              <div>{state.error || "Creator not found."}</div>
            </>
          )}
        </div>
      </div>
    );
  }

  const { creator, videos, reviews, applications } = state.data;
  const pendingHere = applications.filter((a) => a.kam_review_status === "pending");

  return (
    <div className="kam-page kam-page--narrow">
      {back}

      <div className="kam-card kam-profile">
        <CreatorHero
          creator={creator}
          bioLines={12}
          actions={
            pendingHere.length ? (
              <Link to={`/?app=${pendingHere[0].id}`} className="btn kam-btn-primary btn-sm">
                <Icon name="fact_check" size={16} /> Review application{pendingHere.length > 1 ? `s (${pendingHere.length})` : ""}
              </Link>
            ) : null
          }
        />

        <div className="kam-profile__grid">
          <div>
            <section className="kam-block">
              <h3 className="kam-block__title">
                Portfolio{videos.length ? <span className="kam-block__count">{videos.length}</span> : null}
              </h3>
              <VideoGrid videos={videos} emptyText="No portfolio videos on Connectiqo yet." />
            </section>

            <section className="kam-block">
              <h3 className="kam-block__title">
                Session reviews{reviews.length ? <span className="kam-block__count">{reviews.length}</span> : null}
              </h3>
              {reviews.length ? (
                <ul className="kam-reviews">
                  {reviews.map((r) => (
                    <li key={r.id}>
                      <div>
                        <span className="kam-star">{"★".repeat(r.rating)}</span>
                        <span className="kam-stars-off">{"★".repeat(Math.max(0, 5 - r.rating))}</span>
                        <span className="kam-muted small ms-2">{formatDate(r.created_at)}</span>
                      </div>
                      {r.comment ? <div className="kam-review__text">{r.comment}</div> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="kam-soft-empty">
                  <Icon name="reviews" size={18} /> No session reviews yet.
                </div>
              )}
            </section>
          </div>

          <div>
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

            <section className="kam-block">
              <h3 className="kam-block__title">
                Applications to your companies{applications.length ? <span className="kam-block__count">{applications.length}</span> : null}
              </h3>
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
                <div className="kam-soft-empty">None yet.</div>
              )}
            </section>

            <section className="kam-block">
              <h3 className="kam-block__title">Contact</h3>
              <div className="kam-contact">
                <Icon name="mail" size={16} className="kam-muted" />
                {creator.email || <span className="kam-muted">No email</span>}
              </div>
              {creator.completeness != null ? (
                <div className="kam-completeness">
                  <div className="kam-completeness__row">
                    <span>Profile completeness</span>
                    <strong>{creator.completeness}%</strong>
                  </div>
                  <div className="kam-progress">
                    <div style={{ width: `${Math.min(100, creator.completeness)}%` }} />
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
