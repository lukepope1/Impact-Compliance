/**
 * Allocations & QEIs (concept screen 4) — not built yet, deliberately.
 *
 * Every panel in the concept (sub-CDE register, credit schedule, substantially-all test
 * history, commitment positions, reinvestment tracker) is computed from allocation, sub-CDE
 * and QEI records. The platform has none of those yet, and filling the screen with sample
 * figures would present invented compliance results as real. This page says what it will
 * hold and what has to exist first.
 */
export default function ComplianceAllocations() {
  return (
    <div className="card">
      <h2 className="mt-0">Not available yet</h2>
      <p>
        This tab will track each allocation and the one sub-CDE, QEI and project under every deal. It needs records the
        platform doesn't hold yet, so it is empty rather than showing sample figures.
      </p>
      <div className="split">
        <div className="split-main">
          <h3>What it will show</h3>
          <ul>
            <li>Sub-CDE register: project, investor, QEI date and amount, QLICI A/B split, credit year, period end</li>
            <li>Credit schedule (39% over 7 years) and credits allowed to date</li>
            <li>Substantially-all test history, every six months per sub-CDE</li>
            <li>Allocation Agreement commitments and current position against each</li>
            <li>Reinvestment tracker: the 12 months to redeploy repaid principal</li>
          </ul>
        </div>
        <div className="split-aside">
          <h3>What has to exist first</h3>
          <ul>
            <li>Allocation records with Allocation Agreement targets</li>
            <li>Sub-CDE and QEI records linked to each deal</li>
            <li>A QLICI payment ledger, for balances and repayments</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
