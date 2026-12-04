// Real auth: a JWT issued by POST /api/auth/login (see server/src/routes/auth.ts),
// carried as a Bearer token. Persisted to localStorage so a refresh doesn't log the user
// out; cleared on 401 so a stale/expired token doesn't loop forever. AuthContext.tsx owns
// the higher-level login/logout flow and current-user state — this module only owns the
// token string and attaching it to every request.
const TOKEN_STORAGE_KEY = "nmtc_auth_token";
let AUTH_TOKEN: string | null = typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;

export function setAuthToken(token: string | null) {
  AUTH_TOKEN = token;
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function getAuthToken() {
  return AUTH_TOKEN;
}

/** Fired when a request comes back 401 so the app can redirect to /login. AuthContext subscribes to this. */
type UnauthorizedListener = () => void;
let onUnauthorized: UnauthorizedListener | null = null;
export function setUnauthorizedHandler(handler: UnauthorizedListener | null) {
  onUnauthorized = handler;
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  return AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}`, ...extra } : { ...extra };
}

/**
 * An error response, with the response body kept rather than flattened to a string.
 *
 * Some routes explain a refusal in fields beside `error` — the TLR export answers a 422
 * with a `blockers` list naming exactly what to fix. Throwing only the message discarded
 * that, leaving the user with "Export blocked" and no way to learn why.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly body: Record<string, unknown>;

  constructor(message: string, status: number, body: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }

  /** Reasons an action was refused, when the route supplies them. */
  get blockers(): string[] {
    const raw = this.body.blockers;
    return Array.isArray(raw) ? raw.filter((b): b is string => typeof b === "string") : [];
  }
}

/**
 * Most routes send `{ error: "Some sentence" }`. Stringifying that wrapped it in literal
 * quote marks — users saw `"Insufficient role"` on screen, quotes and all. A plain string
 * passes through; only structured errors (Zod's field map) are serialized, since there is
 * no better single-line rendering for those.
 */
async function apiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const message =
    typeof body.error === "string"
      ? body.error
      : body.error
        ? JSON.stringify(body.error)
        : `Request failed: ${res.status}`;
  return new ApiError(message, res.status, body);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...init?.headers,
    },
  });
  if (res.status === 401) {
    setAuthToken(null);
    onUnauthorized?.();
  }
  if (!res.ok) throw await apiError(res);
  return res.json();
}

export interface Deal {
  id: string;
  dealCode: string;
  legalName: string;
  projectName: string | null;
  status: string;
  isMultiCde: boolean;
  closingDate: string | null;
  complianceEndDate: string | null;
  multiCdeProjectNumber: string | null;
  updatedAt: string;
}

export interface DealParty {
  id: string;
  legalName: string;
  partyRole: string;
  isReportingParty: boolean;
  organizationId: string | null;
}

export interface Organization {
  id: string;
  legalName: string;
  displayName?: string | null;
  organizationType: string;
  fiscalYearEndMonth?: number;
  fiscalYearEndDay?: number;
}

export interface OrganizationMember {
  membershipId: string;
  roleCode: string;
  membershipStatus: string;
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  userStatus: "invited" | "active" | "disabled";
  lastLoginAt: string | null;
  invite: { sentAt: string; expiresAt: string; accepted: boolean; revoked: boolean } | null;
}

export interface OrganizationMembers {
  organization: Organization & { fiscalYearEndMonth: number; fiscalYearEndDay: number };
  allowedRoles: string[];
  members: OrganizationMember[];
}

export interface InviteResult {
  userId?: string;
  addedExistingUser?: boolean;
  inviteUrl?: string;
  expiresAt?: string;
  emailStatus?: "sent" | "failed";
}

export interface ResetInfo {
  email: string;
  firstName: string | null;
  minPasswordLength: number;
}

export interface PasswordResetResult {
  resetUrl: string;
  expiresAt: string;
  emailStatus: "sent" | "failed";
}

export interface InviteInfo {
  email: string;
  firstName: string | null;
  organizations: string[];
  minPasswordLength: number;
}

export interface CdeParticipation {
  id: string;
  subCdeName: string | null;
  allocationControlNumber: string | null;
  qeiAmount: string | null;
  allocationAmount: string | null;
  isLeadCde: boolean;
  cdeOrganization: Organization;
}

export interface ProjectAddress {
  id: string;
  addressType: string;
  address1: string;
  address2: string | null;
  city: string;
  stateCode: string;
  postalCode: string;
  postalCodePlus4: string | null;
  county: string | null;
  censusTract: string | null;
}

export interface QliciRow {
  id: string;
  qliciCode: string;
  qliciType: string;
  noteClass: string | null;
  originalPrincipal: string | null;
  currentPrincipal: string | null;
  interestRate: string | null;
  status: string;
  cdeParticipation: { cdeOrganizationId: string; subCdeName: string | null };
}

export interface RequirementSource {
  id: string;
  sourceDocumentName: string;
  /** The uploaded document this citation points to. Null if none, or if the user can't open it. */
  sourceDocument?: { id: string; title: string; documentType: string } | null;
  pageReference?: string | null;
  sectionReference: string | null;
  sourceExcerpt: string | null;
  sourcePriority: number;
}

export interface RequirementDefinition {
  id: string;
  requirementCode: string;
  version: number;
  title: string;
  category: string;
  cadence: string;
  severity: string;
  status: string;
  conflictStatus: string;
  conflictResolutionNote: string | null;
  dueRule: Record<string, unknown>;
  sources: RequirementSource[];
}

export interface DocumentVersionSummary {
  id: string;
  versionNumber: number;
  fileName: string;
  fileSizeBytes: string | number | null;
  sha256Checksum: string;
  malwareScanStatus: string;
  uploadedAt: string;
  supersededAt: string | null;
}

export interface DocumentSummary {
  id: string;
  documentType: string;
  title: string;
  shareScope: string;
  ownerOrganizationId?: string | null;
  status: string;
  currentVersion: number;
  reportingPeriodStart: string | null;
  reportingPeriodEnd: string | null;
  createdAt: string;
  versions: DocumentVersionSummary[];
  legalEntityParty: { legalName: string; partyRole: string } | null;
}

export interface AuditEventRow {
  id: string;
  occurredAt: string;
  objectType: string;
  objectId: string | null;
  action: string;
  actorUser: { email: string } | null;
  actorOrganization: { legalName: string } | null;
}

async function requestForm<T>(path: string, form: FormData): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  if (res.status === 401) {
    setAuthToken(null);
    onUnauthorized?.();
  }
  if (!res.ok) throw await apiError(res);
  return res.json();
}

/**
 * Pulls a file down through fetch rather than a plain link, because these endpoints need
 * the auth header and a bare <a href> can't carry one.
 */
async function downloadFile(path: string, fileName: string) {
  const res = await fetch(`/api${path}`, { headers: authHeaders() });
  if (res.status === 401) {
    setAuthToken(null);
    onUnauthorized?.();
  }
  if (!res.ok) throw await apiError(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export interface RequirementInstance {
  id: string;
  reportingPeriodStart: string | null;
  reportingPeriodEnd: string | null;
  dueDate: string | null;
  status: string;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
  requirementDefinition: { title: string; category: string; severity: string };
  responsibleParty: { legalName: string; partyRole: string } | null;
}

export interface SubmissionDocumentLink {
  documentId: string;
  evidenceRole: string | null;
  document: DocumentSummary;
}

export interface Submission {
  id: string;
  submissionVersion: number;
  status: string;
  attestationText: string | null;
  attestedAt: string | null;
  submittedAt: string | null;
  responseNote: string | null;
  documents: SubmissionDocumentLink[];
}

export interface RequirementInstanceDetail extends RequirementInstance {
  requirementDefinition: RequirementDefinition & { evidenceSchema: { requiredDocumentTypes?: string[]; questionsPage?: boolean } };
  submissions: Submission[];
}

export interface Review {
  id: string;
  reviewStage: string;
  decision: string;
  decisionNote: string | null;
  decidedAt: string;
  reviewerUser?: { email: string };
  reviewingOrganizationName?: string | null;
}

export interface CommentRow {
  id: string;
  body: string;
  visibility: string;
  createdAt: string;
  authorUser: { email: string; firstName: string | null; lastName: string | null };
  authorOrganization: { legalName: string };
}

export interface MessageRow {
  id: string;
  visibility: string;
  subject: string | null;
  body: string;
  dueDate: string | null;
  slaDays: number | null;
  status: string;
  createdAt: string;
  fromUser: { email: string; firstName: string | null; lastName: string | null };
  fromOrganization: { legalName: string };
  requirementInstance: { id: string; requirementDefinition: { title: string } } | null;
  replies: MessageRow[];
}

export interface IssueNoteRow {
  id: string;
  body: string;
  visibility: "org_private" | "deal_shared";
  createdAt: string;
  authorUser: { email: string };
  authorOrganization: { legalName: string };
}

export interface IssueRow {
  id: string;
  issueType: string;
  severity: string;
  title: string;
  description: string | null;
  status: string;
  dueDate: string | null;
  resolution: string | null;
  assignedToOrganization: { legalName: string } | null;
  requirementInstance: { id: string; dueDate: string | null; requirementDefinition: { title: string } } | null;
}

export interface JobRecordRow {
  id: string;
  jobTitle: string;
  fteCount: string;
  jobStatus: string | null;
  hourlyWage: string | null;
  accessibleToLicLip: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantOccupantRow {
  id: string;
  organizationName: string;
  organizationType: string | null;
  purposeGoodsServices: string | null;
  squareFeet: string | null;
  currentEmployees: string | null;
  createdAt: string;
}

export interface BenefitRecordRow {
  id: string;
  employeeClass: string;
  benefitCode: string;
  isOffered: boolean | null;
  percentReceiving: string | null;
}

export interface ServiceOutcomeRow {
  id: string;
  serviceType: string | null;
  serviceName: string;
  description: string | null;
  unitCount: string | null;
  peopleServedBaseline: string | null;
  peopleServedCurrent: string | null;
  percentLowIncome: string | null;
  outcomeNarrative: string | null;
  createdAt: string;
}

export interface CbrPeriod {
  id: string;
  calendarYear: number;
  status: string;
  projectProfile: {
    annualGrossRevenue: string | null;
    annualNetOperatingIncome: string | null;
    projectDescription: string | null;
    butForStatement: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
  jobRecords: JobRecordRow[];
  tenantOccupants: TenantOccupantRow[];
  benefitRecords: BenefitRecordRow[];
  serviceOutcomes: ServiceOutcomeRow[];
}

export interface ImpactTargetRow {
  id: string;
  metric: string;
  committedValue: string;
  sourceNote: string | null;
}

export type TlrDataType = "text" | "integer" | "decimal" | "currency" | "percent" | "boolean" | "date";

export interface TlrFieldSpec {
  fieldCode: string;
  amisFieldName: string;
  dataType: TlrDataType;
  sortOrder: number;
  /** Real values from a filed TLR, shown as a hint beside fields whose meaning isn't obvious. */
  observed: string[];
  /** What the CDFI Fund's TLR guidance (May 2026) says about this field, with its page. */
  guidance: TlrFieldGuidance | null;
  /** On a linked Multi-CDE project, AMIS overwrites this field with the Lead CDE's project-wide figure. */
  keyOutcome: boolean;
}

export interface TlrFieldGuidance {
  label: string;
  page: number | null;
  mandatory: boolean;
  format: string | null;
  conditions: string[];
  validations: string[];
  /** The values AMIS accepts, where the guidance lists them cleanly. */
  options: string[];
  /** Codes read from a list whose layout didn't pair cleanly: shown as hints only. */
  advisoryOptions: string[];
  multiSelect: boolean;
  allowsNa: boolean;
  allowsDontKnow: boolean;
  callouts: string[];
  /** The conditions the platform checks, in readable form. */
  checkedConditions: string[];
}

export interface TlrObjectSpec {
  amisObject: string;
  /** "deal" fields are reported once per project; "qlici" fields once per note. */
  scope: "deal" | "qlici";
  fields: TlrFieldSpec[];
}

export interface TlrDisbursementRow {
  id: string;
  qliciId: string;
  qeiName: string | null;
  disbursementDate: string | null;
  sourceAmount: number | null;
  isRevolving: boolean;
  /** Loan Source Type, exported as "Record Type of New Record". */
  sourceType: "qei" | "rqi" | "other" | null;
  /** The Allocation's AMIS Number; only for an RQI draw. */
  amisNumber: string | null;
}

export interface TlrWorkspace {
  year: number;
  guidanceSource: { title: string; url: string };
  isMultiCde: boolean;
  objects: TlrObjectSpec[];
  /** The field code carrying the deal's project number, entered once and written to three columns. */
  projectNumberField: string;
  qlicis: { id: string; qliciCode: string; qliciType: string; status: string }[];
  disbursements: TlrDisbursementRow[];
  /** isDemo: invented demo data from a seeder, shown with a Demo tag until someone saves a real answer. */
  values: { fieldCode: string; qliciId: string | null; value: string | number | boolean | null; isDemo: boolean; fromCbr: boolean; fromQalicb: boolean }[];
  /** The QALICB's answers to its TLR questions for this year. */
  qalicbAnswers: { id: string; fieldCode: string; value: string | number | boolean; answeredBy: string | null; answeredAt: string }[];
  /** Figures from the QALICB's CBR for the same year that fill TLR project fields. Null: no CBR that year. */
  cbrPrefill: {
    cbrPeriodId: string;
    calendarYear: number;
    status: string;
    suggestions: { fieldCode: string; value: number | null; fillable: boolean; basis: string; note: string | null; page: number | null }[];
  } | null;
}

export type ComplianceReportStatus = "overdue" | "drafting" | "submitted" | "in_review" | "approved" | "exported" | "none";

export interface ComplianceProject {
  id: string;
  dealCode: string;
  name: string;
  legalName: string;
  location: string | null;
  closingDate: string | null;
  complianceStart: string | null;
  complianceEnd: string | null;
  complianceYear: number | null;
  complianceComplete: boolean;
  qliciTotal: number;
  qliciOutstanding: number;
  noteCount: number;
  reportStatus: ComplianceReportStatus;
  tlrStarted: boolean;
  openIssues: number;
  awaitingImpactReview: number;
  awaitingCdeReview: number;
  overdueCount: number;
  nextItem: { title: string; dueDate: string; overdue: boolean; instanceId: string } | null;
  exitsWithin12Months: boolean;
}

export interface ComplianceEvent {
  id: string;
  kind: "requirement" | "issue" | "compliance_end" | "allocation" | "obligation";
  level: "project" | "sub_cde" | "allocation" | "cde";
  date: string;
  title: string;
  dealId: string | null;
  dealName: string;
  status: "complete" | "overdue" | "due";
  owner: string | null;
  rule: { cadence: string; category: string; dueRule: Record<string, unknown> } | null;
  instanceId: string | null;
  /** Set on CDE obligation occurrences, so the calendar can mark one done in place. */
  obligationId?: string;
  periodEnd?: string;
}

export type ChecklistCell = "verified" | "awaiting_review" | "missing" | "not_due" | "not_required";

export interface ComplianceDocuments {
  year: number;
  columns: string[];
  rows: { id: string; dealCode: string; name: string; documentCount: number; cells: Record<string, ChecklistCell> }[];
  totals: { required: number; verified: number; missing: number; awaitingReview: number };
  priorYearOpen: { dealId: string; dealName: string; title: string }[];
}

export interface TlrValidationIssue {
  level: "error" | "warning";
  family: "field_rules" | "prior_year" | "format" | "multi_cde";
  dealId: string;
  dealName: string;
  field: string;
  qliciCode?: string;
  message: string;
}

export interface ComplianceAmis {
  year: number;
  deals: {
    id: string;
    name: string;
    valuesEntered: number;
    errors: number;
    warnings: number;
    latestExport: { id: string; fileName: string | null; generatedAt: string; status: string } | null;
    signOff: { state: "none" | "current" | "stale"; signedAt: string | null };
    amisRecorded: { recordedAt: string; errorCount: number; source: string } | null;
    readiness: "exported" | "approved" | "in_review" | "submitted" | "drafting" | "overdue" | "none";
  }[];
  due: { organization: { id: string; name: string }; title: string; basis: string | null; periodEnd: string; dueDate: string; status: "complete" | "overdue" | "due"; completedOn: string | null }[];
  issues: TlrValidationIssue[];
  history: { year: number | null; workbooks: number }[];
  carried: {
    priorYear: number;
    projects: { filed: number; matched: number; notEntered: CarriedItem[]; changed: CarriedItem[] };
    amisIds: { filed: number; onFile: number; missing: CarriedItem[] };
    transactionIds: { filed: number; unchanged: number; notEntered: CarriedItem[]; changed: CarriedItem[] };
    actualJobs: { reported: number; changed: CarriedItem[] };
  };
}
export interface CarriedItem { dealId: string; dealName?: string; qliciCode?: string; field: string; prior: string; current: string | null }

export type CommitmentMetric = "areas_of_higher_distress" | "non_metropolitan" | "flexible_terms" | "unrelated_qalicbs";

export interface AllocationCommitmentRow {
  id: string;
  metric: CommitmentMetric;
  label: string;
  targetPercent: number;
  sourceNote: string | null;
  qualifyingDollars: number;
  knownDollars: number;
  totalDollars: number;
  percent: number | null;
  qualifyingDeals: number;
  unknownDeals: number;
  met: boolean;
  shortfall: number;
}

export interface CreditDateRow {
  year: number;
  date: string;
  percent: number;
  amount: number;
  allowed: boolean;
}

export interface SubCdeRow {
  id: string;
  code: string;
  legalName: string | null;
  status: "planned" | "active" | "unwinding" | "ended";
  investorName: string | null;
  certificationDate: string | null;
  notes: string | null;
  deal: { id: string; dealCode: string; legalName: string; projectName: string | null } | null;
  cdeParticipationId: string | null;
  qeis: { id: string; qeiDate: string; amount: number; investorName: string | null; isPlanned: boolean; form8874aSentAt: string | null }[];
  qeiDate: string | null;
  qeiAmount: number;
  planned: boolean;
  qliciOriginal: number;
  qliciOutstanding: number;
  qliciSplits: { id: string; code: string; noteClass: string | null; amount: number }[];
  substantiallyAll: number | null;
  complianceYear: number | null;
  periodEnd: string | null;
  periodComplete: boolean;
  credits: CreditDateRow[];
  tests: { id: string; testDate: string; qliciAmount: number; qeiAmount: number; percent: number; passed: boolean; note: string | null }[];
  testsMissing: string[];
  repayments: { qliciCode: string; paymentDate: string; principal: number; deadline: string; daysLeft: number; exempt: boolean }[];
  form8874aOutstanding: { qeiId: string; qeiDate: string }[];
  checklist: QeiChecklistStep[] | null;
  checklistQeiId: string | null;
  plannedQeiId: string | null;
  /** Whether AMIS will let the Sub-CDE be dissolved (Sub-CDE Dissolution guide, February 2022). */
  dissolution: {
    status: "dissolved" | "no_qeis" | "planned_qei" | "in_period" | "eligible";
    /** When the last QEI's seven-year compliance period ends. */
    eligibleFrom: string | null;
    qeis: number;
    qeisInPeriod: { qeiId: string; qeiDate: string; periodEnd: string }[];
    closeoutsCertified: number;
    dissolvedOn: string | null;
    reason: string | null;
  };
}

export interface QeiChecklistStep {
  key: "form_entity" | "certification" | "sub_allocation" | "project_match" | "closing" | "form_8874a";
  label: string;
  detail: string;
  source: "manual" | "record";
  done: boolean;
  completedOn: string | null;
  dueDate: string | null;
  overdue: boolean;
  note: string | null;
}

export interface PlannedCommitmentGuidance {
  label: string;
  targetPercent: number;
  estimatedQlici: number;
  neededFromThisDeal: number;
  achievable: boolean;
}

export interface AllocationDetail {
  id: string;
  round: string;
  amount: number;
  controlNumber: string | null;
  agreementEffectiveDate: string | null;
  qeiIssuanceDeadline: string | null;
  serviceArea: string | null;
  status: "active" | "fully_issued" | "closed";
  notes: string | null;
  allocatee: { id: string; legalName: string };
  issued: number;
  plannedAmount: number;
  remaining: number;
  qliciOutstanding: number;
  investors: number;
  creditsAllowed: number;
  creditsTotal: number;
  upcomingCredits: CreditDateRow[];
  commitments: AllocationCommitmentRow[];
  /** Per planned sub-CDE id: what its project must look like for lagging commitments to be met. */
  guidance: Record<string, PlannedCommitmentGuidance[]>;
  subCdes: SubCdeRow[];
  threshold: number;
}

export type CdeObligationKind = "advisory_board" | "annual_amis_report" | "financial_audit" | "investor_reporting" | "certification" | "other";

export interface CdeObligationOccurrence {
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: "complete" | "overdue" | "due";
  completedOn: string | null;
  note: string | null;
}

export interface CdeObligationRow {
  id: string;
  organization: { id: string; name: string };
  allocation: { id: string; round: string } | null;
  kind: CdeObligationKind;
  title: string;
  frequencyMonths: number;
  dueOffsetDays: number;
  timing: string;
  startDate: string;
  ownerLabel: string | null;
  basis: string | null;
  level: "cde" | "allocation";
  occurrences: CdeObligationOccurrence[];
}

export interface CdeObligationsResponse {
  organizations: { id: string; legalName: string; fiscalYearEndMonth: number; fiscalYearEndDay: number; canEdit: boolean }[];
  obligations: CdeObligationRow[];
}

export type IlrFieldType = "yesno" | "pick" | "multi" | "currency" | "number" | "percent" | "text" | "longtext" | "date";
export interface IlrField {
  key: string;
  ref: string;
  label: string;
  type: IlrFieldType;
  options?: string[];
  allowDontKnow?: boolean;
  allowNa?: boolean;
  when?: { key: string; equals?: string; includes?: string };
  optional?: boolean;
  maxLength?: number;
  help?: string;
  note?: string;
  kind?: "field";
}
export interface IlrTable {
  key: string;
  ref: string;
  label: string;
  kind: "table";
  columns: IlrField[];
  when?: { key: string; equals: string };
  help?: string;
}
export type IlrItem = IlrField | IlrTable;
export interface IlrCatalog {
  source: string;
  sections: { key: string; title: string; page: number; items: IlrItem[] }[];
}
export interface IlrIssue { key: string; ref: string; level: "error" | "warning"; message: string }
export interface IlrProgress { asked: number; answered: number }
export type QeiCloseoutStatus = "not_due" | "waived" | "not_started" | "in_progress" | "ready" | "certified";
export interface CloseoutProblem { level: "error" | "warning"; message: string }
export interface QeiCloseoutSummary {
  qeiId: string;
  organizationId: string;
  organizationName: string;
  allocationRound: string;
  subCdeCode: string;
  subCdeName: string | null;
  qeiDate: string;
  qeiAmount: number;
  investorName: string | null;
  /** Seventh anniversary of the QEI. */
  periodEnd: string;
  /** The allocatee fiscal year the period ends in: the year the closeout is filed for. */
  fiscalYear: number;
  status: QeiCloseoutStatus;
  errors: number;
  noTransactions: boolean;
  certifiedInAmisAt: string | null;
}
export interface QeiCloseoutRow extends QeiCloseoutSummary { projects: number; transactions: number; canEdit: boolean }
export interface CloseoutTransactionAnswers {
  performance: string | null;
  refinancedOrSold: string | null;
  refinanceSource: string | null;
  refinanceSourceOther: string | null;
  convertedToEquity: boolean | null;
  chargeOffReason: string | null;
  packageIntendedResidual: boolean | null;
  noteStructuredResidual: boolean | null;
  valueAcquiredByQalicb: number | null;
  qalicbStatus: string | null;
  qalicbStatusComments: string | null;
}
export interface CloseoutQuestion {
  key: keyof CloseoutTransactionAnswers;
  label: string;
  kind: "choice" | "boolean" | "text" | "amount";
  options?: Record<string, string>;
  page: number;
  max?: number;
}
export interface QeiCloseoutFull extends QeiCloseoutSummary {
  detail: { loanLossReserves: number | null; llrUsage: string | null; llrUsageOther: string | null; problems: CloseoutProblem[] };
  projects: { dealId: string; dealCode: string; projectName: string | null; businessDescriptionExpanded: string | null; problems: CloseoutProblem[] }[];
  transactions: {
    qliciId: string;
    qliciCode: string;
    dealId: string;
    dealCode: string;
    loanStatus: string | null;
    purpose: string | null;
    tlrYear: number | null;
    /** Loan Status or Purpose is seeded demo data. */
    tlrDemo: boolean;
    /** The QALICB's answer to the status question, from its questions page. */
    qalicbAnswer: { qalicbStatus: string; qalicbStatusComments: string | null; answeredBy: string | null; answeredAt: string } | null;
    answers: CloseoutTransactionAnswers;
    questions: CloseoutQuestion[];
    problems: CloseoutProblem[];
  }[];
}
export interface QeiCloseoutDetail {
  guide: { title: string; url: string };
  options: Record<string, Record<string, string>>;
  limits: { businessDescriptionExpanded: number; refinanceSourceOther: number };
  closeout: QeiCloseoutFull;
  canEdit: boolean;
}

export type QalicbFactValue = string | number | boolean;
export interface QalicbQuestionItem {
  fieldCode: string;
  label: string;
  kind: "currency" | "integer" | "decimal" | "date" | "boolean" | "choice" | "text";
  help: string[];
  page: number | null;
  extraChoices?: string[];
  options?: Record<string, string>;
  value: QalicbFactValue | null;
  answeredBy: string | null;
  answeredAt: string | null;
  lastYear: QalicbFactValue | null;
}
export interface QalicbQuestionsPage {
  year: number;
  /** This year's "answer reporting questions" compliance task, if the deal has one. */
  task: { id: string; status: string; dueDate: string | null; isOverdue: boolean } | null;
  tlrSource: { title: string };
  sections: { section: string; questions: QalicbQuestionItem[] }[];
  closeouts: { qeiId: string; label: string; periodEnd: string; certified: boolean; questions: QalicbQuestionItem[] }[];
}

export type ComplianceQuestionsStatus = "no_commitments" | "not_started" | "in_progress" | "complete";
export interface ComplianceQuestionsSummary {
  status: ComplianceQuestionsStatus;
  questions: number;
  confirmed: number;
  shortfalls: number;
  unexplained: number;
  changed: number;
}
export interface ComplianceQuestionsRow extends ComplianceQuestionsSummary {
  organization: { id: string; name: string };
  basis: "fiscal_year_end" | "today";
  yearEnd: string;
  canEdit: boolean;
}
export interface ComplianceQuestion {
  commitmentId: string;
  metric: string;
  label: string;
  targetPercent: number;
  sourceNote: string | null;
  percent: number | null;
  met: boolean;
  shortfall: number;
  qualifyingDollars: number;
  totalDollars: number;
  unknownDeals: number;
  explanation: string;
  confirmedAt: string | null;
  confirmedBy: string | null;
  updatedAt: string | null;
  needsExplanation: boolean;
  explained: boolean;
  changed: boolean;
  state: "open" | "needs_explanation" | "confirmed" | "changed";
  snapshot: { percent: number | null; targetPercent: number; met: boolean } | null;
}
export interface ComplianceQuestionsDetail extends ComplianceQuestionsSummary {
  organization: { id: string; name: string };
  fiscalYear: number;
  basis: "fiscal_year_end" | "today";
  yearEnd: string;
  canEdit: boolean;
  allocations: { id: string; round: string; status: string; undatedQlicis: number; questions: ComplianceQuestion[] }[];
}

export interface IlrStatusRow {
  organization: { id: string; name: string };
  periodStart: string;
  periodEnd: string;
  started: boolean;
  progress: IlrProgress;
  errors: number;
  certifiedOn: string | null;
  updatedAt: string | null;
  canEdit: boolean;
}
export interface IlrDetail {
  organization: { id: string; name: string };
  fiscalYear: number;
  periodStart: string;
  periodEnd: string;
  answers: Record<string, unknown>;
  totalFtes: number | null;
  issues: IlrIssue[];
  progress: IlrProgress;
  certifiedOn: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  priorYear: { fiscalYear: number; certifiedOn: string | null; carryable: number } | null;
  carriedFromYear: number | null;
  carriedKeys: string[];
  suggestions: {
    qeisInYear: { round: string; subCde: string; date: string; amount: number; investor: string | null; form8874aSentAt: string | null }[];
    overAllocation: { round: string; allocation: number; issued: number; excess: number }[];
    activeSubCdes: string[];
    form8874aMissing: number;
  };
}

export interface TlrAmisIds {
  qlicis: { id: string; qliciCode: string; amisProjectNumber: string | null }[];
  filings: { id: string; source: string; fileName: string | null; recordedAt: string; recordedBy: string | null; errorCount: number; idsRecorded: number; results: TlrAmisResultRow[] }[];
}
export interface TlrAmisResultRow { sheet: string; row: number; ref: string; result: string; ok: boolean }
type IdChange = "new" | "same" | "conflict";
export interface TlrAmisResultsPreview {
  applied: boolean;
  fileName: string | null;
  projectNumber: string | null;
  notes: { qliciId: string; qliciCode: string; transactionId: string; tlrpNumber: string; current: string | null; change: IdChange }[];
  results: TlrAmisResultRow[];
  unmatched: { sheet: string; row: number; reason: string }[];
  otherProjectRows: number;
}

export interface TlrSignOffStatus {
  year: number;
  state: "none" | "current" | "stale";
  cellCount: number;
  blockers: string[];
  warnings: number;
  canSignOff: boolean;
  latest: { id: string; signedAt: string; signedBy: string | null; note: string | null; cellCount: number } | null;
  history: { id: string; signedAt: string; signedBy: string | null; note: string | null; withdrawnAt: string | null; withdrawnBy: string | null }[];
}

export interface PortfolioSummary {
  year: number;
  deals: {
    id: string;
    dealCode: string;
    legalName: string;
    status: string;
    overdueCount: number;
    dueSoonCount: number;
    materialIssueCount: number;
    healthBucket: "current" | "dueSoon" | "overdue" | "materialIssues";
  }[];
  totals: { assignedDeals: number; originalQliciPrincipal: number; outstandingComplianceItems: number };
  health: { current: number; dueSoon: number; overdue: number; materialIssues: number };
  deadlines: { key: string; label: string; count: number }[];
  amis: {
    ready: number;
    incomplete: number;
    notStarted: number;
    readinessPercent: number;
    missingByCategory: { category: string; count: number }[];
  };
  impact: {
    metric: string;
    committed: number;
    actual: number;
    achievementPercent: number | null;
    dealsCommitted: number;
  }[];
}

export interface GoldenFieldRow {
  fieldCode: string;
  label: string;
  value: string | number | null;
  source: string;
  status: "ready" | "missing";
}

export interface SharedOutcomeSnapshotDetail {
  id: string;
  snapshotVersion: number;
  status: string;
  values: { fieldDefinition: { label: string }; valueText: string | null; valueNumber: string | null }[];
  approvals: { decision: string; decisionNote: string | null; cdeParticipation: { cdeOrganization: { legalName: string } } }[];
  controlledByCdeParticipation: { cdeOrganization: { legalName: string } } | null;
}

export interface ExportBatchRow {
  id: string;
  exportType: string;
  status: string;
  fileName: string | null;
  generatedAt: string;
}

export interface Membership {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  roleCode: string;
}

export interface AuthUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  memberships: Membership[];
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface NotificationRow {
  id: string;
  notificationType: string;
  subject: string | null;
  body: string | null;
  readAt: string | null;
  createdAt: string;
  deal: { dealCode: string; legalName: string } | null;
  requirementInstance: { id: string; dealId: string } | null;
}

export interface NotificationPreferenceRow {
  eventKey: string;
  label: string;
  description: string;
  inApp: boolean;
  email: boolean;
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request<AuthUser>("/auth/me"),

  listNotifications: () => request<NotificationRow[]>("/notifications"),
  markNotificationRead: (id: string) => request<NotificationRow>(`/notifications/${id}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request<{ ok: true }>("/notifications/read-all", { method: "POST" }),

  getNotificationPreferences: () => request<NotificationPreferenceRow[]>("/notifications/preferences"),
  setNotificationPreference: (eventKey: string, channel: "in_app" | "email", enabled: boolean) =>
    request<NotificationPreferenceRow[]>("/notifications/preferences", {
      method: "PUT",
      body: JSON.stringify({ eventKey, channel, enabled }),
    }),

  getEmailDigestFrequency: () => request<{ frequency: "immediate" | "daily" }>("/notifications/digest"),
  setEmailDigestFrequency: (frequency: "immediate" | "daily") =>
    request<{ frequency: "immediate" | "daily" }>("/notifications/digest", {
      method: "PUT",
      body: JSON.stringify({ frequency }),
    }),

  listDeals: () => request<Deal[]>("/deals"),
  getDeal: (id: string) => request<Deal>(`/deals/${id}`),
  createDeal: (data: { dealCode: string; legalName: string; projectName?: string; isMultiCde: boolean }) =>
    request<Deal>("/deals", { method: "POST", body: JSON.stringify(data) }),
  updateDeal: (id: string, data: Partial<Deal>) =>
    request<Deal>(`/deals/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  updateDealStatus: (id: string, status: string, statusChangeReason?: string) =>
    request<Deal>(`/deals/${id}`, { method: "PATCH", body: JSON.stringify({ status, statusChangeReason }) }),

  listOrganizations: (type?: string) =>
    request<Organization[]>(`/organizations${type ? `?type=${type}` : ""}`),
  /** Renames the organization everywhere, not just on the deal it was edited from. */
  createOrganization: (data: { organizationType: "cde" | "qalicb"; legalName: string; displayName?: string | null; fiscalYearEndMonth: number; fiscalYearEndDay: number }) =>
    request<Organization>(`/organizations`, { method: "POST", body: JSON.stringify(data) }),
  getOrganizationMembers: (organizationId: string) => request<OrganizationMembers>(`/organizations/${organizationId}/members`),
  inviteToOrganization: (organizationId: string, data: { email: string; firstName: string; lastName: string; roleCode: string }) =>
    request<InviteResult>(`/organizations/${organizationId}/invites`, { method: "POST", body: JSON.stringify(data) }),
  resendInvite: (organizationId: string, userId: string) =>
    request<InviteResult>(`/organizations/${organizationId}/invites/${userId}/resend`, { method: "POST" }),
  forgotPassword: (email: string) => request<{ message: string }>(`/auth/forgot-password`, { method: "POST", body: JSON.stringify({ email }) }),
  getPasswordReset: (token: string) => request<ResetInfo>(`/auth/reset/${encodeURIComponent(token)}`),
  resetPassword: (token: string, password: string) =>
    request<{ email: string }>(`/auth/reset-password`, { method: "POST", body: JSON.stringify({ token, password }) }),
  disableMember: (organizationId: string, userId: string) =>
    request<{ userStatus: string }>(`/organizations/${organizationId}/members/${userId}/disable`, { method: "POST" }),
  enableMember: (organizationId: string, userId: string) =>
    request<{ userStatus: string }>(`/organizations/${organizationId}/members/${userId}/enable`, { method: "POST" }),
  removeMember: (organizationId: string, userId: string) =>
    request<{ removed: boolean; otherOrganizations: number }>(`/organizations/${organizationId}/members/${userId}`, { method: "DELETE" }),
  sendPasswordReset: (organizationId: string, userId: string) =>
    request<PasswordResetResult>(`/organizations/${organizationId}/members/${userId}/password-reset`, { method: "POST" }),
  getInvite: (token: string) => request<InviteInfo>(`/auth/invite/${encodeURIComponent(token)}`),
  acceptInvite: (token: string, password: string) =>
    request<{ email: string }>(`/auth/accept-invite`, { method: "POST", body: JSON.stringify({ token, password }) }),
  renameOrganization: (organizationId: string, legalName: string) =>
    request<Organization>(`/organizations/${organizationId}`, { method: "PATCH", body: JSON.stringify({ legalName }) }),

  listParties: (dealId: string) => request<DealParty[]>(`/deals/${dealId}/parties`),
  createParty: (dealId: string, data: { legalName: string; partyRole: string; organizationId?: string; isReportingParty?: boolean }) =>
    request<DealParty>(`/deals/${dealId}/parties`, { method: "POST", body: JSON.stringify(data) }),

  listCdeParticipations: (dealId: string) => request<CdeParticipation[]>(`/deals/${dealId}/cde-participations`),
  createCdeParticipation: (
    dealId: string,
    data: { cdeOrganizationId: string; subCdeName?: string; allocationControlNumber?: string; isLeadCde?: boolean }
  ) => request<CdeParticipation>(`/deals/${dealId}/cde-participations`, { method: "POST", body: JSON.stringify(data) }),
  updateCdeParticipation: (
    dealId: string,
    participationId: string,
    data: { subCdeName?: string; allocationControlNumber?: string; qeiAmount?: number; allocationAmount?: number }
  ) =>
    request<CdeParticipation>(`/deals/${dealId}/cde-participations/${participationId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  listQlicis: (dealId: string) => request<QliciRow[]>(`/deals/${dealId}/qlicis`),

  getPrimaryProjectAddress: (dealId: string) =>
    request<ProjectAddress[]>(`/deals/${dealId}/project-addresses`).then((rows) => rows.find((a) => a.addressType === "primary") ?? null),
  savePrimaryProjectAddress: (
    dealId: string,
    data: {
      address1: string;
      address2?: string;
      city: string;
      stateCode: string;
      postalCode: string;
      postalCodePlus4?: string;
      county?: string;
      censusTract?: string;
    }
  ) => request<ProjectAddress>(`/deals/${dealId}/project-addresses/primary`, { method: "PUT", body: JSON.stringify(data) }),

  listRequirementDefinitions: (dealId: string) =>
    request<RequirementDefinition[]>(`/deals/${dealId}/requirement-definitions`),
  createRequirementDefinition: (
    dealId: string,
    data: {
      requirementCode: string;
      title: string;
      category: string;
      cadence: string;
      dueRule: Record<string, unknown>;
      severity?: string;
      sources?: { sourceDocumentName: string; sourceDocumentId?: string; sectionReference?: string; pageReference?: string; sourceExcerpt?: string }[];
    }
  ) => request<RequirementDefinition>(`/deals/${dealId}/requirement-definitions`, { method: "POST", body: JSON.stringify(data) }),
  publishRequirementDefinition: (dealId: string, id: string) =>
    request<RequirementDefinition>(`/deals/${dealId}/requirement-definitions/${id}/publish`, { method: "POST" }),
  linkRequirementSource: (dealId: string, defId: string, sourceId: string, data: { sourceDocumentId: string | null; pageReference?: string | null }) =>
    request<RequirementSource>(`/deals/${dealId}/requirement-definitions/${defId}/sources/${sourceId}`, { method: "PATCH", body: JSON.stringify(data) }),
  resolveConflict: (dealId: string, id: string, data: { conflictStatus: string; conflictResolutionNote: string }) =>
    request<RequirementDefinition>(`/deals/${dealId}/requirement-definitions/${id}/conflict`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  listDocuments: (dealId: string) => request<DocumentSummary[]>(`/deals/${dealId}/documents`),
  getDocument: (dealId: string, documentId: string) => request<DocumentSummary>(`/deals/${dealId}/documents/${documentId}`),
  uploadDocument: (
    dealId: string,
    file: File,
    meta: { documentType: string; title: string; shareScope: string }
  ) => {
    const form = new FormData();
    form.append("file", file);
    form.append("documentType", meta.documentType);
    form.append("title", meta.title);
    form.append("shareScope", meta.shareScope);
    return requestForm<DocumentSummary>(`/deals/${dealId}/documents`, form);
  },
  uploadNewVersion: (dealId: string, documentId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm<DocumentVersionSummary>(`/deals/${dealId}/documents/${documentId}/versions`, form);
  },
  rescanVersion: (dealId: string, documentId: string, versionId: string) =>
    request<DocumentVersionSummary>(`/deals/${dealId}/documents/${documentId}/versions/${versionId}/rescan`, { method: "POST" }),
  async downloadDocument(dealId: string, documentId: string, versionId: string, fileName: string) {
    const res = await fetch(`/api/deals/${dealId}/documents/${documentId}/versions/${versionId}/download`, {
      headers: authHeaders(),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ? JSON.stringify(body.error) : `Download failed: ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  },

  listAuditEvents: (dealId: string) => request<AuditEventRow[]>(`/deals/${dealId}/audit-events`),

  listRequirementInstances: (dealId: string) => request<RequirementInstance[]>(`/deals/${dealId}/requirement-instances`),
  generateInstances: (dealId: string, requirementDefinitionId: string) =>
    request<{ periodsConsidered: number; created: number }>(
      `/deals/${dealId}/requirement-instances/generate/${requirementDefinitionId}`,
      { method: "POST" }
    ),
  requestOnDemandInstance: (dealId: string, requirementDefinitionId: string, responseDays?: number) =>
    request<RequirementInstance>(`/deals/${dealId}/requirement-instances/request/${requirementDefinitionId}`, {
      method: "POST",
      body: JSON.stringify({ responseDays }),
    }),
  getRequirementInstance: (dealId: string, instanceId: string) =>
    request<RequirementInstanceDetail>(`/deals/${dealId}/requirement-instances/${instanceId}`),

  getOrCreateDraft: (dealId: string, instanceId: string) =>
    request<Submission>(`/deals/${dealId}/requirement-instances/${instanceId}/submissions/draft`, { method: "POST" }),
  attachEvidence: (dealId: string, instanceId: string, submissionId: string, documentId: string, evidenceRole?: string) =>
    request<SubmissionDocumentLink>(`/deals/${dealId}/requirement-instances/${instanceId}/submissions/${submissionId}/documents`, {
      method: "POST",
      body: JSON.stringify({ documentId, evidenceRole }),
    }),
  submitSubmission: (dealId: string, instanceId: string, submissionId: string, attestationText: string) =>
    request<Submission>(`/deals/${dealId}/requirement-instances/${instanceId}/submissions/${submissionId}/submit`, {
      method: "POST",
      body: JSON.stringify({ attestationText }),
    }),

  listReviewQueue: (dealId: string, stage: "impact" | "cde") =>
    request<RequirementInstance[]>(`/deals/${dealId}/requirement-instances/review-queue?stage=${stage}`),
  listReviewHistory: (dealId: string, instanceId: string) =>
    request<Review[]>(`/deals/${dealId}/requirement-instances/${instanceId}/review`),
  recordReview: (dealId: string, instanceId: string, stage: "impact" | "cde", decision: string, decisionNote?: string) =>
    request<Review>(`/deals/${dealId}/requirement-instances/${instanceId}/review`, {
      method: "POST",
      body: JSON.stringify({ stage, decision, decisionNote }),
    }),

  listComments: (dealId: string, instanceId: string) =>
    request<CommentRow[]>(`/deals/${dealId}/requirement-instances/${instanceId}/comments`),
  postComment: (dealId: string, instanceId: string, body: string, visibility: string) =>
    request<CommentRow>(`/deals/${dealId}/requirement-instances/${instanceId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body, visibility }),
    }),

  listIssues: (dealId: string) => request<IssueRow[]>(`/deals/${dealId}/issues`),
  createIssue: (
    dealId: string,
    data: { issueType: string; severity: string; title: string; description?: string; requirementInstanceId?: string }
  ) => request<IssueRow>(`/deals/${dealId}/issues`, { method: "POST", body: JSON.stringify(data) }),
  resolveIssue: (dealId: string, issueId: string, resolution: string) =>
    request<IssueRow>(`/deals/${dealId}/issues/${issueId}/resolve`, { method: "POST", body: JSON.stringify({ resolution }) }),

  getPortfolioSummary: (year: number) => request<PortfolioSummary>(`/portfolio/summary?year=${year}`),

  getComplianceProjects: (year: number) =>
    request<{ year: number; projects: ComplianceProject[] }>(`/compliance/projects?year=${year}`),
  getComplianceCalendar: (from: string, to: string) =>
    request<{ events: ComplianceEvent[] }>(`/compliance/calendar?from=${from}&to=${to}`),
  getComplianceDocuments: (year: number) => request<ComplianceDocuments>(`/compliance/documents?year=${year}`),
  getComplianceAmis: (year: number) => request<ComplianceAmis>(`/compliance/amis?year=${year}`),

  getIlrCatalog: () => request<IlrCatalog>("/ilr/catalog"),
  listComplianceQuestions: (year: number) => request<{ fiscalYear: number; organizations: ComplianceQuestionsRow[] }>(`/compliance-questions?year=${year}`),
  getComplianceQuestions: (orgId: string, year: number) => request<ComplianceQuestionsDetail>(`/compliance-questions/${orgId}/${year}`),
  answerComplianceQuestion: (orgId: string, year: number, commitmentId: string, body: { explanation?: string; confirm?: boolean }) =>
    request<ComplianceQuestionsDetail>(`/compliance-questions/${orgId}/${year}/${commitmentId}`, { method: "PUT", body: JSON.stringify(body) }),
  listQeiCloseouts: (dealId?: string) =>
    request<{ guide: { title: string; url: string }; closeouts: QeiCloseoutRow[] }>(`/qei-closeouts${dealId ? `?dealId=${encodeURIComponent(dealId)}` : ""}`),
  getQeiCloseout: (qeiId: string) => request<QeiCloseoutDetail>(`/qei-closeouts/${qeiId}`),
  saveQeiCloseoutDetail: (qeiId: string, body: { loanLossReserves?: number | null; llrUsage?: string | null; llrUsageOther?: string | null }) =>
    request<{ closeout: QeiCloseoutFull }>(`/qei-closeouts/${qeiId}`, { method: "PUT", body: JSON.stringify(body) }),
  saveQeiCloseoutProject: (qeiId: string, dealId: string, businessDescriptionExpanded: string | null) =>
    request<{ closeout: QeiCloseoutFull }>(`/qei-closeouts/${qeiId}/projects/${dealId}`, { method: "PUT", body: JSON.stringify({ businessDescriptionExpanded }) }),
  saveQeiCloseoutTransaction: (qeiId: string, qliciId: string, body: Partial<CloseoutTransactionAnswers>) =>
    request<{ closeout: QeiCloseoutFull }>(`/qei-closeouts/${qeiId}/transactions/${qliciId}`, { method: "PUT", body: JSON.stringify(body) }),
  recordQeiCloseoutCertified: (qeiId: string, certifiedOn: string) =>
    request<{ closeout: QeiCloseoutFull }>(`/qei-closeouts/${qeiId}/certified`, { method: "POST", body: JSON.stringify({ certifiedOn }) }),
  listIlrs: (year: number) => request<{ fiscalYear: number; reports: IlrStatusRow[] }>(`/ilr?year=${year}`),
  getIlr: (orgId: string, year: number) => request<IlrDetail>(`/ilr/${orgId}/${year}`),
  saveIlr: (orgId: string, year: number, answers: Record<string, unknown>, carriedKeys?: string[]) =>
    request<{ ok: true; issues: IlrIssue[]; progress: IlrProgress; totalFtes: number | null; updatedAt: string; carriedKeys: string[] }>(`/ilr/${orgId}/${year}`, {
      method: "PUT",
      body: JSON.stringify({ answers, carriedKeys }),
    }),
  carryIlrForward: (orgId: string, year: number) =>
    request<{ carried: string[] }>(`/ilr/${orgId}/${year}/carry-forward`, { method: "POST" }),
  setIlrCertified: (orgId: string, year: number, certifiedOn: string | null) =>
    request<{ ok: true }>(`/ilr/${orgId}/${year}/certified`, { method: "PUT", body: JSON.stringify({ certifiedOn }) }),
  downloadIlrWorksheet: (orgId: string, year: number, fileName: string) => downloadFile(`/ilr/${orgId}/${year}/worksheet.xlsx`, fileName),

  listCdeObligations: () => request<CdeObligationsResponse>("/cde-obligations"),
  setCdeObligationOccurrence: (obligationId: string, periodEnd: string, done: boolean, note?: string | null) =>
    request<{ ok: true }>(`/cde-obligations/${obligationId}/occurrences/${periodEnd.slice(0, 10)}`, {
      method: "PUT",
      body: JSON.stringify({ done, note: note ?? null }),
    }),
  addStandardCdeObligations: (organizationId: string) =>
    request<{ created: string[] }>("/cde-obligations/standard", { method: "POST", body: JSON.stringify({ organizationId }) }),
  createCdeObligation: (data: {
    organizationId: string;
    allocationId?: string | null;
    kind: CdeObligationKind;
    title: string;
    frequencyMonths: number;
    dueOffsetDays: number;
    startDate: string;
    ownerLabel?: string | null;
    basis?: string | null;
  }) => request<{ id: string }>("/cde-obligations", { method: "POST", body: JSON.stringify(data) }),
  setCdeObligationActive: (obligationId: string, active: boolean) =>
    request<{ id: string }>(`/cde-obligations/${obligationId}`, { method: "PATCH", body: JSON.stringify({ active }) }),
  setFiscalYearEnd: (organizationId: string, month: number, day: number) =>
    request<{ id: string }>(`/cde-obligations/organizations/${organizationId}/fiscal-year-end`, {
      method: "PUT",
      body: JSON.stringify({ month, day }),
    }),

  listAllocations: () => request<AllocationDetail[]>("/allocations"),
  createAllocation: (data: {
    allocateeOrganizationId: string;
    round: string;
    amount: number;
    controlNumber?: string | null;
    agreementEffectiveDate?: string | null;
    qeiIssuanceDeadline?: string | null;
    serviceArea?: string | null;
  }) => request<{ id: string }>("/allocations", { method: "POST", body: JSON.stringify(data) }),
  setAllocationCommitments: (
    allocationId: string,
    commitments: { metric: CommitmentMetric; targetPercent: number | null; sourceNote?: string | null }[]
  ) => request<AllocationDetail>(`/allocations/${allocationId}/commitments`, { method: "PUT", body: JSON.stringify({ commitments }) }),
  listLinkableDeals: (allocationId: string) =>
    request<{ cdeParticipationId: string; deal: { id: string; dealCode: string; legalName: string; projectName: string | null } }[]>(
      `/allocations/${allocationId}/linkable-deals`
    ),
  createSubCde: (
    allocationId: string,
    data: { code: string; legalName?: string | null; investorName?: string | null; cdeParticipationId?: string | null; status?: string }
  ) => request<{ id: string }>(`/allocations/${allocationId}/sub-cdes`, { method: "POST", body: JSON.stringify(data) }),
  createQei: (subCdeId: string, data: { qeiDate: string; amount: number; investorName?: string | null; isPlanned?: boolean }) =>
    request<{ id: string }>(`/allocations/sub-cdes/${subCdeId}/qeis`, { method: "POST", body: JSON.stringify(data) }),
  markForm8874aSent: (qeiId: string, sentOn: string) =>
    request<{ id: string }>(`/allocations/qeis/${qeiId}`, { method: "PATCH", body: JSON.stringify({ form8874aSentAt: sentOn }) }),
  updateSubCde: (subCdeId: string, data: { certificationDate?: string | null; cdeParticipationId?: string | null; legalName?: string | null }) =>
    request<{ id: string }>(`/allocations/sub-cdes/${subCdeId}`, { method: "PATCH", body: JSON.stringify(data) }),
  setChecklistStep: (subCdeId: string, step: "form_entity" | "sub_allocation", done: boolean, completedOn?: string) =>
    request<{ ok: true }>(`/allocations/sub-cdes/${subCdeId}/checklist/${step}`, {
      method: "PUT",
      body: JSON.stringify({ done, completedOn }),
    }),
  closeQei: (qeiId: string, data: { qeiDate: string; amount: number }) =>
    request<{ id: string }>(`/allocations/qeis/${qeiId}/close`, { method: "POST", body: JSON.stringify(data) }),
  recordSubCdeDissolution: (subCdeId: string, dissolvedOn: string, reason: string) =>
    request<{ id: string }>(`/allocations/sub-cdes/${subCdeId}/dissolution`, { method: "POST", body: JSON.stringify({ dissolvedOn, reason }) }),
  clearSubCdeDissolution: (subCdeId: string) => request<{ id: string }>(`/allocations/sub-cdes/${subCdeId}/dissolution`, { method: "DELETE" }),
  recordSubstantiallyAllTest: (subCdeId: string, testDate: string) =>
    request<{ id: string }>(`/allocations/sub-cdes/${subCdeId}/tests`, { method: "POST", body: JSON.stringify({ testDate }) }),
  recordQliciPayment: (data: { qliciId: string; paymentDate: string; principal: number; interest: number; note?: string | null }) =>
    request<{ id: string }>("/allocations/qlici-payments", { method: "POST", body: JSON.stringify(data) }),

  addQalicbQuestionsTask: (dealId: string, dueDays: number) =>
    request<{ definitionId: string; alreadyExisted: boolean; periodsConsidered: number; created: number }>(`/deals/${dealId}/qalicb-questions/task`, {
      method: "POST",
      body: JSON.stringify({ dueDays }),
    }),
  getQalicbQuestions: (dealId: string, year: number) => request<QalicbQuestionsPage>(`/deals/${dealId}/qalicb-questions?year=${year}`),
  saveQalicbAnswers: (dealId: string, year: number, answers: { fieldCode: string; scope: string; value: QalicbFactValue | null }[]) =>
    request<{ ok: true; missingComments: number }>(`/deals/${dealId}/qalicb-questions`, { method: "PUT", body: JSON.stringify({ year, answers }) }),
  getTlrWorkspace: (dealId: string, year: number) => request<TlrWorkspace>(`/deals/${dealId}/tlr?year=${year}`),
  saveTlrValues: (
    dealId: string,
    year: number,
    values: { fieldCode: string; qliciId: string | null; value: string | number | boolean | null; fromCbr?: boolean; fromQalicb?: boolean }[]
  ) => request<{ ok: true; written: number }>(`/deals/${dealId}/tlr/values`, {
    method: "PUT",
    body: JSON.stringify({ year, values }),
  }),
  getTlrAmisIds: (dealId: string, year: number) => request<TlrAmisIds>(`/deals/${dealId}/tlr/amis-ids/${year}`),
  readTlrAmisResults: (dealId: string, year: number, file: File, apply: boolean) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm<TlrAmisResultsPreview>(`/deals/${dealId}/tlr/amis-results/${year}${apply ? "?apply=1" : ""}`, form);
  },
  saveTlrAmisIds: (
    dealId: string,
    year: number,
    body: { qlicis: { id: string; amisProjectNumber: string | null }[] }
  ) => request<{ ok: true; changed: number }>(`/deals/${dealId}/tlr/amis-ids/${year}`, { method: "PUT", body: JSON.stringify(body) }),
  getTlrSignOff: (dealId: string, year: number) => request<TlrSignOffStatus>(`/deals/${dealId}/tlr/signoff/${year}`),
  signOffTlr: (dealId: string, year: number, note: string | null) =>
    request<{ id: string; signedAt: string }>(`/deals/${dealId}/tlr/signoff/${year}`, { method: "POST", body: JSON.stringify({ note }) }),
  withdrawTlrSignOff: (dealId: string, year: number) =>
    request<{ ok: true }>(`/deals/${dealId}/tlr/signoff/${year}`, { method: "DELETE" }),
  listTlrExports: (dealId: string) => request<ExportBatchRow[]>(`/deals/${dealId}/tlr/exports`),
  generateTlrExport: (dealId: string, year: number, format: "xlsx" | "xml" = "xlsx") =>
    request<ExportBatchRow & { sheetRows: Record<string, number>; cells: number }>(
      `/deals/${dealId}/tlr/exports/${year}${format === "xml" ? "?format=xml" : ""}`,
      { method: "POST" }
    ),
  downloadTlrExport: (dealId: string, exportId: string, fileName: string) =>
    downloadFile(`/deals/${dealId}/tlr/exports/${exportId}/download`, fileName),

  createTlrDisbursement: (dealId: string, body: Omit<TlrDisbursementRow, "id">) =>
    request<TlrDisbursementRow>(`/deals/${dealId}/tlr/disbursements`, { method: "POST", body: JSON.stringify(body) }),
  deleteTlrDisbursement: (dealId: string, id: string) =>
    request<{ ok: true }>(`/deals/${dealId}/tlr/disbursements/${id}`, { method: "DELETE" }),

  listImpactTargets: (dealId: string) => request<ImpactTargetRow[]>(`/deals/${dealId}/impact-targets`),
  saveImpactTargets: (
    dealId: string,
    targets: { metric: string; committedValue: number | null; sourceNote?: string }[]
  ) => request<ImpactTargetRow[]>(`/deals/${dealId}/impact-targets`, { method: "PUT", body: JSON.stringify({ targets }) }),

  listMessages: (dealId: string) => request<MessageRow[]>(`/deals/${dealId}/messages`),
  createMessage: (
    dealId: string,
    data: {
      visibility: string;
      subject: string;
      body: string;
      dueDate?: string;
      slaDays?: number;
      requirementInstanceId?: string;
    }
  ) => request<MessageRow>(`/deals/${dealId}/messages`, { method: "POST", body: JSON.stringify(data) }),
  replyMessage: (dealId: string, messageId: string, body: string) =>
    request<MessageRow>(`/deals/${dealId}/messages/${messageId}/reply`, { method: "POST", body: JSON.stringify({ body }) }),
  closeMessage: (dealId: string, messageId: string) =>
    request<MessageRow>(`/deals/${dealId}/messages/${messageId}/close`, { method: "POST" }),

  listIssueNotes: (dealId: string, issueId: string) =>
    request<IssueNoteRow[]>(`/deals/${dealId}/issues/${issueId}/notes`),
  postIssueNote: (dealId: string, issueId: string, body: string, visibility: "org_private" | "deal_shared") =>
    request<IssueNoteRow>(`/deals/${dealId}/issues/${issueId}/notes`, {
      method: "POST",
      body: JSON.stringify({ body, visibility }),
    }),

  getCbrPeriod: (dealId: string, year: number) => request<CbrPeriod>(`/deals/${dealId}/cbr/${year}`),
  saveCbrProfile: (
    dealId: string,
    year: number,
    data: { annualGrossRevenue?: number; annualNetOperatingIncome?: number; projectDescription?: string; butForStatement?: string }
  ) =>
    request<unknown>(`/deals/${dealId}/cbr/${year}/profile`, { method: "PUT", body: JSON.stringify(data) }),
  addJobRecord: (dealId: string, year: number, data: { jobTitle: string; fteCount: number; jobStatus?: string; hourlyWage?: number; accessibleToLicLip?: boolean }) =>
    request<JobRecordRow>(`/deals/${dealId}/cbr/${year}/jobs`, { method: "POST", body: JSON.stringify(data) }),
  addTenant: (dealId: string, year: number, data: { organizationName: string; organizationType?: string; purposeGoodsServices?: string; squareFeet?: number; currentEmployees?: number }) =>
    request<TenantOccupantRow>(`/deals/${dealId}/cbr/${year}/tenants`, { method: "POST", body: JSON.stringify(data) }),
  saveBenefit: (dealId: string, year: number, data: { employeeClass: string; benefitCode: string; isOffered?: boolean; percentReceiving?: number }) =>
    request<BenefitRecordRow>(`/deals/${dealId}/cbr/${year}/benefits`, { method: "PUT", body: JSON.stringify(data) }),
  addServiceOutcome: (
    dealId: string,
    year: number,
    data: {
      serviceType?: string;
      serviceName: string;
      description?: string;
      unitCount?: number;
      peopleServedBaseline?: number;
      peopleServedCurrent?: number;
      percentLowIncome?: number;
      outcomeNarrative?: string;
    }
  ) => request<ServiceOutcomeRow>(`/deals/${dealId}/cbr/${year}/service-outcomes`, { method: "POST", body: JSON.stringify(data) }),

  getSnapshot: (dealId: string, year: number) => request<SharedOutcomeSnapshotDetail | null>(`/deals/${dealId}/snapshots/${year}`),
  generateSnapshot: (dealId: string, year: number) =>
    request<SharedOutcomeSnapshotDetail>(`/deals/${dealId}/snapshots/${year}/generate`, { method: "POST" }),
  decideSnapshot: (dealId: string, snapshotId: string, decision: string, decisionNote?: string) =>
    request<unknown>(`/deals/${dealId}/snapshots/${snapshotId}/approve`, { method: "POST", body: JSON.stringify({ decision, decisionNote }) }),

  getAmisReadiness: (dealId: string, year: number) => request<GoldenFieldRow[]>(`/deals/${dealId}/amis/readiness/${year}`),
  listAmisExports: (dealId: string) => request<ExportBatchRow[]>(`/deals/${dealId}/amis/exports`),
  downloadAmisExport: (dealId: string, exportId: string, fileName: string) =>
    downloadFile(`/deals/${dealId}/amis/exports/${exportId}/download`, fileName),
};
