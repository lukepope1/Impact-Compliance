import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";

/** Impact roles that can open Admin. Matches the server's admin roles for organizations. */
export const IMPACT_ADMIN_ROLES = ["impact_super_admin", "impact_compliance_manager"];

const TABS = [
  { path: "organizations", label: "Organizations & people" },
  { path: "team", label: "Impact team" },
];

/** Admin: managing who is on the platform. Only Impact admins see it. */
export default function AdminLayout() {
  const { user } = useAuth();
  const isAdmin = user?.memberships.some((m) => IMPACT_ADMIN_ROLES.includes(m.roleCode));
  if (!isAdmin) {
    return (
      <main>
        <h1>Admin</h1>
        <div className="alert alert-error">Admin is for Impact super admins and compliance managers.</div>
      </main>
    );
  }
  return (
    <main className="compliance">
      <h1 className="mt-0">Admin</h1>
      <nav className="compliance-tabs" aria-label="Admin sections">
        {TABS.map((t) => (
          <NavLink key={t.path} to={`/impact/admin/${t.path}`}>{t.label}</NavLink>
        ))}
      </nav>
      <Outlet />
    </main>
  );
}
