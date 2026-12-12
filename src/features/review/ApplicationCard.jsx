export function ApplicationCard({ application, actions }) {
  const a = application;
  return (
    <div className="kam-card p-3 mb-3">
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div className="d-flex align-items-start gap-3">
          {a.creatorAvatarUrl ? (
            <img src={a.creatorAvatarUrl} alt="" width={44} height={44} className="rounded-circle" style={{ objectFit: "cover" }} />
          ) : (
            <div className="rounded-circle bg-secondary d-flex align-items-center justify-content-center" style={{ width: 44, height: 44, color: "#fff" }}>
              {a.creatorName?.[0]?.toUpperCase() || "?"}
            </div>
          )}
          <div>
            <div className="fw-semibold">{a.creatorName}</div>
            <div className="text-muted small">{a.creatorEmail}</div>
            <div className="text-muted small mt-1">
              {a.creatorRating != null ? `★ ${Number(a.creatorRating).toFixed(1)}` : "No rating yet"}
              {" · "}
              {a.creatorTotalSessions ?? 0} sessions completed
            </div>
          </div>
        </div>
        <div className="text-end">
          <div className="fw-semibold">{a.campaignTitle}</div>
          <div className="text-muted small">{a.companyName}</div>
          {a.budgetPerWinner != null ? (
            <div className="text-muted small">₹{Number(a.budgetPerWinner).toLocaleString("en-IN")} budget</div>
          ) : null}
        </div>
      </div>

      <div className="mt-3">
        <div className="text-muted small fw-semibold mb-1">Pitch</div>
        <p className="mb-0" style={{ whiteSpace: "pre-wrap" }}>{a.pitch}</p>
      </div>

      <div className="text-muted small mt-2">Applied {new Date(a.applied_at).toLocaleString()}</div>

      {actions ? <div className="d-flex gap-2 mt-3">{actions}</div> : null}
    </div>
  );
}
