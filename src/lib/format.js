const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 hours ago", "in 2 days". */
export function timeAgo(value) {
  if (!value) return "—";
  const seconds = (new Date(value).getTime() - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatMoney(value) {
  if (value == null) return null;
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

export function formatNumber(value) {
  if (value == null) return null;
  return Number(value).toLocaleString("en-IN");
}

/** Brand's own decision on an application after the KAM forwarded it. */
export const BRAND_STATUS = {
  pending: { label: "Waiting on brand", tone: "neutral" },
  shortlisted: { label: "Shortlisted by brand", tone: "info" },
  accepted: { label: "Accepted by brand", tone: "success" },
  rejected: { label: "Rejected by brand", tone: "danger" },
};
