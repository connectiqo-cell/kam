import { getSupabaseClient } from "./supabaseClientFactory.js";

/**
 * Every query here relies on RLS to scope results to the signed-in KAM's own
 * assigned companies (campaign_applications_select / campaigns_select_by_kam /
 * kam_company_assignments_select_own, all gated on an *active* KAM) — there's
 * no client-side "my companies" filter to get wrong or bypass.
 *
 * Column lists are explicit on purpose: mentor_profiles also holds payout
 * details (bank_account, ifsc, upi_id …) that a KAM must never load.
 */

const CAMPAIGN_COLUMNS =
  "id, title, brand_id, description, objectives, content_type, target_audience, platforms, video_duration_seconds, " +
  "eligibility_criteria, min_followers, budget_per_winner, winner_count, content_usage_rights, category, location, application_deadline, " +
  "submission_deadline, status, cover_image_url";

const PROFILE_COLUMNS = "id, name, username, email, avatar_url, created_at";

const CREATOR_COLUMNS =
  "id, specialization, bio, experience_years, rating, total_sessions, category, cover_image_url, location, website, " +
  "linkedin_url, twitter_url, x_url, instagram_url, youtube_url, skills, profile_completeness";

const APPLICATION_COLUMNS =
  "id, campaign_id, creator_id, pitch, status, kam_review_status, kam_reviewed_by, applied_at, decided_at, kam_reviewed_at";

const VIDEO_COLUMNS = "id, mentor_id, title, description, video_url, thumbnail_url, created_at";

const byId = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, r]));
const unique = (values) => [...new Set(values.filter(Boolean))];

/** Companies currently assigned to the signed-in KAM. */
export async function listMyCompanies(config) {
  const supabase = getSupabaseClient(config);
  const { data: assignments, error } = await supabase
    .from("kam_company_assignments")
    .select("company_id, assigned_at");
  if (error) throw error;

  const companyIds = (assignments || []).map((a) => a.company_id);
  if (!companyIds.length) return [];

  const { data: brands, error: brandsError } = await supabase
    .from("brand_profiles")
    .select("id, company_name, logo_url, industry, website")
    .in("id", companyIds);
  if (brandsError) throw brandsError;

  const brandById = byId(brands);
  return assignments.map((a) => ({
    companyId: a.company_id,
    companyName: brandById[a.company_id]?.company_name || "Unknown company",
    logoUrl: brandById[a.company_id]?.logo_url || null,
    industry: brandById[a.company_id]?.industry || null,
    website: brandById[a.company_id]?.website || null,
    assignedAt: a.assigned_at,
  }));
}

/** Every campaign of the given (assigned) companies, so campaigns with nothing waiting still show. */
export async function listCampaigns(config, companyIds) {
  if (!companyIds.length) return [];
  const { data, error } = await getSupabaseClient(config)
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .in("brand_id", companyIds)
    .order("application_deadline", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return data || [];
}

/** Applications still awaiting this KAM's review, oldest first (first come, first reviewed). */
export async function listPendingApplications(config) {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from("campaign_applications")
    .select(APPLICATION_COLUMNS)
    .eq("kam_review_status", "pending")
    .order("applied_at", { ascending: true });
  if (error) throw error;
  return enrichApplications(config, data || [], { withHistory: true });
}

/** Applications already approved or rejected, newest decision first. */
export async function listReviewedApplications(config) {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from("campaign_applications")
    .select(APPLICATION_COLUMNS)
    .neq("kam_review_status", "pending")
    .order("kam_reviewed_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (error) throw error;
  return enrichApplications(config, data || []);
}

/**
 * Joins each application with its campaign, company, creator and creator
 * profile in a handful of batched queries (no N+1), however many
 * applications there are. Each campaign is fetched once even if 100
 * creators applied to it.
 *
 * withHistory also loads, in the same batch, each creator's portfolio
 * videos, session reviews and other applications to this KAM's companies,
 * so selecting an application in the queue needs no further requests.
 */
async function enrichApplications(config, applications, { withHistory = false } = {}) {
  if (!applications.length) return [];
  const supabase = getSupabaseClient(config);

  const creatorIds = unique(applications.map((a) => a.creator_id));

  const [profilesRes, creatorsRes, videosRes, reviewsRes, historyRes] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).in("id", creatorIds),
    supabase.from("mentor_profiles").select(CREATOR_COLUMNS).in("id", creatorIds),
    withHistory
      ? supabase.from("mentor_videos").select(VIDEO_COLUMNS).in("mentor_id", creatorIds).order("position", { ascending: true })
      : supabase.from("mentor_videos").select("mentor_id").in("mentor_id", creatorIds),
    withHistory
      ? supabase.from("reviews").select("id, mentor_id, rating, comment, created_at").in("mentor_id", creatorIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    withHistory
      ? supabase.from("campaign_applications").select(APPLICATION_COLUMNS).in("creator_id", creatorIds).order("applied_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  if (profilesRes.error) throw profilesRes.error;
  // A creator without a mentor profile, videos, reviews or history is still reviewable.

  const history = historyRes.data || [];
  const campaignIds = unique([...applications, ...history].map((a) => a.campaign_id));
  const { data: campaigns, error: campaignsError } = await supabase.from("campaigns").select(CAMPAIGN_COLUMNS).in("id", campaignIds);
  if (campaignsError) throw campaignsError;

  const brandIds = unique((campaigns || []).map((c) => c.brand_id));
  const { data: brands, error: brandsError } = brandIds.length
    ? await supabase.from("brand_profiles").select("id, company_name, logo_url").in("id", brandIds)
    : { data: [], error: null };
  if (brandsError) throw brandsError;

  const campaignById = byId(campaigns);
  const profileById = byId(profilesRes.data);
  const creatorById = byId(creatorsRes.data);
  const brandById = byId(brands);
  const group = (rows, key) => {
    const out = {};
    for (const r of rows || []) (out[r[key]] ||= []).push(r);
    return out;
  };
  const videosBy = group(videosRes.data, "mentor_id");
  const reviewsBy = group(reviewsRes.data, "mentor_id");
  const historyBy = group(history, "creator_id");

  const companyOf = (campaign) => brandById[campaign?.brand_id];

  return applications.map((app) => {
    const campaign = campaignById[app.campaign_id] || null;
    const brand = companyOf(campaign);
    const creator = toCreator(profileById[app.creator_id], creatorById[app.creator_id], (videosBy[app.creator_id] || []).length);
    if (withHistory) {
      creator.videos = videosBy[app.creator_id] || [];
      creator.reviews = reviewsBy[app.creator_id] || [];
      creator.history = (historyBy[app.creator_id] || [])
        .filter((h) => h.id !== app.id)
        .map((h) => ({
          ...h,
          campaignTitle: campaignById[h.campaign_id]?.title || "Unknown campaign",
          companyName: companyOf(campaignById[h.campaign_id])?.company_name || "Unknown company",
        }));
    }
    return {
      ...app,
      campaign,
      companyId: campaign?.brand_id || null,
      companyName: brand?.company_name || "Unknown company",
      companyLogoUrl: brand?.logo_url || null,
      creator,
    };
  });
}

function toCreator(profile, details, videoCount = 0) {
  return {
    id: profile?.id || details?.id || null,
    name: profile?.name || "Unknown creator",
    username: profile?.username || null,
    email: profile?.email || null,
    avatarUrl: profile?.avatar_url || null,
    memberSince: profile?.created_at || null,
    headline: details?.specialization || null,
    bio: details?.bio || null,
    category: details?.category || null,
    skills: details?.skills || [],
    location: details?.location || null,
    experienceYears: details?.experience_years ?? null,
    rating: details?.rating ?? null,
    totalSessions: details?.total_sessions ?? 0,
    coverImageUrl: details?.cover_image_url || null,
    completeness: details?.profile_completeness ?? null,
    socials: {
      instagram: details?.instagram_url || null,
      youtube: details?.youtube_url || null,
      x: details?.x_url || details?.twitter_url || null,
      linkedin: details?.linkedin_url || null,
      website: details?.website || null,
    },
    videoCount,
  };
}

/**
 * Everything a KAM can see about one creator: profile, portfolio videos,
 * session reviews, and their applications to *this KAM's* companies
 * (RLS hides applications to other brands).
 */
export async function getCreatorProfile(config, creatorId) {
  const supabase = getSupabaseClient(config);

  const [profileRes, detailsRes, videosRes, reviewsRes, appsRes] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", creatorId).maybeSingle(),
    supabase.from("mentor_profiles").select(CREATOR_COLUMNS).eq("id", creatorId).maybeSingle(),
    supabase.from("mentor_videos").select(VIDEO_COLUMNS).eq("mentor_id", creatorId).order("position", { ascending: true }),
    supabase
      .from("reviews")
      .select("id, rating, comment, created_at")
      .eq("mentor_id", creatorId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("campaign_applications").select(APPLICATION_COLUMNS).eq("creator_id", creatorId).order("applied_at", { ascending: false }),
  ]);
  if (profileRes.error) throw profileRes.error;
  if (!profileRes.data) return null;
  if (appsRes.error) throw appsRes.error;

  return {
    creator: toCreator(profileRes.data, detailsRes.data, (videosRes.data || []).length),
    videos: videosRes.data || [],
    reviews: reviewsRes.data || [],
    applications: await enrichApplications(config, appsRes.data || []),
  };
}

/*
 * Uploaded campaign videos. A KAM only ever loads the watermarked copy:
 * original_storage_path is never selected (and its bucket is private).
 */
const SUBMISSION_COLUMNS =
  "id, application_id, creator_id, watermarked_video_url, thumbnail_url, status, feedback, submitted_at, reviewed_at, " +
  "kam_review_status, kam_feedback, kam_reviewed_at";

/** Set when the video-review migration hasn't been applied to the database yet. */
export class VideoReviewUnavailableError extends Error {}

async function enrichSubmissions(config, submissions) {
  if (!submissions.length) return [];
  const supabase = getSupabaseClient(config);
  const { data: apps, error } = await supabase
    .from("campaign_applications")
    .select(APPLICATION_COLUMNS)
    .in("id", unique(submissions.map((s) => s.application_id)));
  if (error) throw error;
  const appById = byId(await enrichApplications(config, apps || []));
  return submissions
    .filter((s) => appById[s.application_id])
    .map((s) => ({ ...s, application: appById[s.application_id] }));
}

async function querySubmissions(config, build) {
  const { data, error } = await build(getSupabaseClient(config).from("campaign_submissions").select(SUBMISSION_COLUMNS));
  if (error) {
    // 42703 = undefined column: kam_review_status doesn't exist yet.
    if (error.code === "42703") throw new VideoReviewUnavailableError("Video review isn't switched on in the database yet.");
    throw error;
  }
  return enrichSubmissions(config, data || []);
}

/** Watermarked uploads waiting for this KAM, oldest first. */
export function listPendingVideos(config) {
  return querySubmissions(config, (q) =>
    q.eq("kam_review_status", "pending").eq("status", "submitted").not("watermarked_video_url", "is", null).order("submitted_at", { ascending: true }),
  );
}

/** Videos of this KAM's companies that a KAM already approved or rejected, newest decision first. */
export function listReviewedVideos(config) {
  return querySubmissions(config, (q) =>
    q.neq("kam_review_status", "pending").not("kam_reviewed_at", "is", null).order("kam_reviewed_at", { ascending: false }).limit(100),
  );
}

/**
 * decision: "approved" (send to the brand), "changes_requested" (back to the
 * creator to upload again) or "rejected" (final). The last two need a reason.
 * The campaign_submission_kam_review trigger checks the video is waiting,
 * requires the reason, and sets reviewer, time and the creator-facing status.
 */
export async function reviewVideo(config, submissionId, decision, feedback = "") {
  const { data, error } = await getSupabaseClient(config)
    .from("campaign_submissions")
    .update({ kam_review_status: decision, kam_feedback: decision === "approved" ? null : feedback })
    .eq("id", submissionId)
    .select("id, kam_review_status, kam_reviewed_at")
    .single();
  if (error) throw error;
  return data;
}

/**
 * Approve or reject an application. Only kam_review_status is sent: the
 * campaign_application_guard_kam_review trigger sets kam_reviewed_by and
 * kam_reviewed_at on the server and refuses any other column change by a KAM.
 */
export async function reviewApplication(config, applicationId, decision) {
  const { data, error } = await getSupabaseClient(config)
    .from("campaign_applications")
    .update({ kam_review_status: decision })
    .eq("id", applicationId)
    .select("id, kam_review_status, kam_reviewed_at")
    .single();
  if (error) throw error;
  return data;
}
