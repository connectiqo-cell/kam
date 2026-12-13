/**
 * Whether a campaign is still taking applications. A campaign can still be
 * "published" after its application deadline has passed, so the date counts
 * as well as the status.
 */
export function campaignPhase(campaign, now = new Date()) {
  if (!campaign || campaign.status === "closed") return { open: false, key: "closed", label: "Closed" };
  const deadline = campaign.application_deadline ? new Date(`${String(campaign.application_deadline).slice(0, 10)}T23:59:59`) : null;
  if (deadline && deadline < now) return { open: false, key: "ended", label: "Applications closed" };
  return { open: true, key: "live", label: "Open" };
}
