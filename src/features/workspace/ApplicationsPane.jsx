import { useMemo, useState } from "react";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import { useToast } from "../../app/providers/ToastProvider.jsx";
import { reviewApplication } from "../../services/kamApi.js";
import { timeAgo } from "../../lib/format.js";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { Avatar, BrandIcon, Icon } from "../creators/CreatorParts.jsx";
import { ApplicationDetail, VerdictChip } from "../review/ApplicationDetail.jsx";
import { buildFitChecks, fitVerdict, summarizeChecks } from "../review/fitCheck.js";
import { useKamData } from "./KamDataProvider.jsx";

const FIT_TABS = [
  { key: "", label: "All" },
  { key: "strong", label: "Strong" },
  { key: "mixed", label: "Mixed" },
  { key: "weak", label: "Weak" },
];
const FIT_RANK = { strong: 0, mixed: 1, weak: 2 };
const SORTS = [
  { key: "oldest", label: "Oldest" },
  { key: "newest", label: "Newest" },
  { key: "fit", label: "Best fit" },
];

const capitalize = (s) => (s ? s.replace(/(^|[\s,])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase()) : s);

/** Applications waiting in one campaign: list on the left, the creator's profile on the right. */
export function ApplicationsPane({ applications, params, setParam }) {
  const { config } = useEnvironment();
  const { addToast } = useToast();
  const { removeApplication } = useKamData();
  const [pending, setPending] = useState(null); // { application, decision }
  const [deciding, setDeciding] = useState(false);

  const query = params.get("q") || "";
  const fit = params.get("fit") || "";
  const sort = params.get("sort") || "oldest";
  const selectedId = params.get("app");

  const verdictById = useMemo(() => {
    const out = {};
    for (const a of applications) out[a.id] = fitVerdict(summarizeChecks(buildFitChecks(a.campaign, a.creator, a.pitch)));
    return out;
  }, [applications]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) =>
      [a.creator.name, a.creator.username, a.creator.headline, a.creator.location, a.pitch].filter(Boolean).some((v) => v.toLowerCase().includes(q)),
    );
  }, [applications, query]);

  const fitCounts = useMemo(() => {
    const out = { "": searched.length, strong: 0, mixed: 0, weak: 0 };
    for (const a of searched) out[verdictById[a.id].key] += 1;
    return out;
  }, [searched, verdictById]);

  const ordered = useMemo(() => {
    const list = fit ? searched.filter((a) => verdictById[a.id].key === fit) : [...searched];
    const byTime = (x, y) => new Date(x.applied_at) - new Date(y.applied_at);
    const compare =
      sort === "newest" ? (x, y) => -byTime(x, y) : sort === "fit" ? (x, y) => FIT_RANK[verdictById[x.id].key] - FIT_RANK[verdictById[y.id].key] || byTime(x, y) : byTime;
    return list.sort(compare);
  }, [searched, fit, sort, verdictById]);

  const selectedIndex = Math.max(0, ordered.findIndex((a) => a.id === selectedId));
  const selected = ordered[selectedIndex] || null;
  const select = (id) => setParam({ app: id });

  const confirmDecision = async () => {
    const { application, decision } = pending;
    setDeciding(true);
    try {
      await reviewApplication(config, application.id, decision);
      const index = ordered.findIndex((a) => a.id === application.id);
      const nextUp = ordered[index + 1] || ordered[index - 1] || null;
      removeApplication(application.id);
      select(nextUp?.id || "");
      addToast(
        decision === "approved" ? `${application.creator.name} forwarded to ${application.companyName}` : `${application.creator.name}'s application rejected`,
      );
      setPending(null);
    } catch (err) {
      addToast(err.message || "Failed to save decision", "error");
    } finally {
      setDeciding(false);
    }
  };

  if (!applications.length) {
    return (
      <div className="kam-card kam-empty kam-pane-empty">
        <Icon name="task_alt" size={40} className="kam-text-success" />
        <div className="kam-empty__title">No applications waiting</div>
        <div className="kam-muted small">New applications to this campaign will appear here.</div>
      </div>
    );
  }

  return (
    // On phones the list and the profile are separate screens: ?app= opens the profile.
    <div className={`kam-split ${selectedId ? "kam-split--detail" : ""}`}>
      <aside className="kam-side kam-card">
        <div className="kam-side__controls kam-side__controls--top">
          <div className="kam-side__row">
            <div className="kam-search kam-search--soft">
              <Icon name="search" size={18} className="kam-muted" />
              <input type="search" placeholder="Search…" value={query} onChange={(e) => setParam({ q: e.target.value })} aria-label="Search applicants" />
            </div>
            <label className="kam-sort kam-sort--compact" title="Sort">
              <Icon name="sort" size={16} className="kam-muted" />
              <select value={sort} onChange={(e) => setParam({ sort: e.target.value === "oldest" ? "" : e.target.value })} aria-label="Sort">
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="kam-fit-tabs" role="tablist" aria-label="Filter by fit">
            {FIT_TABS.filter((t) => !t.key || fitCounts[t.key] || fit === t.key).map((t) => (
              <button
                key={t.key || "all"}
                type="button"
                role="tab"
                aria-selected={fit === t.key}
                className={`kam-fit-tab ${t.key ? `kam-fit-tab--${t.key}` : ""} ${fit === t.key ? "kam-fit-tab--active" : ""}`}
                onClick={() => setParam({ fit: t.key, app: "" })}
              >
                {t.label}
                <span className="kam-fit-tab__count">{fitCounts[t.key]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="kam-side__list" role="listbox" aria-label="Applicants">
          {ordered.length === 0 ? (
            <div className="kam-side__empty">
              No applicants match.
              <button type="button" className="kam-link-btn" onClick={() => setParam({ q: "", fit: "" })}>
                Clear filters
              </button>
            </div>
          ) : (
            <>
              {ordered.map((a) => {
                const active = selected?.id === a.id;
                const sub = [a.creator.headline || a.creator.category, capitalize(a.creator.location)].filter(Boolean).join(" · ");
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`kam-applicant ${active ? "kam-applicant--active" : ""}`}
                    onClick={() => select(a.id)}
                  >
                    <Avatar src={a.creator.avatarUrl} name={a.creator.name} size={42} />
                    <span className="kam-applicant__body">
                      <span className="kam-applicant__row">
                        <span className="kam-applicant__name">{a.creator.name}</span>
                        <span className="kam-applicant__time">{timeAgo(a.applied_at)}</span>
                      </span>
                      {sub ? <span className="kam-applicant__sub">{sub}</span> : null}
                      <span className="kam-applicant__row kam-applicant__row--meta">
                        <VerdictChip verdict={verdictById[a.id]} size="sm" />
                        <span className="kam-applicant__socials">
                          {["instagram", "youtube", "x"].map((p) => (a.creator.socials?.[p] ? <BrandIcon key={p} platform={p} size={14} /> : null))}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
              <div className="kam-side__end">
                <Icon name="done_all" size={16} />
                {ordered.length === 1 ? "That's the only applicant here" : `That's all ${ordered.length} applicants`}
              </div>
            </>
          )}
        </div>
      </aside>

      {selected ? (
        <ApplicationDetail
          key={selected.id}
          application={selected}
          position={selectedIndex + 1}
          total={ordered.length}
          onPrev={() => ordered[selectedIndex - 1] && select(ordered[selectedIndex - 1].id)}
          onNext={() => ordered[selectedIndex + 1] && select(ordered[selectedIndex + 1].id)}
          onDecide={(decision) => setPending({ application: selected, decision })}
          deciding={deciding}
          onBack={() => select("")}
        />
      ) : (
        <div className="kam-card kam-empty">
          <Icon name="person_search" size={36} className="kam-muted" />
          <div>No applicant selected.</div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pending)}
        busy={deciding}
        tone={pending?.decision === "rejected" ? "danger" : "primary"}
        title={pending?.decision === "rejected" ? "Reject this application?" : "Approve and forward?"}
        confirmLabel={pending?.decision === "rejected" ? "Reject" : "Approve & forward"}
        onConfirm={confirmDecision}
        onCancel={() => !deciding && setPending(null)}
      >
        {pending ? (
          pending.decision === "rejected" ? (
            <p>
              <strong>{pending.application.creator.name}</strong> won't be shown to <strong>{pending.application.companyName}</strong> for “
              {pending.application.campaign?.title}”.
            </p>
          ) : (
            <p>
              <strong>{pending.application.creator.name}</strong>'s application to “{pending.application.campaign?.title}” will be sent to{" "}
              <strong>{pending.application.companyName}</strong> to shortlist or accept.
            </p>
          )
        ) : null}
        <p className="kam-muted small mb-0">Once saved, only an admin can change this decision.</p>
      </ConfirmDialog>
    </div>
  );
}
