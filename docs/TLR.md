# TLR (Transaction Level Report) — developer guide

How the platform captures TLR data and produces the workbook a CDE uploads to AMIS.
Read this before touching anything under `server/src/lib/tlr*`, `server/src/routes/tlr.ts`
or `client/src/pages/shared/TlrEditor.tsx`.

## What a TLR is, in this codebase

A TLR upload is one `.xlsx` with **four sheets**, each an AMIS object:

| Sheet (AMIS object)   | Columns | Rows per deal | Stored as                        |
|-----------------------|--------:|---------------|----------------------------------|
| `tlr_project__c`      |     114 | 1             | `StructuredValue`, deal-scoped   |
| `tlr_address__c`      |      22 | 1             | `StructuredValue`, deal-scoped   |
| `tlr_note__c`         |      61 | 1 per QLICI   | `StructuredValue` with `qliciId` |
| `tlr_disbursement__c` |       8 | 1 per draw    | `Disbursement` table             |

205 columns in total. They are **not hand-coded anywhere**. The entry form, the validation
and the export are all driven from one generated catalog.

## The field catalog

`server/src/lib/tlrFieldCatalog.ts` is a **generated file**. Do not edit it by hand.

It is produced from a real TLR certification workbook exported from AMIS:

```bash
cd server
node scripts/generate-tlr-catalog.mjs "<path-to-tlr.xlsx>"
npm run seed:reference        # load the regenerated catalog into the database
```

The generator reads the workbook as a zip of XML (no spreadsheet dependency) and, per
column, records the exact AMIS header, its position, an inferred data type, and a few real
values seen in the sample (`observed`).

**Types are inferred, not authoritative.** The rules live in `inferType()`. The ones that
matter:

- A label containing "date" is a date. The export writes dates as text, so the cell format
  reveals nothing and the label is the only signal.
- Identifiers (zip, FIPS, NAICS, TIN, "… ID", "… Number") are **text**. Stored as numbers
  they lose leading zeros, and AMIS matches them as strings.
- "Number of …" is a count even when the sample column is empty.
- Percent beats currency when a label matches both ("Loan-to-Value Ratio" contains
  "value" but is a ratio).
- A column whose values include anything other than yes/no (for example `NA`) stays text
  rather than being forced to a boolean.

If a type is wrong, fix the rule in the generator and regenerate. Do not patch the output.

The catalog is loaded into `FieldDefinition` (one row per column, `module = "amis"`) and
`AmisFieldMapping` (ties each definition to its AMIS object, header and column order) under
the `AmisMappingVersion` named `NMTC TLR Certification` / `2023`. Loading is done by
`server/prisma/seedTlrCatalog.ts`, is all upserts, and runs **on every boot** through
`prisma/seedReference.ts`. It is reference data, not demo data, and is deliberately not
behind `SEED_ON_START`.

## Which fields are editable

`server/src/lib/tlrScope.ts` decides what the entry form offers. A catalog column is left
out of the form in three cases, but **is still emitted by the export**:

1. **AMIS-managed or entered with the draw** — `Result` is AMIS's own. The disbursement
   sheet's `Record Type of New Record` and `AMIS Number` come from the draw itself (see
   below), so they aren't free-text fields on the form.
2. **Derived from the project number** — `tlr_address.project_number` and
   `tlr_note.sub_cde` are filled from the single `tlr_project.project_number` value.
3. **Derived from the deal** — both `Multi-CDE Project ID` columns are filled from
   `Deal.multiCdeProjectNumber`, which Impact maintains in Deal Setup.

### The three "project numbers"

Three different identifiers have near-identical names. Confusing them breaks the filing.

| What                        | Example         | Where it is entered                        |
|-----------------------------|-----------------|--------------------------------------------|
| Sub-CDE project number      | `32`            | TLR Data Entry → Project Number            |
| Multi-CDE Project ID        | `MCDE-00001923` | Impact → Deal Setup → Deal profile         |
| Note sheet "Project Number" | `TLRP-00021987` | TLR Data Entry → Notes tab (AMIS-assigned) |

The Sub-CDE number is what joins the sheets. It appears as `Project Number` on the project
and address sheets and as `Sub-CDE` on the note sheet. It is entered once and written to
all three so they cannot disagree. The export refuses to generate without it.

## Storage

Values live in `StructuredValue`, one row per (deal, optional QLICI, field, reporting year).

- `reportingPeriodEnd` is 31 December of the reporting year. A TLR is filed annually and
  the figures differ between filings, so each year has its own values.
- `qliciId` is null for project and address fields and set for note fields. `dealId` is
  always set and is what access checks use. Nothing in the schema stops the two
  disagreeing, so **the write path verifies every QLICI belongs to the deal**. Keep that
  check if you add another writer.
- There is no unique constraint on that tuple (the model is designed to keep superseded
  history), so the editor replaces a value by delete-then-insert inside a transaction.
- Blank means "not asserted". Saving an empty field deletes the row rather than storing a
  zero.

Disbursements are a separate `Disbursement` table hanging off `Qlici`, because a note has
an open-ended number of draws. The QEI is stored per draw as its AMIS name
(`QEI00014512`): one note can draw from several QEIs, and the platform has no QEI entity.

Per the NMTC TLR guidance (May 2026, pp.132–133):
- **`sourceType`** is the Loan Source Type, exported as `Record Type of New Record`: `QEI`
  (a QEI's proceeds), `RQI` (repaid QEI proceeds redeployed) or `Other` (non-NMTC funds).
  A draw added with a QEI Name and no type is taken as a QEI draw; existing draws were
  backfilled the same way.
- **`amisNumber`** is the **Allocation's** AMIS Number, required only for an RQI draw and
  exported only then. It is not an identifier AMIS assigns to the draw. An earlier version
  of this platform wrongly treated it as one.
- Validation: the source type and disbursement date are mandatory; a QEI draw needs a QEI
  Name in the form `QEI` + eight digits; an RQI draw needs the Allocation's AMIS Number.
  The Originator Transaction ID may be at most 20 characters.

## API

`server/src/routes/tlr.ts`, mounted at `/api/deals/:dealId/tlr`.

| Method and path                   | Who                                     | Purpose                                 |
|-----------------------------------|-----------------------------------------|-----------------------------------------|
| `GET /?year=`                     | anyone with deal access                 | Editable catalog, values, QLICIs, draws |
| `PUT /values`                     | Impact (all roles), CDE admin/reviewer  | Save or clear field values              |
| `POST /disbursements`             | same                                    | Add a draw                              |
| `DELETE /disbursements/:id`       | same                                    | Remove a draw                           |
| `GET /signoff/:year`              | anyone with deal access                 | Sign-off state, blockers, history       |
| `POST /signoff/:year`             | Impact super admin / compliance manager, CDE admin | Sign off the data as it stands |
| `DELETE /signoff/:year`           | same as sign off                        | Withdraw the sign-off in force          |
| `POST /exports/:year`             | Impact (all roles), CDE admin/reviewer  | Generate the workbook (needs a current sign-off) |
| `GET /amis-ids/:year`             | anyone with deal access                 | AMIS IDs on file and recorded results   |
| `POST /amis-results/:year`        | Impact (all roles), CDE admin/reviewer  | Read AMIS's returned workbook (`?apply=1` to record) |
| `PUT /amis-ids/:year`             | same                                    | Enter or correct AMIS IDs by hand       |
| `GET /exports`                    | anyone with deal access                 | List generated workbooks                |
| `GET /exports/:exportId/download` | anyone with deal access                 | Download one                            |

QALICBs can read but not write. A blocked export returns `422` with
`{ error, blockers: string[] }`; the client's `ApiError.blockers` exposes the list.

## Sign-off

Before a workbook can be generated, a compliance officer signs off that year's TLR for the
deal. Logic: `server/src/lib/tlrSignOff.ts`. Records: `TlrSignOff`.

- **Who.** Impact super admin, Impact compliance manager, or the CDE's admin
  (`SIGN_OFF_ROLES`). Analysts and reviewers prepare and validate the data, and can still
  generate the workbook once it's signed off.
- **What is approved.** The exact workbook contents. At sign-off the server builds the
  workbook in memory and stores a SHA-256 fingerprint of every cell (`fingerprint()`).
  Comparing that fingerprint with a fresh build tells whether the data has changed since.
  This catches a change from any path (values, notes, disbursements, a catalog change) without
  each write route having to clear the sign-off. If a change is reverted, the sign-off matches
  again.
- **States.** `none`, `current` (the data matches) or `stale` (it has changed since
  sign-off).
- **Blocked while there are problems.** Sign-off is refused (422 with `blockers`) while the
  export would be blocked, while any validation error remains, or when there is no data.
  Warnings don't block; their count is shown and recorded in the audit event.
- **One sign-off in force at a time.** Signing off again supersedes the previous one, and
  withdrawing ends it. Both keep the row, with `withdrawnAt` and `withdrawnById` set, so
  the history stays.
- **Export.** `POST /exports/:year` returns 422 unless the sign-off is `current`. Each
  `ExportBatch` records the sign-off it was generated under (`tlrSignOffId`).
- **Where it shows.**
  - The deal's TLR data entry page, between the sheets and the upload file.
  - The AMIS Reporting tab: the "Sign off" step counts signed-off deals, and the project
    table has a Sign-off column. That state is computed per deal with data, by rebuilding
    its workbook in memory.

## Recording AMIS IDs after upload

After the workbook is uploaded, AMIS assigns each note a record number (`TLRP-00021987`,
in the note sheet's Project Number column) and fills in a Result for every row. Next year's
upload must carry the note's number, or AMIS creates a duplicate note. Draws have no such
identifier: the disbursement sheet's AMIS Number is the Allocation's, and the guidance says
Loan Source and Disbursement records can't be modified once submitted. Code: `server/src/lib/tlrAmisResults.ts` and `server/src/lib/xlsxRead.ts`.
UI: the "AMIS IDs" panel on the deal's TLR page.

### Where the identifiers are stored

The note's number belongs to the note, not to a year: `Qlici.amisProjectNumber`. The export
fills the note sheet's Project Number from that year's entered value if there is one,
otherwise from `Qlici.amisProjectNumber`.

### Reading the returned workbook

`POST /amis-results/:year` takes a multipart `file`. Without `?apply=1` it writes nothing
and returns a preview.

- **Recognising sheets.** By our sheet names, or otherwise by header overlap with the catalog
  (at least 60%). AMIS may rename the sheets.
- **Matching rows to this deal.** The file can hold every project the CDE filed, so rows for
  other projects are counted and ignored.
  - Project and address rows match by the deal's project number.
  - Note rows match by Originator Transaction ID. That's the value the export wrote: the
    entered transaction id, or else the QLICI code.
  - Disbursement rows only contribute their Result.
- **Dates.** Java date text (`Thu Mar 17 00:00:00 GMT 2022`), Excel date serials and ISO
  dates are all accepted.
- **Rows that can't be placed** are listed with the reason, e.g. a note row whose
  transaction id isn't on this deal.
- **Never overwrites.** An identifier that differs from the one already on file is shown as a
  conflict and isn't changed from a file. Correct it by hand if AMIS really renumbered the
  record.
- **The file is untrusted input.** The reader parses the zip itself, with no dependency,
  caps each inflated part at 50 MB, and the upload is limited to 15 MB.

### Entering IDs by hand

`PUT /amis-ids/:year` takes `{qlicis: [{id, amisProjectNumber}]}`. Use it to correct an
identifier, or when there's no returned file. Every note is checked to belong to the deal.

### Records

Each workbook import or hand entry adds a `TlrAmisFiling` (deal, year, source, file name,
row results, error count, IDs recorded). AMIS's row errors are taken from the latest
*workbook* filing, so a later hand entry doesn't hide them. The AMIS Reporting tab's
"Record AMIS IDs" step counts deals with a filing for the year against deals with a
workbook, and flags those AMIS rejected rows for.

### Sign-off isn't affected

The AMIS-assigned columns (note Project Number and Result) are left out of the sign-off
fingerprint. The draw's source type and Allocation AMIS Number are reported values, so a
change to either does make an approved TLR show as changed. Recording them after filing doesn't make an
approved TLR show as changed.

## The export

`buildTlrExport(dealId, year)` in `server/src/lib/tlrExport.ts` emits every catalog column
in catalog order, including the ones nobody filled in. A missing column is a different
failure from an empty one. The header row has been verified cell-for-cell against the
source workbook.

Deliberate behaviour:

- **Booleans follow each column's own convention** (`YES`/`NO` on the project sheet,
  `true`/`false` on disbursements), read from the catalog's `observed` values.
- **Identifiers are written as strings** so leading zeros survive.
- **The disbursement's Originator Transaction ID is read from the note**, falling back to
  the QLICI code, so the note and disbursement sheets always join.
- **Only the project number and "at least one QLICI" block generation.** A real TLR has
  legitimately empty columns.
- Each generated file is an `ExportBatch` (`exportType = amis_tlr_xlsx`) with one
  `ExportFieldLineage` row per non-empty cell.
- The workbook is written by `server/src/lib/xlsx.ts`, a small purpose-built writer
  (strings and numbers only, no styles or formulas). Its output has been opened in Excel.

### Open item: date format on upload

Dates are written exactly as they appear in the source workbook:
`Thu Mar 17 00:00:00 GMT 2022`. That workbook is a **download** from AMIS, so this is
evidence of AMIS's output format, not proof of what it accepts on upload. **It has not
been tested against a real AMIS import.** All formatting is isolated in `formatValue()` and
`formatAmisDate()`, so a correction is a one-place change. Test one real upload before
relying on this.

## The entry screen

`client/src/pages/shared/TlrEditor.tsx`. Routes: `/impact/deals/:dealId/tlr` and
`/cde/deals/:dealId/tlr`, with `?year=`.

- The form is rendered from the catalog returned by `GET /tlr`. No field is listed in the
  client.
- Unsaved edits are tracked by comparing the draft with what the server last returned.
  One **Save** writes every unsaved change on the page, whichever tab it was made on.
- Leaving with unsaved edits (another tab, another screen, a different year) is held by
  `useBlocker` with save / discard / keep-editing. This is why `main.tsx` uses a data
  router (`createBrowserRouter`): `useBlocker` does not exist under `<BrowserRouter>`.
- The reporting year comes from `useReportingYear()` in `ReportingYear.tsx`, shared with
  AMIS Readiness and the Multi-CDE Snapshot, and is carried across the deal's tabs.

## Relationship to the older "golden fields"

`server/src/lib/goldenFields.ts` still powers the 13-field **AMIS readiness** check and the
Multi-CDE snapshot. It is a readiness summary, not a filing, and is a different field set
from the TLR. The CSV it used to export has been removed. Only the download route for old
CSV batches remains, in `routes/amis.ts`.

## Carried from last year

The AMIS Reporting tab's "Carried from FY…" card checks what must carry over from last
year's TLR so AMIS updates its existing records instead of creating new ones. Code:
`server/src/lib/tlrCarried.ts`, returned as `carried` by `GET /api/compliance/amis`.

Only projects and notes with TLR values saved for the prior year are counted.
- **AMIS Project IDs matched:** this year's Project Number equals last year's.
- **AMIS note IDs on file:** each note has its AMIS record number (from "Record AMIS IDs").
- **Originator Transaction IDs unchanged:** compared on the value the export writes (the
  entered id, or else the QLICI code). If none is entered yet and the QLICI code would differ
  from last year, that's listed separately.
- **Actual jobs already reported:** projects with an actual-jobs figure last year. A different
  figure this year is listed, since AMIS doesn't allow those to be edited once reported.

A value not entered yet this year is shown as "not entered", not as a mismatch. These are
shown on the card only; they don't block sign-off or export.

## Field rules from the TLR guidance

Each field's rules come from Part II of the CDFI Fund's *NMTC TLR Reporting Instructions for AMIS* (May 2026, updated June 2026). `server/src/lib/tlrGuidance.ts` is generated from that PDF, with a page number for every field:

    pdftotext -layout NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf guide.txt
    node server/scripts/generate-tlr-guidance.mjs guide.txt

Fields are matched to the catalog by AMIS object and column letter. All 194 match. `server/src/lib/tlrGuidanceRules.ts` applies the rules.

**Errors.** Each stored value is checked against these rules, and any problem blocks sign-off:
- A value that isn't in a picklist. This applies only to the 25 lists the PDF lays out cleanly (`optionsCertain`); the other lists are shown as hints only.
- Text longer than the stated character limit.
- A wrong number format: "up to eight digits", numeric text, too many decimals, or outside a stated range.
- NA or Don't Know on a field that doesn't allow it.

**Warnings.** These appear once a deal has any TLR value:
- Mandatory fields that are blank, grouped per sheet and per note.
- Conditionally required fields that are blank, when their condition is met. The condition must be a plain "<field> = <values>" clause, or several joined by "and". 87 of the 102 conditional fields work this way (see Date-based rules).
  - The condition may name a field on the other sheet. A note-field clause is met if any note on the deal meets it.

**NA and Don't Know.** 22 YES/NO fields also allow NA, and one allows Don't Know. These answers are stored as text so they're never read as NO, and they're exported exactly as written.

**Shown on the form, not checked.** These stay as the guidance's own words under each field ("Guidance p.N", with a link to that page):
- conditions involving dates (the comparison symbol is lost in the PDF text);
- conditions with "not";
- Multi-CDE conditions;
- "one or more notes";
- the guidance's own typos, such as RERHCO.

**Field types.** Where the sample workbook led the catalog to the wrong type, the type the guidance states wins. That fix lives in `TYPE_FROM_GUIDANCE` in `generate-tlr-catalog.mjs`, so a regeneration keeps it:
- eight YES/NO(/NA) fields are boolean;
- Quantify Environmental Restoration/Sustainability Outcome is decimal.

"Numeric" identifiers stay text so leading zeros survive. These are ZIP, ZIP+4, FIPS, TIN, NAICS, CDE certification number and the project numbers. They are checked as digits only, except the note sheet's Project Number, which is AMIS's "TLRP-…" ID. Fiscal Year is a four-digit year ("Date Format yyyy", p.73).

**Date-based rules.** The guidance has to be extracted with `pdftotext -enc UTF-8`: the default encoding drops the ≥ in "Date Originated ≥ 10/01/2023" (and the ≤ and ≠ elsewhere). The generator turns ligatures and curly quotes back into plain text.
- **Date conditions.** "Date Originated > / ≥ / is after <date>" and "<field> is not NA" are now checked, and so is "Mandatory field for TLR Notes originated on or after 10/01/2023" (the fee and ownership fields). A project field's condition on Date Originated is met if any note on the deal meets it. In all, 87 of the 102 conditional fields are checked, plus 15 fields that are required by origination date.
- **36 months from origination.** Actual jobs and the 2023 outcome measures are reported "within 36 months of origination". The clock starts at the deal's earliest Date Originated. Blank and past the deadline at the reporting year end is an error. Due before next year's year end is a warning. Otherwise these fields stay quiet, even when their condition is met.
- **Other date rules.** Date Originated must be before today (p.51). Located in a Hot Zone must be NO or NA for a note originated after 12/31/2012 (p.119).
- **Not checked.** "Date Business Established must be >= Date Originated" (p.80) reads backwards: a business would normally exist before its loan. It's left as guidance text until confirmed.

`GET /api/deals/:dealId/tlr/issues/:year` returns a deal's issues. The workspace response carries `guidance` on each field and `guidanceSource`.

## Prefill from the Community Benefits Report

The TLR editor offers figures the QALICB has already given in its Community Benefits Report (CBR) for the same calendar year (`server/src/lib/tlrCbrPrefill.ts`). The CBR is Impact's own format, not a CDFI Fund one. So a figure is only offered where it meets the TLR field's definition in the guidance. Anything else stays blank rather than being approximated.

| TLR field | From the CBR | Guidance |
|---|---|---|
| Annual Gross Revenue (Reporting Period), Col AF | Project profile: annual gross revenue | "most recent 12-month period" |
| Estimated Annual Net Operating Income | Project profile: annual net operating income | "annual revenue less operating costs" |
| Actual FTE Jobs – Financed Businesses | FTEs of the QALICB's created and retained jobs | "permanent FTE jobs created or retained" |
| Actual FTE Construction Jobs | FTEs of construction jobs | "FTE construction jobs created" |
| Number of People Served by Community Goods or Services | People served, only when the CBR lists one service | "people served annually" |

Left out on purpose:
- **Annual Gross Revenue (Loan/Investment), Col AE.** It's at origination, not the CBR year.
- **Actual FTE Jobs – Tenant Businesses.** The CBR records tenant headcounts, not FTEs.
- **People served when the CBR lists several services.** One person can use more than one service, so the figures can't be added. The editor shows them for reference only.
- **Employers on CBR jobs.** The CBR job form doesn't record an employer, so every CBR job counts as the QALICB's own.

**How it works:**
- The editor shows a banner with the CBR's status, and a **Fill from CBR** button that fills the blank project fields.
- Each mapped field also shows the CBR figure with a **Use** link. Where a saved value differs from the CBR, it says "The CBR says …".
- Nothing is written until the CDE presses Save.
- A value saved from a suggestion is stored with `entry_method = import` and `value_json = {source: "cbr", cbrPeriodId}`. It shows a **From CBR** tag. The server only keeps that mark if the number still equals the CBR figure; otherwise it's an ordinary entry.
- The Actual Jobs fields carry a reminder that AMIS won't let them change once entered.

## Loan Status ACTIVE END

The guidance defines ACTIVE END as "Active but the financial note has reached the end of its seven-year compliance reporting period" (p.50). AMIS has no validation for it, so the platform checks it itself, as warnings:

- A note reported ACTIVE whose compliance period ended by December 31 of the TLR year should be ACTIVE END.
- A note reported ACTIVE END whose period hasn't ended yet should be ACTIVE.

The period end is seven years after the QEI of the Sub-CDE that made the note. The note is tied to the Sub-CDE through its CDE participation. If that Sub-CDE has more than one QEI, the latest one counts. Notes with no linked QEI aren't checked. "ACTIVE END" and `ACTIVEEND` are treated as the same code.

## Multi-CDE checks

A Multi-CDE Project is one project financed by several Allocatees. One Lead CDE creates the Multi-CDE Project record in AMIS, and AMIS assigns its number. Each participant then:
- links its TLR Project to that number;
- links its TLR Address to a Multi-CDE Address.

Once a TLR Project is linked, AMIS **replaces the TLR's key outcome fields** with the Lead's figures for the whole project. Those fields are Total Project Cost (and its public and private parts), jobs, square footage, housing units, community facility capacity, NAICS and Business Description – Primary. See TLR guidance pp.35–43 and the Multi-CDE Reporting Guidance (September 2024).

The platform can't see the AMIS record, so `server/src/lib/tlrMultiCde.ts` checks the set-up it does hold. These results appear under the **Multi-CDE** validation family.

| Check | Level |
|---|---|
| More than one CDE participates, but the deal isn't marked Multi-CDE. | warning |
| The deal is marked Multi-CDE, but it has one CDE or none. | warning |
| No Lead CDE is chosen (p.35). | warning |
| No Multi-CDE Project Number (pp.36–41). | error once the TLR is started; warning before that |
| No Multi-CDE Address linked (pp.42–43). | warning |
| The TLR is started on a Multi-CDE deal: a reminder that AMIS will overwrite the key outcomes, so enter totals for the whole project that match the Lead's record (p.42). | warning |

On Multi-CDE deals, the entry form marks each key outcome field.

### Cross-field rules (every deal)

These rules are in the same file and are stated for both TLR Projects and Multi-CDE Projects:
- **Total Project Cost (p.76).** It must be at least each of the following:
  - Public Sources;
  - Private Investment;
  - Other CDEs plus the notes' Original Loan/Investment Amounts;
  - the sum of all four.
- **Housing units (p.99).** Housing Units must be at least Affordable Housing Units, for Sale and for Rental.
- **Jobs (pp.90–93).** Enter either all three Projected Jobs fields or all three Actual Jobs fields. This is a warning.
- **Projected jobs (pp.90–91).** They can't change after the first year they're reported. This is a prior-year error.

**Not checked:**
- the 36-month deadline for Actual Jobs, since it depends on dates;
- the Key Outcomes Complete checkbox, which lives only in AMIS;
- the Collaborative Approach, which AMIS no longer supports.

## Known gaps

- No automated tests. Highest-value first tests: export headers equal the catalog; derived
  columns fill; a QLICI from another deal is rejected; blank clears a value.
- The AMIS response import has only been tested against workbooks built from the catalog's
  headers, not a real file returned by AMIS. Try it on a real one before relying on it.
- The catalog is the 2023 format. A new format means regenerating from a newer workbook
  and, if columns changed, adding a new `AmisMappingVersion` rather than editing this one.
- The seeded demo deals have one QLICI and no disbursements, so the note and disbursement
  paths are lightly exercised.
