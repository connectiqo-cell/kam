import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../providers/AuthProvider.jsx";
import { KamLayout } from "../layout/KamLayout.jsx";
import { LoginPage } from "../../features/auth/LoginPage.jsx";
import { AcceptInvitePage } from "../../features/auth/AcceptInvitePage.jsx";
import { ReviewQueuePage } from "../../features/review/ReviewQueuePage.jsx";
import { ReviewedPage } from "../../features/review/ReviewedPage.jsx";
import { VideoReviewPage } from "../../features/videos/VideoReviewPage.jsx";
import { CompaniesPage } from "../../features/companies/CompaniesPage.jsx";
import { CreatorProfilePage } from "../../features/creators/CreatorProfilePage.jsx";

function FullPageLoader() {
  return (
    <div className="kam-page-loader" role="status">
      <span className="spinner-border spinner-border-sm" aria-hidden="true" />
      <span>Checking your session…</span>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  return isAuthenticated ? children : <Navigate to="/login" replace state={{ from: location }} />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <KamLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ReviewQueuePage />} />
        <Route path="reviewed" element={<ReviewedPage />} />
        <Route path="videos" element={<VideoReviewPage />} />
        <Route path="companies" element={<CompaniesPage />} />
        <Route path="creators/:creatorId" element={<CreatorProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
