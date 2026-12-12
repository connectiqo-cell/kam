import { formatNumber } from "../../lib/format.js";

/**
 * Compares a campaign's requirements with what the creator's profile shows.
 * Each check is "pass", "fail", "manual" (KAM has to verify by hand) or
 * "info". Nothing here decides for the KAM; it puts the evidence side by side.
 */

const PLATFORM_LINK = {
  instagram: (s) => s.instagram,
  youtube: (s) => s.youtube,
  x: (s) => s.x,
  twitter: (s) => s.x,
  linkedin: (s) => s.linkedin,
};

const norm = (v) => (v || "").toString().trim().toLowerCase();

export function buildFitChecks(campaign, creator, pitch) {
  if (!campaign || !creator) return [];
  const checks = [];

  // Platforms the campaign runs on vs. accounts the creator has linked.
  for (const platform of campaign.platforms || []) {
    const getLink = PLATFORM_LINK[norm(platform)];
    const link = getLink ? getLink(creator.socials) : null;
    if (link) {
      checks.push({ status: "pass", label: `${platform} account linked`, link, linkLabel: `Open ${platform}` });
    } else if (getLink) {
      checks.push({ status: "fail", label: `No ${platform} account on profile`, detail: "Campaign runs on this platform." });
    } else {
      checks.push({ status: "manual", label: `${platform}: not stored on Connectiqo profiles`, detail: "Ask the creator or check their bio." });
    }
  }

  if (campaign.min_followers) {
    // Prefer an account on one of the campaign's platforms; if the campaign
    // names none, fall back to whatever accounts the creator has linked.
    const firstLink =
      (campaign.platforms || []).map((p) => PLATFORM_LINK[norm(p)]?.(creator.socials)).find(Boolean) ||
      creator.socials.instagram ||
      creator.socials.youtube ||
      creator.socials.x;
    checks.push({
      status: "manual",
      label: `Needs ${formatNumber(campaign.min_followers)}+ followers`,
      detail: "Follower counts aren't tracked on Connectiqo. Verify on the creator's account.",
      link: firstLink || null,
      linkLabel: "Check followers",
    });
  }

  if (campaign.category) {
    if (!creator.category) {
      checks.push({ status: "manual", label: `Campaign category: ${campaign.category}`, detail: "Creator hasn't set a category." });
    } else if (norm(campaign.category) === norm(creator.category)) {
      checks.push({ status: "pass", label: `Category matches (${creator.category})` });
    } else {
      checks.push({ status: "fail", label: `Category: creator is ${creator.category}`, detail: `Campaign is ${campaign.category}.` });
    }
  }

  if (campaign.location && !/any|anywhere|global|worldwide|remote/i.test(campaign.location)) {
    if (!creator.location) {
      checks.push({ status: "manual", label: `Location: campaign wants ${campaign.location}`, detail: "Creator hasn't set a location." });
    } else if (norm(creator.location).includes(norm(campaign.location)) || norm(campaign.location).includes(norm(creator.location))) {
      checks.push({ status: "pass", label: `Location matches (${creator.location})` });
    } else {
      checks.push({ status: "fail", label: `Location: creator is in ${creator.location}`, detail: `Campaign wants ${campaign.location}.` });
    }
  }

  const pitchLength = (pitch || "").trim().length;
  if (pitchLength < 60) {
    checks.push({ status: "fail", label: "Very short pitch", detail: `${pitchLength} characters: little evidence of effort or fit.` });
  }

  if (creator.videoCount === 0) {
    checks.push({ status: "manual", label: "No portfolio videos on Connectiqo", detail: "Review their linked accounts instead." });
  }

  if (creator.completeness != null && creator.completeness < 50) {
    checks.push({ status: "manual", label: `Profile ${creator.completeness}% complete` });
  }

  return checks;
}

export function summarizeChecks(checks) {
  return {
    pass: checks.filter((c) => c.status === "pass").length,
    fail: checks.filter((c) => c.status === "fail").length,
    manual: checks.filter((c) => c.status === "manual").length,
  };
}

/**
 * One-word read of the checks, to scan the queue quickly. It summarises the
 * evidence only; the KAM still decides.
 */
export function fitVerdict(summary) {
  if (summary.fail >= 2 || (summary.fail >= 1 && summary.pass === 0)) {
    return { key: "weak", label: "Weak fit", hint: "Several requirements aren't met" };
  }
  if (summary.fail === 0 && summary.pass >= 1 && summary.manual <= 2) {
    return { key: "strong", label: "Strong fit", hint: "Meets the listed requirements" };
  }
  return { key: "mixed", label: "Mixed fit", hint: "Some gaps or things to verify" };
}
