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

### Dates

Dates are written `MM/DD/YYYY`, the format the CDFI Fund’s NMTC upload templates give for
every DATE column. (AMIS’s own downloads write Java Date text, `Thu Mar 17 00:00:00 GMT 2022`;
that is its output format, and `tlrAmisResults.ts` still reads it when importing AMIS’s results.)

## Official upload templates and the XML export

`server/reference/amis-nmtc-templates/` holds the CDFI Fund’s NMTC TLR upload templates as
published: the four “New” CSV templates (project, note, address, loan source and
disbursements), the two “Update” templates, and `NMTC_TLR_Xml_Schema.xsd`. The CDFI Program
templates were left out; the platform is NMTC only.

**How the catalog compares.** Every catalog field maps to the templates except three that
aren’t part of an upload: AMIS’s own `Result` column (on three objects) and `Sub-CDE` on
notes. The schema’s one extra attribute, `AMISAddressID`, is optional and assigned by AMIS.
`schemaCoverage()` in `server/src/lib/amisNmtcSchema.ts` reports this.

**XML export.** `POST /deals/:dealId/tlr/exports/:year?format=xml` (the “Generate AMIS XML”
button in the AMIS center) writes one `Transmission`: the project, its notes with their
disbursements, and its address (`server/src/lib/tlrXml.ts`). Before writing, every value is
checked against the schema, which is read from the XSD at start-up (`amisNmtcSchema.ts`):

- required attributes present;
- picklist values are AMIS options, written in the schema’s own spelling (`YES` here,
  `Yes` there; Don’t Know becomes `DK` where that is the option);
- numbers fit the schema’s digits and decimal places; dates are `YYYY-MM-DD`;
- text fits the maximum length.

Anything that fails is a blocker, listed by object and field, so a file is only produced if
it would pass. The same sign-off rule as the workbook applies. Each file is an
`ExportBatch` with `exportType = amis_xml` and the same lineage rows.

Tested: a fully populated set of records validates against the XSD with no errors (.NET
`XmlReader` schema validation), and on a sparse demo deal the validator’s 45 errors are
exactly the 45 missing required fields the app lists. **Not yet tested by uploading to AMIS.**

**The published XSD has a defect.** `JobQualityMeasure` and `JobAccessibilityMeasure` each
have an `<xs:restriction>` with no base type, so strict validators refuse to load the schema.
Validating needs a copy with `base="xs:string"` added to those two. The copy in the
reference folder is left exactly as published.

## Known gaps

- No automated tests. Highest-value first tests: export headers equal the catalog; derived
  columns fill; a QLICI from another deal is rejected; blank clears a value.
- The AMIS response import has only been tested against workbooks built from the catalog's
  headers, not a real file returned by AMIS. Try it on a real one before relying on it.
- The catalog is the 2023 format. A new format means regenerating from a newer workbook
  and, if columns changed, adding a new `AmisMappingVersion` rather than editing this one.
- The seeded demo deals have one QLICI and no disbursements, so the note and disbursement
  paths are lightly exercised.
