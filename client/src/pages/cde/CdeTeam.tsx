import { useAuth } from "../../auth/AuthContext";
import { OrganizationPeople } from "../impact/Organizations";

/** A CDE admin's own people: invite colleagues, resend invites, send password resets, remove. */
export default function CdeTeam() {
  const { user } = useAuth();
  const adminOf = user?.memberships.filter((m) => m.roleCode === "cde_admin") ?? [];
  return (
    <main>
      <h1>Team</h1>
      <p className="muted">
        Invite colleagues to your CDE and manage their access. Each person gets a one-time link to set a password.
        To disable an account entirely, ask Impact Marketplace.
      </p>
      {adminOf.length === 0 && <div className="alert alert-error">Only a CDE admin can manage the team.</div>}
      {adminOf.map((m) => (
        <OrganizationPeople key={m.organizationId} orgId={m.organizationId} canDisable={false} />
      ))}
    </main>
  );
}
