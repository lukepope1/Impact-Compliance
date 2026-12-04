import { Router } from "express";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { requireDealAccess, requireRoleOnDealOrg } from "../middleware/auth";
import { EDITABLE_TLR_OBJECTS, EDITABLE_FIELD_BY_CODE, columnForDataType, PROJECT_NUMBER_FIELD } from "../lib/tlrScope";
import { buildTlrExport } from "../lib/tlrExport";
import { SIGN_OFF_ROLES, signOffStatus } from "../lib/tlrSignOff";
import multer from "multer";
import { previewAmisResults } from "../lib/tlrAmisResults";

const resultsUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
import { TLR_MAPPING_NAME, TLR_MAPPING_VERSION } from "../lib/tlrFieldCatalog";
import { storage, EVIDENCE_BUCKET } from "../lib/storage";
import { DONT_KNOW, GUIDANCE_SOURCE, NA, allowsDontKnow, allowsNa, formGuidance, guidanceFor } from "../lib/tlrGuidanceRules";
import { validateTlr } from "../lib/tlrValidation";
import { KEY_OUTCOME_FIELDS } from "../lib/tlrMultiCde";
import { cbrPrefill } from "../lib/tlrCbrPrefill";
import { QALICB_TLR_FIELD_SET } from "../lib/qalicbQuestions";

/** The QALICB's answers to its TLR questions for a year, keyed by field code. */
async function qalicbAnswers(dealId: string, year: number) {
  const facts = await prisma.qalicbFact.findMany({
    where: { dealId, year, scope: "", fieldCode: { in: [...QALICB_TLR_FIELD_SET] } },
    include: { answeredBy: { select: { firstName: true, lastName: true, email: true } } },
  });
  return facts.map((f) => ({
    id: f.id,
    fieldCode: f.fieldCode,
    value: f.value as string | number | boolean,
    answeredBy: f.answeredBy ? [f.answeredBy.firstName, f.answeredBy.lastName].filter(Boolean).join(" ") || f.answeredBy.email : null,
    answeredAt: f.updatedAt,
  }));
}

/** Whether a typed TLR value is the QALICB's answer. */
function sameAsAnswer(typed: unknown, answer: unknown) {
  if (typed instanceof Date) return typeof answer === "string" && typed.toISOString().slice(0, 10) === answer;
  return typed === answer;
}

export const tlrRouter = Router({ mergeParams: true });

/**
 * Entry for the Transaction Level Report a CDE files to AMIS each year.
 *
 * The field list is not written here. It comes from the catalog generated from a real AMIS
 * workbook (src/lib/tlrFieldCatalog.ts) and seeded into FieldDefinition, so all 205 fields
 * are driven by data rather than hand-coded — which is the whole reason the platform's
 * generic field machinery exists instead of another list like lib/goldenFields.ts.
 *
 * Both Impact and the CDE can write. A TLR is the CDE's filing and the CDE holds the loan
 * detail, but Impact does the compliance work on their behalf, so locking either one out
 * would leave the report unfillable by whoever is actually doing the work. QALICBs can
 * read but not write: several of these fields are the CDE's own assertions to the CDFI
 * Fund, not the QALICB's to report.
 */

// A TLR is filed per year, and figures like annual net operating income genuinely differ
// between filings, so values are stored against the reporting year rather than as one
// current state that each year's filing would overwrite.
const yearSchema = z.coerce.number().int().min(2000).max(2100);

function periodFor(year: number) {
  return { start: new Date(Date.UTC(year, 0, 1)), end: new Date(Date.UTC(year, 11, 31)) };
}

const WRITE_ROLES = [
  "impact_super_admin",
  "impact_compliance_manager",
  "impact_analyst",
  "cde_admin",
  "cde_reviewer",
] as const;

// The editable fields with what the May 2026 guidance says about each, computed once.
const OBJECTS_WITH_GUIDANCE = EDITABLE_TLR_OBJECTS.map((o) => ({
  ...o,
  fields: o.fields.map((f) => ({ ...f, guidance: formGuidance(f.fieldCode), keyOutcome: KEY_OUTCOME_FIELDS.has(f.fieldCode) })),
}));

/** This deal's validation issues for a year, for the editor to show beside each field. */
tlrRouter.get("/issues/:year", requireDealAccess, async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  res.json({ issues: await validateTlr([req.params.dealId], parsedYear.data) });
});

tlrRouter.get("/", requireDealAccess, async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.query.year ?? new Date().getUTCFullYear());
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const year = parsedYear.data;
  const { end } = periodFor(year);
  const dealId = req.params.dealId;

  const [qlicis, values, disbursements, dealRow] = await Promise.all([
    prisma.qlici.findMany({
      where: { dealId },
      orderBy: { qliciCode: "asc" },
      select: { id: true, qliciCode: true, qliciType: true, status: true },
    }),
    prisma.structuredValue.findMany({
      where: { dealId, reportingPeriodEnd: end },
      select: {
        qliciId: true,
        valueText: true,
        valueNumber: true,
        valueBoolean: true,
        valueDate: true,
        isDemo: true,
        valueJson: true,
        fieldDefinition: { select: { fieldCode: true } },
      },
    }),
    prisma.disbursement.findMany({
      where: { qlici: { dealId } },
      orderBy: [{ disbursementDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.deal.findUnique({ where: { id: dealId }, select: { isMultiCde: true } }),
  ]);
  const [cbr, qalicb] = await Promise.all([cbrPrefill(dealId, year), qalicbAnswers(dealId, year)]);

  res.json({
    year,
    objects: OBJECTS_WITH_GUIDANCE,
    guidanceSource: GUIDANCE_SOURCE,
    isMultiCde: dealRow?.isMultiCde ?? false,
    projectNumberField: PROJECT_NUMBER_FIELD,
    qlicis,
    cbrPrefill: cbr,
    qalicbAnswers: qalicb,
    disbursements: disbursements.map((d) => ({
      ...d,
      sourceAmount: d.sourceAmount === null ? null : Number(d.sourceAmount),
    })),
    values: values.map((v) => ({
      fieldCode: v.fieldDefinition.fieldCode,
      qliciId: v.qliciId,
      value:
        v.valueBoolean ??
        (v.valueDate ? v.valueDate.toISOString().slice(0, 10) : null) ??
        (v.valueNumber === null ? null : Number(v.valueNumber)) ??
        v.valueText,
      isDemo: v.isDemo,
      fromCbr: (v.valueJson as { source?: string } | null)?.source === "cbr",
      fromQalicb: (v.valueJson as { source?: string } | null)?.source === "qalicb",
    })),
  });
});

const putValuesSchema = z.object({
  year: yearSchema,
  values: z.array(
    z.object({
      fieldCode: z.string(),
      // null scopes the value to the deal (project and address fields); a QLICI id scopes
      // it to one note.
      qliciId: z.string().uuid().nullable(),
      // null clears the field. Blank and zero are different claims on a TLR, so an empty
      // box removes the row rather than storing a zero the CDE never asserted.
      value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
      // Applied from the QALICB's CBR suggestion. Kept only if it still equals the CBR figure.
      fromCbr: z.boolean().optional(),
      // Applied from the QALICB's answer. Kept only if it still equals that answer.
      fromQalicb: z.boolean().optional(),
    })
  ),
});

tlrRouter.put("/values", requireRoleOnDealOrg(...WRITE_ROLES), async (req, res) => {
  const parsed = putValuesSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { year, values } = parsed.data;
  const dealId = req.params.dealId;
  const { start, end } = periodFor(year);

  // A StructuredValue carries dealId as well as qliciId and nothing in the schema can stop
  // those two disagreeing, so confirm every referenced note actually belongs to this deal
  // before writing — otherwise a caller could attach values to another deal's note.
  const referenced = [...new Set(values.map((v) => v.qliciId).filter((id): id is string => id !== null))];
  if (referenced.length > 0) {
    const owned = await prisma.qlici.count({ where: { dealId, id: { in: referenced } } });
    if (owned !== referenced.length) return res.status(400).json({ error: "A QLICI does not belong to this deal" });
  }

  // Resolved in one query rather than per field: the editor saves a whole object at once,
  // which for the project sheet is 114 fields and would otherwise be 114 round trips.
  const definitions = await prisma.fieldDefinition.findMany({
    where: { version: 1, fieldCode: { in: [...new Set(values.map((v) => v.fieldCode))] } },
    select: { id: true, fieldCode: true },
  });
  const definitionByCode = new Map(definitions.map((d) => [d.fieldCode, d.id]));
  const cbr = values.some((v) => v.fromCbr) ? await cbrPrefill(dealId, year) : null;
  const answers = values.some((v) => v.fromQalicb) ? await qalicbAnswers(dealId, year) : [];
  const answerByField = new Map(answers.map((a) => [a.fieldCode, a]));
  const cbrValue = new Map((cbr?.suggestions ?? []).filter((s) => s.fillable && s.value !== null).map((s) => [s.fieldCode, s.value as number]));

  const prepared: { fieldDefinitionId: string; qliciId: string | null; data: Record<string, unknown> | null }[] = [];
  for (const v of values) {
    const spec = EDITABLE_FIELD_BY_CODE.get(v.fieldCode);
    if (!spec) return res.status(400).json({ error: `Unknown TLR field: ${v.fieldCode}` });
    if (spec.scope === "qlici" && v.qliciId === null) {
      return res.status(400).json({ error: `${v.fieldCode} is reported per note and needs a QLICI` });
    }
    if (spec.scope === "deal" && v.qliciId !== null) {
      return res.status(400).json({ error: `${v.fieldCode} is reported per deal, not per note` });
    }

    const definitionId = definitionByCode.get(v.fieldCode);
    if (!definitionId) return res.status(500).json({ error: `Field ${v.fieldCode} is not seeded` });

    if (v.value === null || v.value === "") {
      prepared.push({ fieldDefinitionId: definitionId, qliciId: v.qliciId, data: null });
      continue;
    }

    const column = columnForDataType(spec.dataType);
    let typed: unknown = v.value;
    if (column === "valueNumber") {
      typed = Number(v.value);
      if (!Number.isFinite(typed as number)) return res.status(400).json({ error: `${spec.amisFieldName} must be a number` });
    } else if (column === "valueBoolean" && (v.value === NA || v.value === DONT_KNOW)) {
      // A YES/NO field the guidance also allows NA (or Don't Know) on: kept as text so it
      // isn't mistaken for NO.
      const rule = guidanceFor(v.fieldCode);
      const allowed = rule && (v.value === NA ? allowsNa(rule) : allowsDontKnow(rule));
      if (!allowed) return res.status(400).json({ error: `${spec.amisFieldName} doesn't allow ${v.value}` });
      prepared.push({ fieldDefinitionId: definitionId, qliciId: v.qliciId, data: { valueText: v.value } });
      continue;
    } else if (column === "valueBoolean") {
      typed = v.value === true || v.value === "true";
    } else if (column === "valueDate") {
      typed = new Date(String(v.value));
      if (Number.isNaN((typed as Date).getTime())) return res.status(400).json({ error: `${spec.amisFieldName} must be a date` });
    } else {
      typed = String(v.value);
    }
    const fromCbr = v.fromCbr && v.qliciId === null && typeof typed === "number" && cbrValue.get(v.fieldCode) === typed;
    const fromQalicb = !fromCbr && v.fromQalicb && v.qliciId === null && answerByField.has(v.fieldCode) && sameAsAnswer(typed, answerByField.get(v.fieldCode)!.value);
    prepared.push({
      fieldDefinitionId: definitionId,
      qliciId: v.qliciId,
      data: fromCbr
        ? { [column]: typed, entryMethod: "import", valueJson: { source: "cbr", cbrPeriodId: cbr!.cbrPeriodId } }
        : fromQalicb
          ? { [column]: typed, entryMethod: "import", valueJson: { source: "qalicb", qalicbFactId: answerByField.get(v.fieldCode)!.id } }
          : { [column]: typed },
    });
  }

  // StructuredValue has no unique constraint across (deal, qlici, field, period) because
  // the model is built to keep superseded history, so one can't be added without breaking
  // that. The editor writes current state, so each field is replaced: delete then insert,
  // in a transaction so a field is never left with neither row nor value.
  await prisma.$transaction(async (tx) => {
    for (const p of prepared) {
      await tx.structuredValue.deleteMany({
        where: {
          dealId,
          qliciId: p.qliciId,
          fieldDefinitionId: p.fieldDefinitionId,
          reportingPeriodEnd: end,
        },
      });
      if (p.data === null) continue;
      await tx.structuredValue.create({
        data: {
          dealId,
          qliciId: p.qliciId,
          fieldDefinitionId: p.fieldDefinitionId,
          reportingPeriodStart: start,
          reportingPeriodEnd: end,
          enteredById: req.user!.id,
          entryMethod: "manual",
          ...p.data,
        },
      });
    }
  });

  await recordAuditEvent(req, {
    dealId,
    objectType: "tlr_value",
    action: "replace",
    afterData: { year, fieldsWritten: prepared.filter((p) => p.data !== null).length, fieldsCleared: prepared.filter((p) => p.data === null).length },
  });

  res.json({ ok: true, written: prepared.length });
});

const disbursementSchema = z.object({
  qliciId: z.string().uuid(),
  qeiName: z.string().trim().max(120).optional().nullable(),
  disbursementDate: z.string().optional().nullable(),
  sourceAmount: z.number().nonnegative().optional().nullable(),
  isRevolving: z.boolean().optional(),
  sourceType: z.enum(["qei", "rqi", "other"]).optional().nullable(),
  amisNumber: z.string().trim().max(120).optional().nullable(),
});

async function assertQliciOnDeal(dealId: string, qliciId: string) {
  return (await prisma.qlici.count({ where: { id: qliciId, dealId } })) === 1;
}

tlrRouter.post("/disbursements", requireRoleOnDealOrg(...WRITE_ROLES), async (req, res) => {
  const parsed = disbursementSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (!(await assertQliciOnDeal(req.params.dealId, parsed.data.qliciId))) {
    return res.status(400).json({ error: "That QLICI does not belong to this deal" });
  }

  const created = await prisma.disbursement.create({
    data: {
      qliciId: parsed.data.qliciId,
      qeiName: parsed.data.qeiName?.trim() || null,
      disbursementDate: parsed.data.disbursementDate ? new Date(parsed.data.disbursementDate) : null,
      sourceAmount: parsed.data.sourceAmount ?? null,
      isRevolving: parsed.data.isRevolving ?? false,
      // A draw naming a QEI is a QEI draw unless the caller says otherwise.
      sourceType: parsed.data.sourceType ?? (parsed.data.qeiName?.trim() ? "qei" : null),
      // Only an RQI draw carries the Allocation's AMIS Number.
      amisNumber: parsed.data.sourceType === "rqi" ? parsed.data.amisNumber?.trim() || null : null,
    },
  });

  await recordAuditEvent(req, {
    dealId: req.params.dealId,
    objectType: "disbursement",
    action: "create",
    afterData: { id: created.id, qeiName: created.qeiName, sourceAmount: created.sourceAmount?.toString() ?? null },
  });

  res.status(201).json({ ...created, sourceAmount: created.sourceAmount === null ? null : Number(created.sourceAmount) });
});

tlrRouter.delete("/disbursements/:id", requireRoleOnDealOrg(...WRITE_ROLES), async (req, res) => {
  // Scoped by deal in the delete itself, so an id from another deal deletes nothing rather
  // than being trusted because the caller had rights on some deal.
  const deleted = await prisma.disbursement.deleteMany({
    where: { id: req.params.id, qlici: { dealId: req.params.dealId } },
  });
  if (deleted.count === 0) return res.status(404).json({ error: "Disbursement not found on this deal" });

  await recordAuditEvent(req, {
    dealId: req.params.dealId,
    objectType: "disbursement",
    action: "delete",
    beforeData: { id: req.params.id },
  });

  res.json({ ok: true });
});

/**
 * Generates the four-sheet workbook for AMIS upload.
 *
 * Like the CSV export it sits beside, this produces a file a person files manually — it
 * never certifies or submits to AMIS on anyone's behalf. Every emitted cell is recorded in
 * export_field_lineage so "where did this number come from" stays answerable after the
 * fact.
 */
tlrRouter.post("/exports/:year", requireRoleOnDealOrg(...WRITE_ROLES), async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const year = parsedYear.data;
  const dealId = req.params.dealId;
  // ?format=xml: one Transmission for the CDFI Fund's NMTC TLR upload schema, checked
  // against it field by field. Otherwise the four-sheet workbook.
  const format = req.query.format === "xml" ? "xml" : "xlsx";

  const built = await buildTlrExport(dealId, year);
  const blockers = [...built.blockers, ...(format === "xml" ? built.xmlIssues.filter((i) => !(built.projectNumber === null && i.startsWith("Project · Project Number:"))) : [])];
  if (blockers.length > 0) {
    return res.status(422).json({ error: "Export blocked", blockers });
  }
  // The workbook is only generated from data a compliance officer has approved as it stands.
  const signOff = await signOffStatus(dealId, year, built);
  if (signOff.state !== "current") {
    return res.status(422).json({
      error: "Export blocked",
      blockers: [
        signOff.state === "none"
          ? `The ${year} TLR hasn't been signed off. A compliance officer signs off before the workbook is generated.`
          : `The ${year} TLR has changed since it was signed off on ${signOff.latest!.signedAt.toISOString().slice(0, 10)}. It needs signing off again.`,
      ],
    });
  }

  const mappingVersion = await prisma.amisMappingVersion.findFirst({
    where: { mappingName: TLR_MAPPING_NAME, versionCode: TLR_MAPPING_VERSION, transport: "manual_review_xlsx" },
  });
  if (!mappingVersion) return res.status(500).json({ error: "TLR mapping version is not seeded" });

  const fileBuffer = format === "xml" ? built.xml : built.buffer;
  const checksum = crypto.createHash("sha256").update(fileBuffer).digest("hex");
  const fileName = `TLR_${year}_${built.projectNumber ?? "project"}_${Date.now()}.${format}`;
  const key = `tlr-exports/${dealId}/${fileName}`;
  await storage.put(EVIDENCE_BUCKET, key, fileBuffer);

  // Lineage rows join through amis_field_mappings, so only cells with a mapping for this
  // version can be traced. They all should be — the same catalog produced both.
  const mappings = await prisma.amisFieldMapping.findMany({
    where: { mappingVersionId: mappingVersion.id },
    select: { id: true, amisObject: true, amisFieldName: true },
  });
  const mappingId = new Map(mappings.map((m) => [`${m.amisObject}::${m.amisFieldName}`, m.id]));

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.exportBatch.create({
      data: {
        dealId,
        mappingVersionId: mappingVersion.id,
        reportingPeriodEnd: new Date(Date.UTC(year, 11, 31)),
        exportType: format === "xml" ? "amis_xml" : "amis_tlr_xlsx",
        status: "ready",
        s3Bucket: EVIDENCE_BUCKET,
        s3ObjectKey: key,
        fileName,
        fileChecksum: checksum,
        validationResults: [],
        generatedById: req.user!.id,
        tlrSignOffId: signOff.latest!.id,
      },
    });

    const lineage = built.cells
      .map((c) => ({ id: mappingId.get(`${c.amisObject}::${c.amisFieldName}`), c }))
      .filter((r): r is { id: string; c: (typeof built.cells)[number] } => Boolean(r.id))
      .map((r) => ({
        exportBatchId: created.id,
        amisFieldMappingId: r.id,
        outputFieldName: r.c.amisFieldName,
        outputValue: r.c.value,
      }));
    if (lineage.length > 0) await tx.exportFieldLineage.createMany({ data: lineage });

    return created;
  });

  await recordAuditEvent(req, {
    dealId,
    objectType: "export_batch",
    objectId: batch.id,
    action: format === "xml" ? "generate_amis_tlr_xml" : "generate_amis_tlr_xlsx",
    afterData: { fileName, year, sheetRows: built.sheetRows, cells: built.cells.length },
  });

  res.status(201).json({ ...batch, sheetRows: built.sheetRows, cells: built.cells.length });
});

const userName = async (id: string | null | undefined) => {
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { firstName: true, lastName: true, email: true } });
  const name = [u?.firstName, u?.lastName].filter(Boolean).join(" ");
  return name || u?.email || null;
};

/** Sign-off state for a year: whether one is in force, whether the data still matches it, and what blocks one. */
tlrRouter.get("/signoff/:year", requireDealAccess, async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const s = await signOffStatus(req.params.dealId, parsedYear.data);
  const history = await prisma.tlrSignOff.findMany({
    where: { dealId: req.params.dealId, reportingYear: parsedYear.data },
    orderBy: { signedAt: "desc" },
    take: 10,
  });
  res.json({
    year: parsedYear.data,
    state: s.state,
    cellCount: s.cellCount,
    blockers: s.blockers,
    warnings: s.warnings,
    canSignOff: req.user!.memberships.some((m) => SIGN_OFF_ROLES.includes(m.roleCode)),
    latest: s.latest
      ? { id: s.latest.id, signedAt: s.latest.signedAt, signedBy: await userName(s.latest.signedById), note: s.latest.note, cellCount: s.latest.cellCount }
      : null,
    history: await Promise.all(
      history.map(async (h) => ({
        id: h.id,
        signedAt: h.signedAt,
        signedBy: await userName(h.signedById),
        note: h.note,
        withdrawnAt: h.withdrawnAt,
        withdrawnBy: await userName(h.withdrawnById),
      }))
    ),
  });
});

tlrRouter.post("/signoff/:year", requireRoleOnDealOrg(...SIGN_OFF_ROLES), async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const body = z.object({ note: z.string().trim().max(1000).optional().nullable() }).safeParse(req.body ?? {});
  if (!body.success) return res.status(400).json({ error: "Invalid note" });
  const year = parsedYear.data;
  const dealId = req.params.dealId;

  const s = await signOffStatus(dealId, year);
  if (s.blockers.length > 0) return res.status(422).json({ error: "Can't sign off yet", blockers: s.blockers });
  if (s.state === "current") return res.status(409).json({ error: `The ${year} TLR is already signed off as it stands.` });

  const created = await prisma.$transaction(async (tx) => {
    // One sign-off in force at a time: an out-of-date one is superseded, not left alongside.
    await tx.tlrSignOff.updateMany({ where: { dealId, reportingYear: year, withdrawnAt: null }, data: { withdrawnAt: new Date(), withdrawnById: req.user!.id } });
    return tx.tlrSignOff.create({
      data: { dealId, reportingYear: year, fingerprint: s.fingerprint, cellCount: s.cellCount, signedById: req.user!.id, note: body.data.note || null },
    });
  });
  await recordAuditEvent(req, { dealId, objectType: "tlr_sign_off", objectId: created.id, action: "sign_off", afterData: { year, cells: s.cellCount, warnings: s.warnings, note: created.note } });
  res.status(201).json({ id: created.id, signedAt: created.signedAt });
});

tlrRouter.delete("/signoff/:year", requireRoleOnDealOrg(...SIGN_OFF_ROLES), async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const dealId = req.params.dealId;
  const latest = await prisma.tlrSignOff.findFirst({ where: { dealId, reportingYear: parsedYear.data, withdrawnAt: null }, orderBy: { signedAt: "desc" } });
  if (!latest) return res.status(404).json({ error: "No sign-off in force for that year." });
  await prisma.tlrSignOff.update({ where: { id: latest.id }, data: { withdrawnAt: new Date(), withdrawnById: req.user!.id } });
  await recordAuditEvent(req, { dealId, objectType: "tlr_sign_off", objectId: latest.id, action: "withdraw_sign_off", afterData: { year: parsedYear.data } });
  res.json({ ok: true });
});

/**
 * The AMIS note identifiers on file for this deal and the latest results recorded for a year.
 * They live on the QLICI (not the year), so each later filing reuses them.
 */
tlrRouter.get("/amis-ids/:year", requireDealAccess, async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const dealId = req.params.dealId;
  const [qlicis, filings] = await Promise.all([
    prisma.qlici.findMany({ where: { dealId }, orderBy: { qliciCode: "asc" }, select: { id: true, qliciCode: true, amisProjectNumber: true } }),
    prisma.tlrAmisFiling.findMany({ where: { dealId, reportingYear: parsedYear.data }, orderBy: { recordedAt: "desc" }, take: 5 }),
  ]);
  res.json({
    qlicis,
    filings: await Promise.all(filings.map(async (f) => ({ ...f, recordedBy: await userName(f.recordedById) }))),
  });
});

/**
 * Read the workbook AMIS returned. Without ?apply=1 nothing is written: the caller gets the
 * proposed identifiers, per-row results and anything that couldn't be placed. With ?apply=1
 * new identifiers are written; a different identifier already on file is never overwritten
 * from a file (change it by hand if AMIS really renumbered it).
 */
tlrRouter.post("/amis-results/:year", requireRoleOnDealOrg(...WRITE_ROLES), resultsUpload.single("file"), async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  if (!req.file) return res.status(400).json({ error: "Attach the workbook AMIS returned." });
  const dealId = req.params.dealId;
  let preview;
  try {
    preview = await previewAmisResults(dealId, parsedYear.data, req.file.buffer, req.file.originalname ?? null);
  } catch (e) {
    return res.status(400).json({ error: (e as Error).message || "That file couldn't be read as an .xlsx workbook." });
  }
  if (req.query.apply !== "1") return res.json({ applied: false, ...preview });

  const newNotes = preview.notes.filter((n) => n.change === "new");
  if (preview.results.length === 0 && newNotes.length === 0) {
    return res.status(422).json({ error: "Nothing in that file belongs to this deal.", blockers: [`Rows for other projects: ${preview.otherProjectRows}.`] });
  }
  const filing = await prisma.$transaction(async (tx) => {
    for (const n of newNotes) await tx.qlici.update({ where: { id: n.qliciId }, data: { amisProjectNumber: n.tlrpNumber } });
    return tx.tlrAmisFiling.create({
      data: {
        dealId,
        reportingYear: parsedYear.data,
        source: "workbook",
        fileName: preview.fileName,
        results: preview.results as unknown as object,
        errorCount: preview.results.filter((r) => !r.ok).length,
        idsRecorded: newNotes.length,
        recordedById: req.user!.id,
      },
    });
  });
  await recordAuditEvent(req, {
    dealId,
    objectType: "tlr_amis_filing",
    objectId: filing.id,
    action: "record_amis_results",
    afterData: { year: parsedYear.data, fileName: preview.fileName, notes: newNotes.map((n) => [n.qliciCode, n.tlrpNumber]), errors: filing.errorCount, conflicts: preview.notes.filter((x) => x.change === "conflict").length },
  });
  res.json({ applied: true, filingId: filing.id, ...preview });
});

const manualIdsSchema = z.object({
  qlicis: z.array(z.object({ id: z.string().uuid(), amisProjectNumber: z.string().trim().max(40).nullable() })).default([]),
});

/** Enter or correct identifiers by hand, e.g. copied from AMIS's screens when there is no returned file. */
tlrRouter.put("/amis-ids/:year", requireRoleOnDealOrg(...WRITE_ROLES), async (req, res) => {
  const parsedYear = yearSchema.safeParse(req.params.year);
  if (!parsedYear.success) return res.status(400).json({ error: "Invalid year" });
  const parsed = manualIdsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const dealId = req.params.dealId;
  const qIds = parsed.data.qlicis.map((q) => q.id);
  const ownedQ = await prisma.qlici.findMany({ where: { dealId, id: { in: qIds } }, select: { id: true, amisProjectNumber: true } });
  if (ownedQ.length !== qIds.length) return res.status(400).json({ error: "A note doesn't belong to this deal." });

  const changedQ = parsed.data.qlicis.filter((q) => (q.amisProjectNumber || null) !== (ownedQ.find((o) => o.id === q.id)!.amisProjectNumber ?? null));
  if (changedQ.length === 0) return res.json({ ok: true, changed: 0 });
  await prisma.$transaction(async (tx) => {
    for (const q of changedQ) await tx.qlici.update({ where: { id: q.id }, data: { amisProjectNumber: q.amisProjectNumber || null } });
    await tx.tlrAmisFiling.create({
      data: { dealId, reportingYear: parsedYear.data, source: "manual", idsRecorded: changedQ.length, recordedById: req.user!.id },
    });
  });
  await recordAuditEvent(req, {
    dealId,
    objectType: "tlr_amis_ids",
    action: "record_amis_ids_manually",
    beforeData: { qlicis: ownedQ },
    afterData: { year: parsedYear.data, qlicis: changedQ },
  });
  res.json({ ok: true, changed: changedQ.length });
});

tlrRouter.get("/exports", requireDealAccess, async (req, res) => {
  const exports = await prisma.exportBatch.findMany({
    where: { dealId: req.params.dealId, exportType: { in: ["amis_tlr_xlsx", "amis_xml"] } },
    orderBy: { generatedAt: "desc" },
  });
  res.json(exports);
});

tlrRouter.get("/exports/:exportId/download", requireDealAccess, async (req, res) => {
  const batch = await prisma.exportBatch.findFirst({
    where: { id: req.params.exportId, dealId: req.params.dealId, exportType: { in: ["amis_tlr_xlsx", "amis_xml"] } },
  });
  if (!batch || !batch.s3ObjectKey) return res.status(404).json({ error: "Export not found" });

  const data = await storage.get(batch.s3Bucket!, batch.s3ObjectKey);
  if (batch.status === "ready") {
    await prisma.exportBatch.update({ where: { id: batch.id }, data: { status: "downloaded" } });
  }
  res.setHeader("Content-Type", batch.exportType === "amis_xml" ? "application/xml" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${batch.fileName}"`);
  res.send(data);
});
