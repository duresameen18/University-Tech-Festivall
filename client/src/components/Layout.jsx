import { Bell, Clock3, LogOut, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { dateTime } from "../utils/format.js";

/** Navigation links per role. Every view has its own URL, so links can be shared directly. */
const NAV = {
  guest: [["Home", "/"], ["Events", "/events"]],
  Participant: [["Events", "/events"], ["Dashboard", "/participant"], ["Teams", "/teams"], ["Invitations", "/invitations"], ["Profile", "/profile"]],
  Organizer: [["Events", "/events"], ["Dashboard", "/organizer"], ["Manage Events", "/manage-events"]],
  Admin: [["Events", "/events"], ["Admin", "/admin"], ["Users", "/users"], ["All Events", "/manage-events"]],
  Judge: [["Events", "/events"], ["Judging", "/judge"], ["Profile", "/profile"]],
};

export default function Layout({ children }) {
  const { user, festival, unreadCount, signOut, refreshUnread, refreshFestival } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Close the mobile menu and refresh the unread badge on every navigation.
  useEffect(() => {
    setMenuOpen(false);
    refreshFestival();
    if (user?.role === "Participant") refreshUnread();
  }, [location.pathname, user?.role, refreshUnread, refreshFestival]);

  const handleSignOut = () => {
    signOut();
    navigate("/");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">UT</span>
          <span>UNIVERSITY <b>TECH FEST</b></span>
        </Link>
        {festival && (
          <span className="clock-chip" title="All registration activity follows the festival clock">
            <Clock3 size={14} /> {dateTime(festival.clock)}
          </span>
        )}
        <button className="mobile-menu" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X /> : <Menu />}
        </button>
        <nav className={menuOpen ? "nav open" : "nav"}>
          {(NAV[user?.role] || NAV.guest).map(([label, path]) => (
            <NavLink key={path} to={path} end={path === "/"}>{label}</NavLink>
          ))}
          {user?.role === "Participant" && (
            <NavLink to="/notifications" className="nav-bell" aria-label={`Notifications, ${unreadCount} unread`}>
              <Bell size={17} /> <span className="nav-label">Notifications</span>
              {unreadCount > 0 && <span className="count-badge">{unreadCount}</span>}
            </NavLink>
          )}
          {user ? (
            <button className="nav-action" onClick={handleSignOut}><LogOut size={16} /> Sign Out</button>
          ) : (
            <>
              <NavLink to="/register">Register</NavLink>
              <NavLink className="signin-link" to="/signin">Sign In</NavLink>
            </>
          )}
        </nav>
      </header>

      <main>{children}</main>

      <footer>
        <div>
          <b>UNIVERSITY TECHNOLOGY FESTIVAL</b>
          <span>Build • Discover • Compete</span>
        </div>
        <small>CSC336 Web Technologies · Pakistan Standard Time</small>
      </footer>
    </div>
  );
}
