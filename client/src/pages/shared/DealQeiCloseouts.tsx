import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type QeiCloseoutRow, type QeiCloseoutStatus } from "../../api/client";

const LABEL: Record<QeiCloseoutStatus, { label: string; badge: string }> = {
  not_due: { label: "Not due", badge: "badge-neutral" },
  waived: { label: "Not required", badge: "badge-neutral" },
  not_started: { label: "Not started", badge: "badge-warning" },
  in_progress: { label: "In progress", badge: "badge-warning" },
  ready: { label: "Ready to certify", badge: "badge-info" },
  certified: { label: "Certified in AMIS", badge: "badge-success" },
};

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { timeZone: "UTC" });

/** QEI Closeout Reports for the QEIs that fund this deal, linking to each one. Hidden when there are none. */
export default function DealQeiCloseouts({ portal, dealId }: { portal: "impact" | "cde"; dealId: string }) {
  const [rows, setRows] = useState<QeiCloseoutRow[] | null>(null);
  useEffect(() => {
    api.listQeiCloseouts(dealId).then((r) => setRows(r.closeouts)).catch(() => setRows([]));
  }, [dealId]);
  if (!rows || rows.length === 0) return null;
  return (
    <div className="card">
      <h2 className="mt-0">QEI Closeout Reports</h2>
      <p className="text-sm muted">Filed in AMIS for each QEI funding this deal once its seven-year compliance period ends.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>QEI</th><th>Sub-CDE</th><th>Period ends</th><th>Fiscal year</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.qeiId}>
                <td>{fmtDate(r.qeiDate)}<div className="text-sm muted">{r.organizationName}</div></td>
                <td>{r.subCdeCode}</td>
                <td>{fmtDate(r.periodEnd)}</td>
                <td>FY{r.fiscalYear}</td>
                <td>
                  <span className={`badge ${LABEL[r.status].badge}`}>{LABEL[r.status].label}</span>
                  {r.errors > 0 && r.status !== "not_due" && <div className="text-sm muted">{r.errors} to fix</div>}
                </td>
                <td className="ta-right"><Link to={`/${portal}/compliance/amis/closeouts?qei=${r.qeiId}`}>Open</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
