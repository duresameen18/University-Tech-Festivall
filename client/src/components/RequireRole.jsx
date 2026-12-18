import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

/** Guards a route by role; guests are sent to sign in and returned afterwards. */
export default function RequireRole({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  if (!roles.includes(user.role)) {
    return <section className="page"><div className="empty">Your account does not have access to this page.</div></section>;
  }
  return children;
}
