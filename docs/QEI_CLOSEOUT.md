# QEI Closeout Report

Source: CDFI Fund, [QEI Closeout Report Guidance (February 2022)](https://www.cdfifund.gov/system/files/2022-03/QEI_Closeout_Report_CDFIFUND_Guidance_February_2022_C2L.pdf). Page numbers below refer to that PDF.

**When it's due.** A closeout is filed for each QEI once it reaches the end of its seven-year compliance period, which the platform takes as the seventh anniversary of the QEI date. It's filed after that fiscal year's TLR and ILR (p.3).
- The platform shows the allocatee fiscal year the period ends in.
- The guidance gives no other deadline, so the platform invents none.
- FY2015 and FY2016 closeouts were waived (p.4).

**Where it lives.** The page is under Compliance → AMIS Reporting → QEI Closeout Reports (`/:portal/compliance/amis/closeouts`). The AMIS Reporting page has a card showing how many closeouts are to file this year and the next one coming up.

**What it asks.** This comes from `server/src/lib/qeiCloseout.ts`.

| Section | Field | Rule |
|---|---|---|
| QEI detail | Loan Loss Reserves | Required; enter 0 if none. A warning shows above 5% of the QEI (p.7). |
| QEI detail | Usage at Closeout | Required when reserves are above 0. Choosing "Other" makes the explanation mandatory. |
| Project | Business Description Expanded | Required, 300 characters or fewer (p.8). |
| Transaction | Questions that depend on Loan Status | See the next table. |
| Transaction | Residual-value questions (both) | Required for every transaction. |
| Transaction | Value acquired by the QALICB | Required for every transaction. Can't exceed the QEI amount (p.10). |
| Transaction | QALICB status | Real estate purposes: placed into service or not. BUSINESS and MICRO: going concern or no longer in existence. A negative answer requires comments. |

The questions that depend on Loan Status (p.9):

| Loan Status | Question |
|---|---|
| ACTIVE, ACTIVE END | Performing or Non-Performing |
| REFIN, SOLD | Refinanced or Sold. A refinancing also asks the source of capital, and "Other" asks for up to 50 characters. |
| CLOSED | Converted to Equity |
| CHARGEDOFF, RESTRUCT | Reason for the charge-off or restructuring |

**How the answers are linked.** The chain runs QEI → Sub-CDE → the Sub-CDE's CDE participation → that participation's QLICIs (the transactions) and their deals (the projects). Each note's Loan Status and Purpose come from the most recent TLR year the platform holds, the same way AMIS pre-fills from the last certified TLR.

**Certification.** Certification happens in AMIS. Once nothing is outstanding, the date it was certified is recorded here. After that the closeout is locked, as AMIS locks it (p.13).

**A reading of the PDF to note.** One bullet in the PDF runs two dropdown choices together: "Retained by the CDE or an affiliate Distributed to Investor". The platform lists them as two separate options.

## API (`/api/qei-closeouts`)
- `GET /`: every closed QEI the user's CDEs have, with its status (`not_due`, `waived`, `not_started`, `in_progress`, `ready`, `certified`).
- `GET /:qeiId`: the full closeout, with its questions and outstanding items.
- `PUT /:qeiId`: saves the QEI detail.
- `PUT /:qeiId/projects/:dealId`: saves a project's Business Description Expanded.
- `PUT /:qeiId/transactions/:qliciId`: saves a transaction's answers.
- `POST /:qeiId/certified` with `{ certifiedOn }`: records the AMIS certification date.

## Sub-CDE dissolution

Source: CDFI Fund, *Subsidiary-CDE Dissolution and Dis-enjoinment in AMIS* (February 2022).

AMIS lets an allocatee dissolve a Sub-CDE (Allocation → Inactive Sub CDE) only when:

1. every QEI the Sub-CDE received is beyond its seven-year compliance period, and
2. the Allocation Agreement's compliance status is Compliant.

The Allocations & QEIs page has a **Sub-CDE dissolution** card that checks the first condition from QEI dates. It shows each Sub-CDE's last period end and how many QEI Closeout Reports are certified. The second condition is AMIS's own status, so the card only reminds the user to confirm it there.

When a Sub-CDE has been dissolved in AMIS, record the Inactive Date and Inactive Reason entered there. The API (`POST /api/allocations/sub-cdes/:id/dissolution`) refuses a date while any QEI is still in its period, and also refuses when the Sub-CDE has a planned QEI or no QEIs. Recording a dissolution sets the Sub-CDE to `ended`. `DELETE` undoes it. Both actions are audited.

## From deal pages

The CDE Deal Overview and the Impact deal page show a **QEI Closeout Reports** card listing every QEI that funds the deal, with its period end, fiscal year and status. Each row's Open link goes to that QEI's report. The card comes from `GET /api/qei-closeouts?dealId=…` and is hidden when no closed QEI funds the deal.

## Demo Loan Status and Purpose

The closeout report reads each note's Loan Status and Purpose from its latest TLR. In the review environment `prisma/demoLoanStatus.ts` seeds demo values so the report has something to show. These are invented demo data:

| Note | Loan Status | Purpose |
|---|---|---|
| RIVER-QLICI-A | ACTIVE | BUSINESS |
| QLICI-A (MILL-2025) | ACTIVE | BUSINESS |
| QLICI-B (MILL-2025) | ACTIVE | RECOCOM |
| HARBOR-QLICI-A | ACTIVE | RECOCOM |

The codes are from the TLR guidance (Purpose p.49, Loan Status p.50). Each value is stored in the note's closing-year TLR, 2025 at the earliest. The seeder does nothing once any Loan Status or Purpose value exists, so it never overwrites real entries.

Seeded values are stored with `is_demo` set. The TLR editor and the closeout report show them with a **Demo** tag. Saving the field in the TLR editor writes a new row without the flag, so the tag goes away as soon as a real answer is entered. On an environment seeded before the flag existed, the seeder tags its own rows: no user, manual entry, and the exact demo value on the demo notes.
