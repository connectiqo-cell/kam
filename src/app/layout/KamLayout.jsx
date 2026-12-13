import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../providers/AuthProvider.jsx";
import { KamDataProvider } from "../../features/workspace/KamDataProvider.jsx";

const NAV_ITEMS = [
  { to: "/", label: "Brands", icon: "storefront", match: (p) => p === "/" || p.startsWith("/brands") },
  { to: "/reviewed", label: "Reviewed", icon: "history", match: (p) => p.startsWith("/reviewed") },
];

export function KamLayout() {
  const { session, logout } = useAuth();
  const { pathname } = useLocation();
  // A campaign's review screen fills the window; other pages scroll normally.
  const fill = /^\/brands\/[^/]+\/campaigns\//.test(pathname);

  return (
    <div className="kam-shell">
      <header className="kam-topbar">
        <div className="kam-topbar__brand">
          <span className="kam-topbar__logo" aria-hidden="true">C</span>
          Connectiqo KAM
        </div>
        <nav className="kam-topbar__nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={`kam-topbar__link${item.match(pathname) ? " kam-topbar__link--active" : ""}`}
            >
              <span className="material-icons" style={{ fontSize: 18 }} aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="kam-topbar__user">
          <span className="kam-muted small">{session?.user?.email}</span>
          <button type="button" className="btn btn-sm kam-btn-ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>
      <main className={`kam-main${fill ? " kam-main--fill" : ""}`}>
        <KamDataProvider>
          <Outlet />
        </KamDataProvider>
      </main>
    </div>
  );
}
