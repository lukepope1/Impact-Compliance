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
