import PortalLayout, { type NavItem } from "../shared/PortalLayout";
import { IMPACT_ADMIN_ROLES } from "./AdminLayout";

const NAV_ITEMS: NavItem[] = [
  { to: "/impact/deals", label: "Portfolio", end: true },
  { to: "/impact/compliance", label: "Compliance" },
  { to: "/impact/review-queue", label: "Review Queue" },
  { to: "/impact/amis", label: "AMIS" },
  { to: "/impact/issues", label: "Issues" },
  { to: "/impact/documents", label: "Documents" },
  { to: "/impact/messages", label: "Messages" },
  { to: "/impact/audit", label: "Audit Log" },
  { to: "/impact/admin", label: "Admin", roles: IMPACT_ADMIN_ROLES },
];

export default function ImpactLayout() {
  return <PortalLayout portal="impact" label="Impact Marketplace" navItems={NAV_ITEMS} />;
}
