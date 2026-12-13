import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../providers/AuthProvider.jsx";

const NAV_ITEMS = [
  { to: "/", label: "Review Queue", icon: "fact_check", end: true },
  { to: "/videos", label: "Videos", icon: "smart_display" },
  { to: "/reviewed", label: "Reviewed", icon: "history" },
  { to: "/companies", label: "My Companies", icon: "business" },
];

export function KamLayout() {
  const { session, logout } = useAuth();
  // The review queue fills the window (list and panel scroll inside it);
  // other pages scroll normally.
  const { pathname } = useLocation();
  const fill = pathname === "/" || pathname === "/videos";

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
              end={item.end}
              className={({ isActive }) => `kam-topbar__link${isActive ? " kam-topbar__link--active" : ""}`}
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
        <Outlet />
      </main>
    </div>
  );
}
