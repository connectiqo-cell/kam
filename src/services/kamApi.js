import { getSupabaseClient } from "./supabaseClientFactory.js";

/**
 * Every query here relies on RLS to scope results to the signed-in KAM's own
 * assigned companies (see campaign_applications_update_by_kam /
 * campaigns_select_by_kam / kam_company_assignments_select_own in
 * connectiqo_web-portal's supabase/migrations/20261212000000_add_kam.sql) —
 * there's no client-side "my companies" filter to get wrong or bypass.
 */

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
    .select("id, company_name")
    .in("id", companyIds);
  if (brandsError) throw brandsError;

  const nameById = Object.fromEntries((brands || []).map((b) => [b.id, b.company_name]));
  return assignments.map((a) => ({
    companyId: a.company_id,
    companyName: nameById[a.company_id] || "Unknown company",
    assignedAt: a.assigned_at,
  }));
}

const APPLICATION_COLUMNS =
  "id, campaign_id, creator_id, pitch, status, kam_review_status, applied_at, decided_at, kam_reviewed_at";

/** Applications still awaiting this KAM's review, oldest first (first come, first reviewed). */
export async function listPendingApplications(config) {
  const supabase = getSupabaseClient(config);
  const { data: applications, error } = await supabase
    .from("campaign_applications")
    .select(APPLICATION_COLUMNS)
    .eq("kam_review_status", "pending")
    .order("applied_at", { ascending: true });
  if (error) throw error;

  return enrichApplications(config, applications || []);
}

/** Applications this KAM has already approved or rejected, newest decision first. */
export async function listReviewedApplications(config) {
  const supabase = getSupabaseClient(config);
  const { data: applications, error } = await supabase
    .from("campaign_applications")
    .select(APPLICATION_COLUMNS)
    .neq("kam_review_status", "pending")
    .order("kam_reviewed_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  return enrichApplications(config, applications || []);
}

async function enrichApplications(config, applications) {
  if (!applications.length) return [];
  const supabase = getSupabaseClient(config);

  const campaignIds = [...new Set(applications.map((a) => a.campaign_id))];
  const creatorIds = [...new Set(applications.map((a) => a.creator_id))];

  const [{ data: campaigns, error: campaignsError }, { data: creators, error: creatorsError }, { data: mentorStats }] =
    await Promise.all([
      supabase.from("campaigns").select("id, title, brand_id, budget_per_winner").in("id", campaignIds),
      supabase.from("profiles").select("id, name, email, avatar_url").in("id", creatorIds),
      supabase.from("mentor_profiles").select("id, rating, total_sessions").in("id", creatorIds),
    ]);
  if (campaignsError) throw campaignsError;
  if (creatorsError) throw creatorsError;

  const brandIds = [...new Set((campaigns || []).map((c) => c.brand_id))];
  const { data: brands, error: brandsError } = brandIds.length
    ? await supabase.from("brand_profiles").select("id, company_name").in("id", brandIds)
    : { data: [], error: null };
  if (brandsError) throw brandsError;

  const campaignById = Object.fromEntries((campaigns || []).map((c) => [c.id, c]));
  const creatorById = Object.fromEntries((creators || []).map((c) => [c.id, c]));
  const brandById = Object.fromEntries((brands || []).map((b) => [b.id, b]));
  const statsById = Object.fromEntries((mentorStats || []).map((m) => [m.id, m]));

  return applications.map((app) => {
    const campaign = campaignById[app.campaign_id];
    const creator = creatorById[app.creator_id];
    const stats = statsById[app.creator_id];
    return {
      ...app,
      campaignTitle: campaign?.title || "Unknown campaign",
      budgetPerWinner: campaign?.budget_per_winner ?? null,
      companyName: brandById[campaign?.brand_id]?.company_name || "Unknown company",
      creatorName: creator?.name || "Unknown creator",
      creatorEmail: creator?.email || null,
      creatorAvatarUrl: creator?.avatar_url || null,
      creatorRating: stats?.rating ?? null,
      creatorTotalSessions: stats?.total_sessions ?? null,
    };
  });
}

/**
 * Approve or reject an application. Only kam_review_status is sent: the
 * campaign_application_guard_kam_review trigger sets kam_reviewed_by and
 * kam_reviewed_at on the server and refuses any other column change by a KAM.
 */
export async function reviewApplication(config, applicationId, decision) {
  const supabase = getSupabaseClient(config);
  const { data, error } = await supabase
    .from("campaign_applications")
    .update({ kam_review_status: decision })
    .eq("id", applicationId)
    .select()
    .single();
  if (error) throw error;
  return data;
}
