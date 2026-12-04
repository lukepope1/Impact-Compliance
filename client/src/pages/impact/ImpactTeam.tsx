import { useEffect, useState } from "react";
import { api, type Organization } from "../../api/client";
import { OrganizationPeople } from "./Organizations";

/** Impact Marketplace's own people: invite colleagues, resend invites, send password resets. */
export default function ImpactTeam() {
  const [org, setOrg] = useState<Organization | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .listOrganizations("impact_marketplace")
      .then((list) => (list[0] ? setOrg(list[0]) : setError("No Impact Marketplace organization was found.")))
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  return (
    <div>
      <p className="muted">Impact Marketplace staff. Analysts work deals and compliance; compliance managers and super admins also see Admin. Only a super admin can add another super admin.</p>
      {error && <div className="alert alert-error">{error}</div>}
      {!org && !error && <p className="muted is-loading">Loading…</p>}
      {org && <OrganizationPeople orgId={org.id} />}
    </div>
  );
}
