import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "../../app/providers/EnvironmentProvider.jsx";
import {
  listCampaigns,
  listMyCompanies,
  listPendingApplications,
  listPendingVideos,
  listReviewedApplications,
  listReviewedVideos,
  VideoReviewUnavailableError,
} from "../../services/kamApi.js";

const KamDataContext = createContext(null);

/**
 * Everything the brand → campaign → creator screens need, loaded once per
 * session in a few batched requests. Moving between brands, campaigns and
 * creators reads from memory; only Refresh and decisions touch the database.
 */
export function KamDataProvider({ children }) {
  const { config } = useEnvironment();
  const [state, setState] = useState({ status: "loading", error: null });
  const [data, setData] = useState({ companies: [], campaigns: [], applications: [], videos: [], videosEnabled: true });
  const [reviewed, setReviewed] = useState({ status: "idle", applications: [], videos: [] });

  const refresh = useCallback(async () => {
    setState({ status: "loading", error: null });
    try {
      const companies = await listMyCompanies(config);
      const [campaigns, applications, videos] = await Promise.all([
        listCampaigns(config, companies.map((c) => c.companyId)),
        listPendingApplications(config),
        listPendingVideos(config).catch((err) => {
          if (err instanceof VideoReviewUnavailableError) return null; // video review not switched on yet
          throw err;
        }),
      ]);
      setData({ companies, campaigns, applications, videos: videos || [], videosEnabled: videos !== null });
      setReviewed({ status: "idle", applications: [], videos: [] }); // reloads when next opened
      setState({ status: "ready", error: null });
    } catch (err) {
      setState({ status: "error", error: err.message || "Failed to load" });
    }
  }, [config]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Decided items, loaded the first time a Reviewed tab is opened. */
  const loadReviewed = useCallback(async () => {
    setReviewed((r) => ({ ...r, status: "loading" }));
    try {
      const [applications, videos] = await Promise.all([
        listReviewedApplications(config),
        data.videosEnabled ? listReviewedVideos(config).catch(() => []) : Promise.resolve([]),
      ]);
      setReviewed({ status: "ready", applications, videos });
    } catch (err) {
      setReviewed({ status: "error", applications: [], videos: [], error: err.message || "Failed to load" });
    }
  }, [config, data.videosEnabled]);

  const removeApplication = useCallback((id) => {
    setData((d) => ({ ...d, applications: d.applications.filter((a) => a.id !== id) }));
    setReviewed((r) => (r.status === "ready" ? { status: "idle", applications: [], videos: [] } : r));
  }, []);
  const removeVideo = useCallback((id) => {
    setData((d) => ({ ...d, videos: d.videos.filter((v) => v.id !== id) }));
    setReviewed((r) => (r.status === "ready" ? { status: "idle", applications: [], videos: [] } : r));
  }, []);

  // Per-campaign and per-brand counts, computed once per change.
  const stats = useMemo(() => {
    const byCampaign = {};
    const byBrand = {};
    const bump = (map, key, field, at) => {
      const s = (map[key] ||= { applications: 0, videos: 0, oldest: null });
      s[field] += 1;
      if (at && (!s.oldest || at < s.oldest)) s.oldest = at;
    };
    for (const a of data.applications) {
      bump(byCampaign, a.campaign_id, "applications", a.applied_at);
      bump(byBrand, a.companyId, "applications", a.applied_at);
    }
    for (const v of data.videos) {
      bump(byCampaign, v.application.campaign_id, "videos", v.submitted_at);
      bump(byBrand, v.application.companyId, "videos", v.submitted_at);
    }
    return { byCampaign, byBrand };
  }, [data.applications, data.videos]);

  const value = useMemo(
    () => ({ ...state, ...data, stats, refresh, removeApplication, removeVideo, reviewed, loadReviewed }),
    [state, data, stats, refresh, removeApplication, removeVideo, reviewed, loadReviewed],
  );
  return <KamDataContext.Provider value={value}>{children}</KamDataContext.Provider>;
}

export function useKamData() {
  const ctx = useContext(KamDataContext);
  if (!ctx) throw new Error("useKamData must be used within KamDataProvider");
  return ctx;
}

export const EMPTY_STATS = { applications: 0, videos: 0, oldest: null };
