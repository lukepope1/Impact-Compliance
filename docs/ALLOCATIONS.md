# Allocations, sub-CDEs and QEIs — developer guide

The CDE-level structure behind the Compliance area's **Allocations & QEIs** tab, the
commitment and substantially-all tiles on the Overview, and the allocation and sub-CDE
deadlines on the Calendar.

## Model (`server/prisma/schema.prisma`)

| Model | What it is |
|---|---|
| `Allocation` | An NMTC award to an allocatee CDE, per round (`CY2022`). Unique per CDE and round. |
| `AllocationCommitment` | A target from the Allocation Agreement, as a percent of QLICI dollars. |
| `SubCde` | A sub-CDE under an allocation, numbered by the CDE (`22-01`). |
| `Qei` | A QEI into a sub-CDE. `isPlanned` until it closes. |
| `SubstantiallyAllTest` | A recorded six-monthly test result. |
| `QliciPayment` | The QLICI payment ledger (principal and interest). |
| `SubCdeChecklistItem` | A hand-tracked step of the pre-QEI checklist. |

**A sub-CDE is its own record**, linked one-to-one to a deal's `CdeParticipation`, rather
than a field on the participation. A planned sub-CDE exists before its project does.
The link is only allowed to a participation held by the allocation's own CDE.

**Test results are stored, not recomputed.** A later repayment must not rewrite a test that
already passed. Missing test dates are listed so they can be recorded from current data.

## Calculations (`server/src/lib/allocationMetrics.ts`)

Pure functions, so they can be unit-tested without a database.

- **Credits:** 39% of each QEI over seven years: 5% on the QEI date and the next two
  anniversaries, then 6% on the next four.
- **Compliance year:** counted from the sub-CDE's first closed QEI.
- **Substantially all:** QLICIs outstanding (original principal less principal repaid) ÷
  closed QEI amount, against an 85% threshold.
- **Commitments:** QLICI-dollar weighted, from each deal's most recent TLR flags.
  `COMMITMENT_DEFINITION` lists which flags count for each commitment. **That mapping is a
  policy choice; review it against the Allocation Agreement wording.** A deal with none of
  a commitment's flags entered counts as unknown, not as a no.
- **Reinvestment:** principal repaid opens a 12-month window, except in year 7.

## Checklist before a planned QEI closes

`qeiChecklist()` in `allocationMetrics.ts` builds six steps for a sub-CDE with a planned
QEI, and keeps showing them after closing until Form 8874-A is sent.

| Step | Done when | Due |
|---|---|---|
| Form the entity | Ticked off (`SubCdeChecklistItem`) | By the QEI date |
| CDE certification | `SubCde.certificationDate` is set | By the QEI date |
| Sub-allocation from the allocatee | Ticked off (`SubCdeChecklistItem`) | By the QEI date |
| Match to a project | `SubCde.cdeParticipationId` is set | By the QEI date |
| QEI and QLICI closing | The QEI's `isPlanned` is false | By the QEI date |
| Form 8874-A to the investor | `Qei.form8874aSentAt` is set | 60 days after the QEI |

Only the two hand-tracked steps can be ticked through the checklist endpoint. The other four
are completed by updating their record, so the checklist can't disagree with it.

Closing a planned QEI (`POST /qeis/:id/close`) is refused, with a `blockers` list, until the
sub-CDE is certified and matched to a project, and if the QEI date is before certification.

`plannedCommitmentGuidance()` adds, for each commitment behind target, how much of the
planned deal's QLICI needs to qualify. The QLICI is estimated from the planned QEI at the
allocation's current QLICI-to-QEI ratio (95% when nothing has closed). If even a fully
qualifying project can't close the gap, it says so.

## API (`server/src/routes/allocations.ts`, mounted at `/api/allocations`)

Access is by organization, not by deal. A CDE reads and writes its own allocations (both
`cde_admin` and `cde_reviewer`). Impact staff read all; Impact's two admin roles can write.
QALICBs have no access.

| Method and path | Purpose |
|---|---|
| `GET /` | Allocations visible to the user, with every calculation above |
| `GET /:id` | One allocation |
| `POST /`, `PATCH /:id` | Create or edit an allocation |
| `PUT /:id/commitments` | Set targets; `null` removes one; an omitted `sourceNote` is kept |
| `GET /:id/linkable-deals` | The CDE's participations not yet linked to a sub-CDE |
| `POST /:id/sub-cdes`, `PATCH /sub-cdes/:id` | Create or edit a sub-CDE |
| `POST /sub-cdes/:id/qeis`, `PATCH /qeis/:id` | Add or edit a QEI (closing the first activates a planned sub-CDE) |
| `POST /sub-cdes/:id/tests` | Record a test for a date from current records |
| `POST /qlici-payments` | Add a payment; refuses repaying more than the original principal |
| `PUT /sub-cdes/:id/checklist/:step` | Tick off or reopen `form_entity` or `sub_allocation` |
| `POST /qeis/:id/close` | Close a planned QEI with its actual date and amount |

`/api/compliance/calendar` also returns allocation-derived deadlines: credit dates, test
dates, reinvestment deadlines, Form 8874-A (60 days after a QEI) and planned QEIs.

## Demo data (`server/prisma/demoAllocations.ts`)

Seeds one invented CY2022 allocation for the demo CDE, a sub-CDE and QEI per demo deal, a
planned sub-CDE, commitment targets and flags, recorded tests and one prepayment. It runs
on both seed paths and **no-ops once any allocation exists**, so it never touches real
records.

## Not built yet

- Deleting allocations, sub-CDEs, QEIs or payments (only create and edit).
- CDE-level obligations (advisory board, audit, annual report), so the calendar's CDE
  level stays disabled.
- Linking reinvestment to marketplace projects.
- The Institution Level Report.
