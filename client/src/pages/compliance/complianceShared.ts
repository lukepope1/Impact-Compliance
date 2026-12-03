import type { ComplianceReportStatus } from "../../api/client";

export type CompliancePortal = "impact" | "cde";

/** Report statuses in the order a report moves through them, used for the readiness bar. */
export const REPORT_STATUSES: { key: ComplianceReportStatus; label: string; className: string }[] = [
  { key: "exported", label: "Exported", className: "seg-exported" },
  { key: "approved", label: "Approved", className: "seg-approved" },
  { key: "in_review", label: "In review", className: "seg-review" },
  { key: "submitted", label: "Submitted by QALICB", className: "seg-submitted" },
  { key: "drafting", label: "QALICB drafting", className: "seg-drafting" },
  { key: "overdue", label: "Overdue", className: "seg-overdue" },
  { key: "none", label: "Nothing due this year", className: "seg-none" },
];

export const REPORT_BADGE: Record<ComplianceReportStatus, string> = {
  exported: "badge-success",
  approved: "badge-success",
  in_review: "badge-info",
  submitted: "badge-info",
  drafting: "badge-neutral",
  overdue: "badge-danger",
  none: "badge-neutral",
};

export function reportLabel(status: ComplianceReportStatus) {
  return REPORT_STATUSES.find((s) => s.key === status)?.label ?? status;
}

export function fmtDate(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC" }) : "—";
}

export function fmtMonthYear(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", month: "2-digit", year: "numeric" }) : "—";
}

/** $5.0M style, for figures read at a glance; exact amounts stay on the deal screens. */
export function fmtMillions(n: number) {
  if (!n) return "$0";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}

export function daysUntil(iso: string, now = new Date()) {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}
