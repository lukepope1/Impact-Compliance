# ILR (Institution Level Report) — developer guide

The ILR is the CDE's annual institution-level report to the CDFI Fund in AMIS: one per CDE
per fiscal year. AMIS has **no ILR upload**; the report is keyed into AMIS's own form and
certified there. So the platform's job is to prepare the answers, check them, and hand over
a worksheet to key from. The worksheet is not a file you submit.

Screens: Compliance → AMIS Reporting → the ILR card → `/{portal}/compliance/amis/ilr?year=&org=`.
The Overview's "FY annual report" panel shows each CDE's status.

## Where the questions come from

`server/src/lib/ilrCatalog.ts` is **hand-transcribed** from the CDFI Fund's *Allocatee
Institution Level Report Guidance for AMIS* (February 2022). There was no AMIS ILR export to
generate it from, unlike the TLR (see `docs/TLR.md`).

- Every item carries its question number (`ref`), and every section carries its guidance page,
  so you can check each one against the source PDF.
- Where the guidance says "select from the picklist" without listing the options (Q.4, Q.5,
  Q.33, Q.37), the item has a `note`. Yes/No is assumed because the question itself is a
  yes/no question. **Confirm these against AMIS.**
- Left out on purpose, because AMIS fills them in itself:
  - the organization profile block;
  - Q.2 and Q.3 (contact details looked up from Q.1);
  - Q.11 (total FTEs; the platform also calculates and shows it);
  - Q.13 (QEI capital, filled from TLR loans);
  - Q.15 (summary table);
  - Table A's "Total $ Paid" (summed from Table B).
- **When the CDFI Fund revises the guidance**, update the catalog and its page references.
  Answers are stored by catalog key, so renaming a key orphans saved answers. Add new keys;
  don't rename existing ones.

## Storage

`IlrReport` holds one row per `(organizationId, fiscalYear)`, with `answers` as JSON keyed by
catalog key. Table answers are arrays of row objects. "Don't know" and "Not applicable" are
stored as `"dont_know"` and `"na"`. The server drops any key that isn't in the catalog.

`fiscalYear` is the calendar year the fiscal year ends in, which is how AMIS labels it
(guidance p.30: FYE 6/30/2019 is reported as 2019). The period comes from the organization's
fiscal year end (`fiscalYearEndMonth` / `fiscalYearEndDay`).

## Validation (`validateIlr`)

Runs on every save and every read, and blocks recording certification while errors remain:

- **Required answers.** A required answer is missing, unless the question is optional or its
  `when` condition isn't met. Examples of conditional questions:
  - 2a is asked only when 2 is Yes;
  - the Q.6 program names only when that box is ticked;
  - Q.21 only when Table A has rows.
- **Format.** Numbers and dates are well formed. Picklist answers must be one of the listed
  options.
- **Q.14 rates and terms.** Required for debt other than EQ2 (p.14).
- **Q.12.** Contractor FTEs can't exceed total FTEs (p.11).
- **Q.20 Table B.** There must be a row for every Table A purchase, and each row must point at
  a real purchase (p.17).
- **Q.21 totals.** The sector amounts must equal the Table B total (p.18). Loan counts that
  don't match only produce a warning.
- **Q.23.** The amount used can't exceed the amount set aside (p.19).
- **IRS 3a and IRS 10.**
  - IRS 3a needs rows when IRS 3 is Yes.
  - IRS 10 needs at least one row.
  - IRS 4 = N/A needs an explanation in IRS 11 (p.24).
- **Success story.** No more than 2,000 characters (p.22).

## Suggestions from platform data

These are shown beside questions and never written into the answers:

- **QEIs closed in the fiscal year**, shown next to Q.14. This is for reference only; AMIS
  fills Q.13.
- **IRS 1.** How many of the year's QEIs lack a recorded Form 8874-A.
- **IRS 2.** Cumulative QEIs issued against each allocation, up to fiscal year end.
- **IRS 10.** Sub-CDEs with closed QEIs by year end, with a button that adds a row for each.

## Carry-forward from last year's ILR

"Carry forward from FY…" appears when the CDE has an ILR for the previous fiscal year that
could fill something this year's report hasn't answered yet.

- **What carries.** Only answers about the organization, marked `carry: true` in the
  catalog:
  - the responsible person;
  - faith-based status;
  - other tax credit programs;
  - comparables and their comments;
  - creditor compliance;
  - software (Q.34–36);
  - credit scores and agencies;
  - the two release permissions.
- **Tables carry their structure, not their figures** (`carryColumns`):
  - Q.14 brings over each capital row's source and type, leaving amount, rate and term blank;
  - IRS 10 brings over each CDE and its methodology.
- **What never carries.** Anything about the year itself: FTEs at period end, geographies,
  balances, commitments, contributions, loan purchases, FCOS, every IRS 1–9 answer, the
  narratives, the success story and hours.
- **Never overwrites.** Only questions still empty this year are filled. A follow-up whose
  condition the carried answers don't meet is dropped (for example a Q.36 "Other" name when
  Q.36 isn't "Other").
- **Flagged until confirmed.** The keys that were carried are kept in
  `IlrReport.carriedKeys`, and the year they came from in `carriedFromYear`. Editing an
  answer, or confirming it (individually or with "Confirm all"), removes its flag on the next
  save. A save can only shrink that list; the client can't add keys to it.
- **Endpoint.** `POST /api/ilr/:orgId/:year/carry-forward` returns `{carried: [keys]}`.
  Running it again carries nothing new.

To make another question carry, add `carry: true` to it, or `carryColumns` to a table. Only
do that for answers that describe the organization rather than the reporting period.

## API (`/api/ilr`, access as for CDE obligations)

| Method | Path | |
|---|---|---|
| GET | `/catalog` | The sections and questions |
| GET | `/?year=` | Status of each visible CDE's ILR |
| GET | `/:orgId/:year` | Answers, issues, progress, suggestions |
| PUT | `/:orgId/:year` | Save answers. Returns 409 once certified is recorded |
| PUT | `/:orgId/:year/certified` | `{certifiedOn}` records a date, `null` clears it. Returns 422 with `blockers` while errors remain |
| GET | `/:orgId/:year/worksheet.xlsx` | The keying worksheet: About, Answers, one sheet per table |

## Not built

- **Due date.** The guidance doesn't state one. The annual AMIS report obligation
  (`docs/ALLOCATIONS.md`, CDE-level obligations) carries the deadline as a template the CDE
  must confirm.
- **Financial statement audit upload.** This lives in AMIS (guidance pp.29–33) and is tracked
  here only as the `financial_audit` obligation.
