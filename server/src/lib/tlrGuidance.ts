// GENERATED FILE — do not edit by hand.
// Produced by server/scripts/generate-tlr-guidance.mjs from the CDFI Fund's
// "NMTC TLR Reporting Instructions for AMIS" (May 2026, updated June 2026), Part II:
// https://www.cdfifund.gov/system/files/2026-06/NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf
//
// 194 field blocks; joined to the catalog by AMIS object and column letter.
// Option lists are extracted from PDF text; `optionsCertain: false` marks lists whose layout
// didn't pair cleanly, and those are advisory only.

export interface TlrGuidanceRule {
  fieldCode: string | null;
  object: string;
  column: string;
  label: string;
  page: number | null;
  mandatory: boolean;
  conditions: string[];
  format: string | null;
  validations: string[];
  options: string[];
  optionsCertain: boolean;
  multiSelect?: boolean;
  optionLabels?: Record<string, string>;
  callouts: ("annual_update" | "thirty_six_month" | "compliance_check")[];
}

export const TLR_GUIDANCE_SOURCE = {
  title: "NMTC TLR Reporting Instructions for AMIS (May 2026, updated June 2026)",
  url: "https://www.cdfifund.gov/system/files/2026-06/NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf",
};

export const TLR_GUIDANCE: TlrGuidanceRule[] = [
  {
    "fieldCode": "tlr_note.project_number",
    "object": "tlr_note__c",
    "column": "B",
    "label": "Project Number",
    "page": 47,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Report the TLR Project Number.",
      "If you receive the following error \"This identifier already exists. To update, please use a different link\" when uploading your TLR file, please contact the AMIS Help Desk at AMIS@cdfi.treas.gov."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.originator_transaction_id",
    "object": "tlr_note__c",
    "column": "C",
    "label": "Originator Transaction ID",
    "page": 47,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be text - up to 20 characters",
    "validations": [
      "Each Originator Transaction ID must be unique to each financial note.",
      "Duplicate Originator Transaction IDs will cause errors in the file.",
      "Allocatees MUST use the same Originator Transaction ID for each reporting period.",
      "Originator Transaction IDs cannot contain any special characters such as, but not limited to, commas and exclamation points.",
      "This field will only populate when the user has certified the TLR object."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.purpose",
    "object": "tlr_note__c",
    "column": "D",
    "label": "Purpose",
    "page": 49,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "BUSINESS",
      "MICRO",
      "RECOCOM",
      "RECOMULTI",
      "RECOSINGLE",
      "RERHCOM",
      "RERHMULTI",
      "RERHSINGLE",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "BUSINESS": "Non-Real Estate Business",
      "MICRO": "Non-Real Estate Microenterprise",
      "RECOCOM": "enterprise that has five or fewer employees (including the proprietor)",
      "RECOMULTI": "with an amount no more than $50,000 for a purpose that is not",
      "RECOSINGLE": "Real Estate",
      "RERHCOM": "Real Estate",
      "RERHMULTI": "Real Estate",
      "RERHSINGLE": "rehabilitate or acquire single family housing.",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.transaction_type",
    "object": "tlr_note__c",
    "column": "E",
    "label": "Transaction Type",
    "page": 50,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "TERM",
      "EQTYINV",
      "LOC",
      "DEBTEQTY",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "TERM": "Term Loan",
      "EQTYINV": "Equity Investment",
      "LOC": "Line of Credit",
      "DEBTEQTY": "Debt with Equity",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.loan_status",
    "object": "tlr_note__c",
    "column": "F",
    "label": "Loan Status",
    "page": 50,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "ACTIVE",
      "ACTIVE END",
      "CLOSED",
      "SOLD",
      "CHARGEDOFF",
      "REFIN",
      "RESTRUCT"
    ],
    "optionsCertain": false,
    "callouts": [
      "annual_update"
    ],
    "multiSelect": false,
    "optionLabels": {
      "ACTIVE": "Active",
      "ACTIVE END": "Active but the financial note has reached the end of its seven-year",
      "CLOSED": "Closed in good standing",
      "SOLD": "Sold",
      "CHARGEDOFF": "Charged off",
      "RESTRUCT": "principal amount has been refinanced by another lender."
    }
  },
  {
    "fieldCode": "tlr_note.date_originated",
    "object": "tlr_note__c",
    "column": "G",
    "label": "Date Originated",
    "page": 51,
    "mandatory": true,
    "conditions": [],
    "format": "mm/dd/yyyy",
    "validations": [
      "Date Originated must be prior to the current date."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.original_loan_investment_amount",
    "object": "tlr_note__c",
    "column": "H",
    "label": "Original Loan/Investment Amount",
    "page": 51,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be in numeric format",
    "validations": [
      "Original Loan/Investment Amount cannot be greater than $50,000 if Purpose = MICRO.",
      "Must be greater than or equal to zero."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.refinancing",
    "object": "tlr_note__c",
    "column": "I",
    "label": "Refinancing",
    "page": 51,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "NEWORIGINATION",
      "REFINANCEALLOC",
      "REFINANCEUNAFF"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NEWORIGINATION": "New Origination",
      "REFINANCEALLOC": "Refinance of Allocatee (or Affiliate) Loan/Investment",
      "REFINANCEUNAFF": "Refinance of Un-Affiliated Third-Party Loan/Investment"
    }
  },
  {
    "fieldCode": "tlr_note.construction_or_permanent_financing",
    "object": "tlr_note__c",
    "column": "J",
    "label": "Construction or Permanent Financing",
    "page": 52,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Purpose = RECOCOM."
    ],
    "format": null,
    "validations": [],
    "options": [
      "CONSTRUCTION",
      "PERMANENT",
      "BOTH"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "CONSTRUCTION": "Construction",
      "PERMANENT": "Permanent",
      "BOTH": "Both construction and permanent"
    }
  },
  {
    "fieldCode": "tlr_note.take_out_or_acquisition_financing",
    "object": "tlr_note__c",
    "column": "K",
    "label": "Take-out or Acquisition Financing",
    "page": 52,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Construction or Permanent Financing = PERMANENT or BOTH."
    ],
    "format": null,
    "validations": [],
    "options": [
      "TAKEOUT",
      "ACQUISITION"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "TAKEOUT": "Take-out financing",
      "ACQUISITION": "Acquisition without rehabilitation"
    }
  },
  {
    "fieldCode": "tlr_note.acquisition_or_rehabilitation",
    "object": "tlr_note__c",
    "column": "L",
    "label": "Acquisition or Rehabilitation",
    "page": 52,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Purpose = RERHCO."
    ],
    "format": null,
    "validations": [],
    "options": [
      "ACQUISITIONREHAB",
      "REHABILITATION"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "ACQUISITIONREHAB": "Acquisition and rehabilitation",
      "REHABILITATION": "Rehabilitation only"
    }
  },
  {
    "fieldCode": "tlr_note.rehabilitation_amount",
    "object": "tlr_note__c",
    "column": "M",
    "label": "Rehabilitation Amount",
    "page": 53,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Acquisition or Rehabilitation = AQUISITIONTREHAB."
    ],
    "format": "Response must be in dollars greater than zero.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.loan_origination_fees",
    "object": "tlr_note__c",
    "column": "N",
    "label": "Loan Origination Fees",
    "page": 53,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": "Response must be in dollars up to two decimal places",
    "validations": [
      "Value must be > 0 AND less than or equal to Original Loan Investment Amount.",
      "Exclude points."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.interest_rate_at_origination",
    "object": "tlr_note__c",
    "column": "O",
    "label": "Interest Rate at Origination",
    "page": 53,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": "Response must be in numeric format up to three decimal places",
    "validations": [
      "Enter the percentage as a whole number (i.e., if the Interest Rate at Origination is 2.0%, enter 2.0).",
      "Value must be => 0 AND <= 100."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.interest_type",
    "object": "tlr_note__c",
    "column": "P",
    "label": "Interest Type",
    "page": 53,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": null,
    "validations": [],
    "options": [
      "FIXED",
      "ADJ"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "FIXED": "Fixed",
      "ADJ": "Adjustable"
    }
  },
  {
    "fieldCode": "tlr_note.points",
    "object": "tlr_note__c",
    "column": "Q",
    "label": "Points",
    "page": 54,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan or Debt with Equity."
    ],
    "format": "Response must be in numeric format up to three decimal places",
    "validations": [
      "Report the points as a percentage of the original loan amount.",
      "Include points for the particular financial note reported.",
      "Leave blank or zero if points do not apply."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.amortization_type",
    "object": "tlr_note__c",
    "column": "R",
    "label": "Amortization Type",
    "page": 54,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": null,
    "validations": [],
    "options": [
      "FULLAMORT",
      "PARTAMORT",
      "NONAMORT",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "FULLAMORT": "Fully Amortized",
      "PARTAMORT": "Partially Amortized",
      "NONAMORT": "Non-Amortizing",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.length_of_amortization_period",
    "object": "tlr_note__c",
    "column": "S",
    "label": "Length of Amortization Period (in months)",
    "page": 54,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Amortization Type = FULLAMORT or PARTAMORT."
    ],
    "format": "Response must be in numeric format",
    "validations": [
      "Report the Length of Amortization Period in months."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.period_of_interest_only_payments",
    "object": "tlr_note__c",
    "column": "T",
    "label": "Period of Interest Only Payments (in months)",
    "page": 54,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan."
    ],
    "format": "Response must be in numeric format",
    "validations": [
      "Report the Period of Interest-Only Payments in months.",
      "Period of Interest-Only Payments must be less than the amount reported as the Term."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.term",
    "object": "tlr_note__c",
    "column": "U",
    "label": "Term (in months)",
    "page": 55,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": "Response must be in numeric format",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.guarantee",
    "object": "tlr_note__c",
    "column": "V",
    "label": "Guarantee",
    "page": 55,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity"
    ],
    "format": null,
    "validations": [
      "Exclude performance guarantees."
    ],
    "options": [
      "SBA",
      "USDA",
      "OTHERGOV",
      "PERSONAL",
      "OTHER",
      "NONE"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "SBA": "Small Business Administration (SBA)",
      "USDA": "U.S. Department of Agriculture (USDA)",
      "OTHERGOV": "Other Federal Government Source",
      "PERSONAL": "Personal Guarantee",
      "OTHER": "Other",
      "NONE": "None"
    }
  },
  {
    "fieldCode": "tlr_note.lien_position",
    "object": "tlr_note__c",
    "column": "W",
    "label": "Lien Position",
    "page": 55,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": null,
    "validations": [],
    "options": [
      "FIRST",
      "SECOND",
      "UNSECURED",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "FIRST": "First",
      "SECOND": "Second",
      "UNSECURED": "Unsecured Debt",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.collateral_type",
    "object": "tlr_note__c",
    "column": "X",
    "label": "Collateral Type",
    "page": 56,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": null,
    "validations": [],
    "options": [
      "RE",
      "REOTHER",
      "VEH",
      "EQUIP",
      "INVENTORY",
      "REC",
      "HOMEEQTY",
      "OTHER",
      "NONE"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "RE": "Real Estate",
      "REOTHER": "Other Real Estate",
      "VEH": "Vehicle",
      "EQUIP": "Equipment",
      "INVENTORY": "Inventory",
      "REC": "Receivables",
      "HOMEEQTY": "Home Equity",
      "OTHER": "Other",
      "NONE": "None"
    }
  },
  {
    "fieldCode": "tlr_note.collateral_value_at_origination",
    "object": "tlr_note__c",
    "column": "Y",
    "label": "Collateral Value at Origination",
    "page": 57,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": "Response must be in numeric format",
    "validations": [
      "If the asset securing the loan does not yet exist at closing (e.g., real estate under construction or equipment not yet acquired), report the value used during your underwriting process (e.g., projected stabilized value)."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.equity_like_features",
    "object": "tlr_note__c",
    "column": "Z",
    "label": "Equity-Like Features",
    "page": 57,
    "mandatory": false,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "CONVDEBT",
      "PERFINT",
      "ROYALTIES",
      "WARRANTS",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "CONVDEBT": "Convertible Debt",
      "PERFINT": "Performance Based Interest Rate",
      "ROYALTIES": "Royalties",
      "WARRANTS": "Warrants",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.equity_injection_amount",
    "object": "tlr_note__c",
    "column": "AA",
    "label": "Equity Injection Amount",
    "page": 58,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be in numeric format",
    "validations": [
      "Optional Field.",
      "Include both cash and non-cash injections."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.advanced_purchase_commitment",
    "object": "tlr_note__c",
    "column": "AB",
    "label": "Advanced Purchase Commitment",
    "page": 58,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if QLICI Type = QALICB."
    ],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.seller_organization",
    "object": "tlr_note__c",
    "column": "AC",
    "label": "Seller Organization",
    "page": 58,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Advance Purchase Commitment = YES."
    ],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.equity_product",
    "object": "tlr_note__c",
    "column": "AD",
    "label": "Equity Product",
    "page": 58,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [
      "Reject if Equity Product = YES & Transaction Type = Term Loan, Line of Credit, Debt with Equity or Other."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.equity_equivalent_terms_and_conditions",
    "object": "tlr_note__c",
    "column": "AE",
    "label": "Equity-Equivalent Terms & Conditions",
    "page": 59,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.debt_with_equity_features",
    "object": "tlr_note__c",
    "column": "AF",
    "label": "Debt with Equity Features",
    "page": 59,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [
      "Reject if Debt with Equity Features = YES & Transaction Type = Term Loan, Equity, Line of Credit or Other."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.subordinated_debt",
    "object": "tlr_note__c",
    "column": "AG",
    "label": "Subordinated Debt",
    "page": 59,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [
      "If Lien Position = FIRST then Subordinated Debt must = NO."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.below_market_interest_rate_origination",
    "object": "tlr_note__c",
    "column": "AH",
    "label": "Below Market Interest Rate at Origination",
    "page": 59,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "Reject if Below Market Interest Rate at Origination = YES AND Interest Rate at Origination >= Comparable Interest Rate at Origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.comparable_interest_rate_at_origination",
    "object": "tlr_note__c",
    "column": "AI",
    "label": "Comparable Interest Rate at Origination",
    "page": 60,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Below Market Interest Rate at Origination = YES."
    ],
    "format": "Response must be in numeric format up to three decimal places",
    "validations": [
      "Comparable Interest Rate at Origination must be greater than Interest Rate at Origination AND <= 100.",
      "Enter the percentage as a whole number (i.e., if the Comparable Interest Rate at Origination is 2.0%, enter 2.0)."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.what_is_interest_rate_comparabl_at_orig",
    "object": "tlr_note__c",
    "column": "AJ",
    "label": "What is Interest Rate Comparable at Origination?",
    "page": 60,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Below Market Interest Rate at Origination (Financial Note) = YES."
    ],
    "format": null,
    "validations": [],
    "options": [
      "NONNMTC",
      "PARENT",
      "BANKS",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NONNMTC": "CDE's Non-NMTC Transaction",
      "PARENT": "CDE's Parent/Affiliate",
      "BANKS": "Banks",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.interest_rate_comparable_at_orig_other",
    "object": "tlr_note__c",
    "column": "AK",
    "label": "Interest Rate Comparable at Origination – Other",
    "page": 60,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if What is Interest Rate Comparable At Origination= OTHER."
    ],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.lower_than_standard_origination_fees",
    "object": "tlr_note__c",
    "column": "AL",
    "label": "Lower than Standard Origination Fees (Financial Note)",
    "page": 61,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.standard_origination_fees",
    "object": "tlr_note__c",
    "column": "AM",
    "label": "Standard Origination Fees",
    "page": 61,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Lower than Standard Origination Fees (Financial Note) = YES."
    ],
    "format": "Response must be numeric up to two decimal places",
    "validations": [
      "Standard Origination Fees must be greater than Loan Origination Fees AND less than or equal to Original Loan Amount."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.longer_than_period_interest_only_payment",
    "object": "tlr_note__c",
    "column": "AN",
    "label": "Longer than Standard Period of Interest Only Payments",
    "page": 61,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "If Transaction Type = Term Loan, Line of Credit, or Debt with Equity or Other then Longer than Standard Period of Interest Only Payments must = YES or NO."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.standard_period_of_interest_only_payment",
    "object": "tlr_note__c",
    "column": "AO",
    "label": "Standard Period of Interest Only Payments",
    "page": 62,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Longer than Standard Period of Interest Only Payments = YES."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report amount in months.",
      "Standard Period of Interest Only Payments must be less than Period of Interest Only Payments."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.longer_than_standard_amortization_period",
    "object": "tlr_note__c",
    "column": "AP",
    "label": "Longer than Standard Amortization Period",
    "page": 62,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "If Transaction Type = Term Loan, Line of Credit, or Debt with Equity or Other then Longer than Standard Period of Interest Only Payments must = YES or NO."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.standard_amortization_period",
    "object": "tlr_note__c",
    "column": "AQ",
    "label": "Standard Amortization Period",
    "page": 62,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Longer than Standard Amortization Period = YES."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report amount in months.",
      "Standard Amortization Period must be less than Length of Amortization Period."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.standard_amortization_period_comparable",
    "object": "tlr_note__c",
    "column": "AR",
    "label": "What is Standard Amortization Period Comparable?",
    "page": 63,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Longer than Standard Amortization Period = YES."
    ],
    "format": null,
    "validations": [],
    "options": [
      "NONNMTC",
      "PARENT",
      "BANKS",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NONNMTC": "CDE's Non-NMTC Transaction",
      "PARENT": "CDE's Parent/Affiliate",
      "BANKS": "Banks",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.standard_amortization_period_comp_other",
    "object": "tlr_note__c",
    "column": "AS",
    "label": "Standard Amortization Period Comparable – Other",
    "page": 63,
    "mandatory": false,
    "conditions": [
      "Conditionally required if What is Standard Amortization Period Comparable? = OTHER."
    ],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.nontraditional_forms_of_collateral",
    "object": "tlr_note__c",
    "column": "AT",
    "label": "Nontraditional Forms of Collateral",
    "page": 63,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.traditional_form_of_collateral",
    "object": "tlr_note__c",
    "column": "AU",
    "label": "Traditional Form of Collateral",
    "page": 64,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Nontraditional Forms of Collateral = YES."
    ],
    "format": null,
    "validations": [],
    "options": [
      "RE",
      "REOTHER",
      "VEH",
      "EQUIP",
      "INVENTORY",
      "REC",
      "HOMEEQTY",
      "OTHER",
      "NONE"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "RE": "Real Estate",
      "REOTHER": "Other Real Estate",
      "VEH": "Vehicle",
      "EQUIP": "Equipment",
      "INVENTORY": "Inventory",
      "REC": "Receivables",
      "HOMEEQTY": "Home Equity",
      "OTHER": "Other",
      "NONE": "None"
    }
  },
  {
    "fieldCode": "tlr_note.traditional_collateral_comparable",
    "object": "tlr_note__c",
    "column": "AV",
    "label": "What is Traditional Form of Collateral Comparable?",
    "page": 64,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Nontraditional Forms of Collateral = YES."
    ],
    "format": null,
    "validations": [],
    "options": [
      "NONNMTC",
      "PARENT",
      "BANKS",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NONNMTC": "CDE's Non-NMTC Transaction",
      "PARENT": "CDE's Parent/Affiliate",
      "BANKS": "Banks",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_note.traditional_collateral_comparable_other",
    "object": "tlr_note__c",
    "column": "AW",
    "label": "Traditional Form of Collateral Comparable – Other",
    "page": 65,
    "mandatory": false,
    "conditions": [
      "Conditionally required if What is Traditional Forms of Collateral Comparable? = OTHER."
    ],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "annual_update"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.qlici_level",
    "object": "tlr_note__c",
    "column": "AX",
    "label": "QLICI Level",
    "page": 66,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "ORIG",
      "REINVST",
      "ORIGREIN"
    ],
    "optionsCertain": true,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false,
    "optionLabels": {
      "ORIG": "Original QEI funds",
      "REINVST": "Reinvestment of repaid QLICI(s)",
      "ORIGREIN": "Both"
    }
  },
  {
    "fieldCode": "tlr_note.principal_balance_outstanding",
    "object": "tlr_note__c",
    "column": "AY",
    "label": "Principal Balance Outstanding",
    "page": 66,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, or Debt with Equity."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.nre_activities_finance_amount",
    "object": "tlr_note__c",
    "column": "AZ",
    "label": "Dollar Amount Used to Finance Non-Real Estate Activities",
    "page": 66,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric up to two decimal places",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.new_restructured_loan_transaction_id",
    "object": "tlr_note__c",
    "column": "BA",
    "label": "New Originator Transaction ID of Restructured Loan",
    "page": 67,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Loan Status = RESTRUCT."
    ],
    "format": "Response must be text",
    "validations": [
      "Information provided must match a current or previously submitted Originator Transaction ID. (All previously submitted IDs by the Organization regardless of the associated Project.)"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.days_delinquent",
    "object": "tlr_note__c",
    "column": "BB",
    "label": "Days Delinquent",
    "page": 67,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, Debt with Equity or OTHER."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.number_of_60_days_or_more_delinquent",
    "object": "tlr_note__c",
    "column": "BC",
    "label": "Number of Times 60 Days or More Delinquent",
    "page": 67,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, Debt with Equity or OTHER."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Number of Times 60 Days or More Delinquent must be equal to or greater than the value reported the previous year."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.number_of_times_the_loan_restructured",
    "object": "tlr_note__c",
    "column": "BD",
    "label": "Number of Times the Loan was Restructured",
    "page": 68,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, Debt with Equity or OTHER."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Number of Times the Loan was Restructured must be equal to or greater than the value reported the previous year."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.amount_charged_off",
    "object": "tlr_note__c",
    "column": "BE",
    "label": "Amount Charged Off",
    "page": 68,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, Debt with Equity, or OTHER."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Reject if Transaction Type = Equity or if Loan Status = Active.",
      "Amount Charged Off + Amount Recovered must be less than or equal to Original Loan/Investment Amount."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.amount_recovered",
    "object": "tlr_note__c",
    "column": "BF",
    "label": "Amount Recovered",
    "page": 68,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Term Loan, Line of Credit, Debt with Equity or OTHER and Loan Status = ACTIVEEND, CLOSED, SOLD, CHARGED, REFIN, or RESTRUCT."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Amount Recovered must be equal to or greater than the value reported the previous year."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.actual_rate_of_return",
    "object": "tlr_note__c",
    "column": "BG",
    "label": "Actual Rate of Return",
    "page": 69,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Transaction Type = Equity Investment"
    ],
    "format": "Response must be numeric format up to three decimals",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.projected_residual_value_of_qlici",
    "object": "tlr_note__c",
    "column": "BH",
    "label": "Projected Residual Value of QLICI that May be Obtained by the QALICB and/or QALICB Affiliate",
    "page": 69,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB and Date Originated is > 12/31/2010."
    ],
    "format": "Response must be numeric",
    "validations": [
      "When Loan Status = CLOSED, please place the final value of the QLICI obtained by the QALICB and/or QALICB Affiliate through a put/call option or other arrangement."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_note.type_of_business_loan",
    "object": "tlr_note__c",
    "column": "BI",
    "label": "Type of Business Loan",
    "page": 70,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS, MICRO and Date Originated is > 10/01/2023."
    ],
    "format": null,
    "validations": [
      "Note that investments in real estate structures cannot be included as \"business fixed capital\" and instead must be reported in the TLR data point for \"Purpose\" by selecting the appropriate category. For example, \"Real Estate – Construction/Permanent/Acquisition w/o Rehab – Commercial,\" or \"Real Estate – Rehabilitation – Commercial,\" etc."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {}
  },
  {
    "fieldCode": "tlr_project.project_number",
    "object": "tlr_project__c",
    "column": "B",
    "label": "Project Number",
    "page": 71,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Report the TLR Project Number",
      "If you receive the following error \"This identifier already exists. To update, please use a different link\" when uploading your TLR file please contact the AMIS Help Desk at AMIS@cdfi.treas.gov for help."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.qlici_type",
    "object": "tlr_project__c",
    "column": "C",
    "label": "QLICI Type",
    "page": 72,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [
      "Nonprofit businesses (except CDEs) and Advanced Purchases = QALICB.",
      "Exclude loan purchases (except Advance Purchases), Financial Counseling, and Other Services (FCOS)."
    ],
    "options": [
      "CDE",
      "QALICB"
    ],
    "optionsCertain": true,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false,
    "optionLabels": {
      "CDE": "CDE",
      "QALICB": "QALICB"
    }
  },
  {
    "fieldCode": "tlr_project.investee_type",
    "object": "tlr_project__c",
    "column": "D",
    "label": "Investee Type",
    "page": 72,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [
      "If QLICI Type = CDE then Investee Type must = CDE.",
      "If QLICI Type = QALICB then Investee Type must = BUS."
    ],
    "options": [
      "BUS",
      "CDE"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "BUS": "Business",
      "CDE": "CDE"
    }
  },
  {
    "fieldCode": "tlr_project.multi_cde_project_id",
    "object": "tlr_project__c",
    "column": "E",
    "label": "Multi-CDE Project ID",
    "page": 73,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if TLR Project is part of Multi-CDE Project."
    ],
    "format": "Response must be a valid project number generated by AMIS under the Multi-CDE Project",
    "validations": [
      "Additional guidance can be found in the Multi-CDE section of AMIS."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.project_results_from_investment_in_cde",
    "object": "tlr_project__c",
    "column": "F",
    "label": "Project Results from Investment CDE",
    "page": 73,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be Yes or No",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.associated_project_number",
    "object": "tlr_project__c",
    "column": "G",
    "label": "Associated Project ID",
    "page": 73,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Project Results from Investment CDE = Yes; and QLICI Type = QALICB."
    ],
    "format": null,
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.fiscal_year",
    "object": "tlr_project__c",
    "column": "H",
    "label": "Fiscal Year",
    "page": 73,
    "mandatory": true,
    "conditions": [],
    "format": "Date Format yyyy",
    "validations": [
      "Mandatory Field. Date Format yyyy",
      "Automatically populated field.",
      "This field will only populate when the user has certified the TLR object."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {}
  },
  {
    "fieldCode": "tlr_project.total_project_cost",
    "object": "tlr_project__c",
    "column": "I",
    "label": "Total Project Cost",
    "page": 76,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Include all sources of financing as well as the CDE's portion of the financing.",
      "Response cannot be less than:",
      "Total Project Cost >=Total Project Cost Public Sources",
      "Total Project Cost >=Total Project Cost Private Investment",
      "Total Project Cost >=Total Project Cost Other CDE's + Original Loan/Investment Amount",
      "Total Project Cost >=Total Project Cost Public Sources + Total Project Cost Other CDE's + Original Loan Investment Amount + Total Project Cost Private Investment"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.total_project_cost_public_sources",
    "object": "tlr_project__c",
    "column": "J",
    "label": "Total Project Cost Public Sources",
    "page": 76,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Date Originated > 12/31/2022."
    ],
    "format": "Response must be in dollar amount.",
    "validations": [
      "Include federal, state, and local government funds, including funding derived from other tax credits (state and federal) used to directly finance the NMTC project and that were not part of the leverage structure.",
      "Exclude foundation grants and NMTC funds.",
      "If public sources are being bridged by other types of capital, then those must be included in the dollar amount if the public source is known at the time of closing."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.total_project_cost_other_cdes",
    "object": "tlr_project__c",
    "column": "K",
    "label": "Total Project Cost Other CDE",
    "page": 76,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Date Originated > 12/31/2009."
    ],
    "format": "Response must be in dollar amount.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.total_project_cost_private_investment",
    "object": "tlr_project__c",
    "column": "L",
    "label": "Total Project Cost Private Investment",
    "page": 77,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Date Originated > 12/31/2009."
    ],
    "format": "Response must be in dollar amount.",
    "validations": [
      "Exclude all investments utilizing QEI proceeds."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.estimated_annual_net_operating_income",
    "object": "tlr_project__c",
    "column": "M",
    "label": "Estimated Annual Net Operating Income",
    "page": 77,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if Date Originated > 10/01/2023."
    ],
    "format": "Response must be in dollar amount.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.loan_to_value_ratio",
    "object": "tlr_project__c",
    "column": "N",
    "label": "Loan-to-Value Ratio",
    "page": 77,
    "mandatory": false,
    "conditions": [
      "Conditionally required if one or more financial notes associated with this project has a Transaction Type = Term Loan."
    ],
    "format": "Response must be => 0 AND <=500.",
    "validations": [
      "Enter the percentage as a numeric ratio (i.e., if response is 125%, enter 125).",
      "Exclude unsecured loans from calculations."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.projected_debt_service_coverage_ratio",
    "object": "tlr_project__c",
    "column": "O",
    "label": "Projected Debt Service Coverage Ratio",
    "page": 78,
    "mandatory": false,
    "conditions": [
      "Conditionally required if one or more financial notes associated with this project has a Transaction Type = Term Loan."
    ],
    "format": "Response must be numeric up to three decimal places OR NA",
    "validations": [
      "Enter the percentage as a numeric ratio (i.e., if response is 125%, enter 1.25).",
      "The value entered must be => 0 AND <=5."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.loan_loss_reserve_requirement",
    "object": "tlr_project__c",
    "column": "P",
    "label": "Loan Loss Reserve Requirement",
    "page": 78,
    "mandatory": false,
    "conditions": [
      "Conditionally required if one or more financial notes associated with this project has a Transaction Type = Term Loan."
    ],
    "format": "Response must be numeric up to three decimal places OR NA",
    "validations": [
      "Enter the percentage as a whole number (i.e., if response is 25%, enter 25).",
      "The Loan Loss Reserve Requirement must be => 0 AND <=100."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.client_id",
    "object": "tlr_project__c",
    "column": "Q",
    "label": "Client ID",
    "page": 80,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be text up to 20 characters",
    "validations": [
      "Do not use names, social security numbers, or any other personal identifying information."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.investee_tin",
    "object": "tlr_project__c",
    "column": "R",
    "label": "Investee TIN",
    "page": 80,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = CDE."
    ],
    "format": "Response must be numeric",
    "validations": [
      "The Investee TIN and Investee CDE must belong to the same organization."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.investee_cde_certification_number",
    "object": "tlr_project__c",
    "column": "S",
    "label": "Investee CDE Certification Number",
    "page": 80,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = CDE."
    ],
    "format": "Response must be numeric",
    "validations": [
      "The Investee CDE Certification Number must be a valid CDE Certification Number.",
      "The Investee TIN and Investee CDE must belong to the same organization."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.date_business_established",
    "object": "tlr_project__c",
    "column": "T",
    "label": "Date Business Established",
    "page": 80,
    "mandatory": false,
    "conditions": [],
    "format": "mm/dd/yyyy",
    "validations": [
      "Optional Field.",
      "Date Business Established must be >= to Date Originated.",
      "See the Date Formatting section for more information."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.entity_structure",
    "object": "tlr_project__c",
    "column": "U",
    "label": "Entity Structure",
    "page": 81,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Date Originated is after 12/31/2010."
    ],
    "format": null,
    "validations": [],
    "options": [
      "NONPROFIT",
      "FORPROFIT",
      "TRIBAL",
      "OTHER"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NONPROFIT": "Nonprofit or Not-for-Profit",
      "FORPROFIT": "For-Profit",
      "TRIBAL": "Tribal or Village Government",
      "OTHER": "whether or not it has been federally recognized"
    }
  },
  {
    "fieldCode": "tlr_project.minority_owned_or_controlled",
    "object": "tlr_project__c",
    "column": "V",
    "label": "Minority-Owned or Controlled Businesses",
    "page": 81,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [
      "Required for TLR Notes originated on or after 10/01/2023.",
      "If the business is a for-profit entity, report whether at least 51% of the owners are minorities.",
      "If the business is a nonprofit entity, report whether at least 51% of its Board of Directors are minorities.",
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report minority-controlled status for the parent business."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.native_owned_or_controlled_businesses",
    "object": "tlr_project__c",
    "column": "W",
    "label": "Native American-Owned or Controlled Businesses",
    "page": 82,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [
      "Required for TLR Notes originated on or after 10/01/2023.",
      "If the business is a for-profit entity, report whether at least 51% of the owners are Native American.",
      "If the business is a nonprofit entity, report whether at least 51% of its Board of Directors are Native American.",
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report Native American-controlled status for the parent business."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.women_owned_or_controlled",
    "object": "tlr_project__c",
    "column": "X",
    "label": "Women Owned or Controlled",
    "page": 82,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Investee Type = BUS."
    ],
    "format": "Response must be YES or NO",
    "validations": [
      "If the business is a for-profit entity, report whether at least 51% of the owners are women.",
      "If the business is a nonprofit entity, report whether at least 51% of its Board of Directors are women."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.low_income_owned_or_controlled",
    "object": "tlr_project__c",
    "column": "Y",
    "label": "Low-Income Owned or Controlled",
    "page": 82,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Investee Type = BUS."
    ],
    "format": "Response must be YES or NO",
    "validations": [
      "If the business is a for-profit entity, report whether at least 51% of its equity ownership (or the equivalent in limited liability companies) interest being owned by one or more Low-Income Person.",
      "If the business is a nonprofit entity, report whether at least 51% of its Board of Directors (i.e., Governing Board) consists of individuals who are Low-Income Persons."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.race",
    "object": "tlr_project__c",
    "column": "Z",
    "label": "Race",
    "page": 83,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Investee Type = BUS."
    ],
    "format": null,
    "validations": [
      "If there is more than one investee/borrower, select the race of the primary investee/borrower.",
      "If there is more than one primary investee/borrower, select the race of one of them.",
      "If the investee/borrower is of mixed race, report one of the races.",
      "If the investee/borrower did not provide their information, report NG."
    ],
    "options": [
      "AMIND",
      "ALASKAN",
      "ASIAN",
      "BLACK",
      "HAWAIIAN",
      "PACIFIC",
      "WHITE",
      "OTHER",
      "NG",
      "NA"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "AMIND": "American Indian",
      "ALASKAN": "Alaskan Native",
      "ASIAN": "Asian",
      "BLACK": "Black or African American",
      "HAWAIIAN": "Native Hawaiian",
      "PACIFIC": "Other Pacific Islander",
      "WHITE": "White",
      "OTHER": "Other",
      "NG": "Not Given",
      "NA": "Not Applicable"
    }
  },
  {
    "fieldCode": "tlr_project.hispanic_origin",
    "object": "tlr_project__c",
    "column": "AA",
    "label": "Hispanic Origin",
    "page": 84,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Investee Type = BUS."
    ],
    "format": null,
    "validations": [
      "If there is more than one investee/borrower, respond for the primary investee/borrower.",
      "If the investee/borrower did not provide their information, report NG."
    ],
    "options": [
      "YES",
      "NO",
      "NG",
      "NA"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "YES": "Yes",
      "NO": "No",
      "NG": "Not Given",
      "NA": "Not Applicable"
    }
  },
  {
    "fieldCode": "tlr_project.business_description_primary",
    "object": "tlr_project__c",
    "column": "AB",
    "label": "Business Description – Primary",
    "page": 85,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB (Investee Type = BUS)."
    ],
    "format": null,
    "validations": [
      "If QLICI Type = CDE then Business Description – Primary must = OTHER."
    ],
    "options": [
      "OFFICE SPACE",
      "INDUSTRIAL",
      "HOUSING",
      "HEALTHCARE",
      "COMMUNITY",
      "ARTS/CULTURE",
      "RETAIL",
      "MIXED-USE",
      "BUSINESSS SERVICES",
      "UTILITIES/ENERGY",
      "GENERATION",
      "INFRASTRUCTURE",
      "OTHER"
    ],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "OFFICE SPACE": "Includes financial, professional, scientific, management, business, or",
      "INDUSTRIAL": "warehousing space",
      "HOUSING": "Includes for-sale and for-rent housing",
      "HEALTHCARE": "Healthcare services",
      "COMMUNITY": "Multi-Service Community Organization/Social Services",
      "ARTS/CULTURE": "Includes facilities or space for the performing arts, cultural,",
      "RETAIL": "Consumer retail services",
      "MIXED-USE": "Includes combinations of office/retail, housing, and community spaces",
      "BUSINESSS SERVICES": "Business-to-business services",
      "UTILITIES/ENERGY": "Infrastructure",
      "OTHER": "Other"
    }
  },
  {
    "fieldCode": "tlr_project.business_description_narrative",
    "object": "tlr_project__c",
    "column": "AC",
    "label": "Business Description – Narrative",
    "page": 86,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB (Investee = BUS)."
    ],
    "format": "Response must be text",
    "validations": [
      "Description cannot exceed 255 characters."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.naics_code",
    "object": "tlr_project__c",
    "column": "AD",
    "label": "NAICS",
    "page": 86,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB Guidance:"
    ],
    "format": "Response must be numeric",
    "validations": [
      "For investments in leased buildings, the NAICS code for the end user of the leased building must be reported. Avoid using the NAICS codes for Lessors of Real Estate (i.e., six-digit NAICS codes beginning with 531).",
      "To determine the NAICS code for the QALICB financed, go to https://www.census.gov/naics/ and use the keyword search for the latest version of NAICS.",
      "Please note that the NAICS code must match the business described in the Business Description field."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.annual_gross_revenue_loan_investment",
    "object": "tlr_project__c",
    "column": "AE",
    "label": "Annual Gross Revenue from Business Operations at Time of Loan/Investment",
    "page": 86,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB, regardless of Purpose (e.g., Business or Real Estate)."
    ],
    "format": "Response must be numeric",
    "validations": [
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report the revenue of the parent business."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.annual_gross_revenue_reporting_period",
    "object": "tlr_project__c",
    "column": "AF",
    "label": "Reporting Period",
    "page": 87,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB, regardless of Purpose (e.g., Business or Real Estate)."
    ],
    "format": "Response must be numeric",
    "validations": [
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back the property to that parent business, report the revenue of the parent business."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.jobs_at_time_of_loan_investment",
    "object": "tlr_project__c",
    "column": "AG",
    "label": "Jobs at Time of Loan/Investment",
    "page": 90,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = Business or Micro."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Reject if Purpose is Real Estate or Other",
      "Exclude construction jobs.",
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report jobs for the parent business."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.projected_jobs_construction",
    "object": "tlr_project__c",
    "column": "AH",
    "label": "Projected FTE Construction",
    "page": 90,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = any Real Estate option."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude induced FTE jobs.",
      "Include direct jobs only.",
      "The number of jobs must not change after the transaction's initial year of being reported.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project-Outcomes section.",
      "User may enter a \"0\" in this field if it does not apply."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.projected_permanent_jobs_financed",
    "object": "tlr_project__c",
    "column": "AI",
    "label": "Projected FTE Jobs - Financed Businesses",
    "page": 91,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS or MICRO."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude construction and induced FTE jobs.",
      "Include direct jobs only.",
      "The number of jobs must not change after the transaction's initial year of being reported.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project - Outcomes section.",
      "User may enter a \"0\" in this field if it does not apply."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.projected_permanent_jobs_tenant",
    "object": "tlr_project__c",
    "column": "AJ",
    "label": "Projected FTE Jobs - Tenant Businesses",
    "page": 91,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude construction and induced FTE jobs.",
      "Include direct jobs only.",
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report projected FTE permanent jobs to be created and/or retained at parent business.",
      "The number of jobs must not change after the transaction's initial year of being reported.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project - Outcomes section.",
      "User may enter a \"0\" in this field if it does not apply.",
      "Include owner-occupied businesses."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.actual_jobs_created_financed",
    "object": "tlr_project__c",
    "column": "AK",
    "label": "Actual FTE Jobs - Financed Businesses",
    "page": 92,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS or MICRO."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude construction and induced FTE jobs.",
      "Include direct jobs only.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project - Outcomes section.",
      "Note that you will not be able to change the Actual Jobs information once it is entered.",
      "This field can be left blank and filled out in the future if all projected job fields are filled out.",
      "This field must be reported within 36 months of origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.actual_jobs_created_construction",
    "object": "tlr_project__c",
    "column": "AL",
    "label": "Actual FTE Construction Jobs",
    "page": 92,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = any Real Estate option."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude induced FTE jobs.",
      "Include direct jobs only.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project - Outcomes section.",
      "Note that you will not be able to change the Actual Jobs information once it is entered.",
      "This field can be left blank and filled out in the future if all projected job fields are filled out.",
      "This field must be reported within 36 months of origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.actual_jobs_created_tenant",
    "object": "tlr_project__c",
    "column": "AM",
    "label": "Actual FTE Jobs - Tenant Businesses",
    "page": 93,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Exclude construction and induced FTE jobs.",
      "Include direct jobs only.",
      "If the QALICB is a single-purpose entity (SPE) created by an operating business to lease back property to that parent business, report actual FTE permanent jobs created and/or retained at parent business.",
      "Values must be entered for either the three Projected Jobs fields or the three Actual Job fields in the Project - Outcomes section.",
      "Note that you will not be able to change the Actual Jobs information once it is entered.",
      "This field can be left blank and filled out in the future if all projected job fields are filled out.",
      "This field must be reported within 36 months of origination.",
      "Include owner-occupied businesses"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.source_of_job_estimates",
    "object": "tlr_project__c",
    "column": "AN",
    "label": "Source of Job Estimates",
    "page": 93,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS, MICRO, or any Real Estate option."
    ],
    "format": null,
    "validations": [],
    "options": [
      "NEWFINANCING",
      "WAGEDATA",
      "ECONOMICIMPACT",
      "RULEOFTHUMB",
      "OTHER",
      "NA"
    ],
    "optionsCertain": true,
    "callouts": [],
    "multiSelect": false,
    "optionLabels": {
      "NEWFINANCING": "New hires that the project business expects to be able to make as a",
      "WAGEDATA": "Estimates based on state or local wage data and projected wage and",
      "ECONOMICIMPACT": "Estimates based on economic impact modeling systems such as",
      "RULEOFTHUMB": "Estimates based on developers \"rules of thumb\" about jobs created",
      "OTHER": "Other",
      "NA": "Not Applicable"
    }
  },
  {
    "fieldCode": "tlr_project.source_of_job_estimates_other",
    "object": "tlr_project__c",
    "column": "AO",
    "label": "Source of Job Estimates – Other",
    "page": 94,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Source of Job Estimates = OTHER."
    ],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.job_quality_measure",
    "object": "tlr_project__c",
    "column": "AP",
    "label": "Job Quality Measure",
    "page": 94,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS, MICRO, or any Real Estate option and Date Originated ≥ 10/01/2023."
    ],
    "format": null,
    "validations": [
      "Report within 36 months of loan origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": true,
    "optionLabels": {}
  },
  {
    "fieldCode": "tlr_project.number_of_quality_jobs",
    "object": "tlr_project__c",
    "column": "AQ",
    "label": "Number of Quality Jobs",
    "page": 95,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Jobs Quality Measure is not \"NA\" and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report the total number of unique FTEs. FTEs that offer more than one measure of job quality should be counted only once.",
      "Report within 36 months of loan origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.job_accessibility_measure",
    "object": "tlr_project__c",
    "column": "AR",
    "label": "Jobs Accessibility Measure",
    "page": 96,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Purpose = BUSINESS, MICRO, or any Real Estate option and Date Originated ≥ 10/01/2023."
    ],
    "format": null,
    "validations": [
      "Report within 36 months of loan origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": true,
    "optionLabels": {}
  },
  {
    "fieldCode": "tlr_project.number_of_accessible_jobs",
    "object": "tlr_project__c",
    "column": "AS",
    "label": "Number of Accessible Jobs",
    "page": 97,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Accessible Jobs Measures is not \"NA\" and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report the total number of unique FTEs. FTEs that offer more than one measure of job accessibility should be counted only once.",
      "Report within 36 months of loan origination."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "annual_update",
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.square_feet_of_real_estate_manufacture",
    "object": "tlr_project__c",
    "column": "AT",
    "label": "Square Feet of Real Estate – Industrial/Manufacturing",
    "page": 98,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.square_feet_of_real_estate_office",
    "object": "tlr_project__c",
    "column": "AU",
    "label": "Square Feet of Real Estate – Office",
    "page": 99,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.square_feet_of_real_estate_retail",
    "object": "tlr_project__c",
    "column": "AV",
    "label": "Square Feet of Real Estate – Retail",
    "page": 99,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.housing_units_sale",
    "object": "tlr_project__c",
    "column": "AW",
    "label": "Housing Units – Sale",
    "page": 99,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB"
    ],
    "format": "Response must be numeric",
    "validations": [
      "Housing Units – Sale must be greater than or equal to Affordable Housing Units - Sale."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.housing_units_rental",
    "object": "tlr_project__c",
    "column": "AX",
    "label": "Housing Units – Rental",
    "page": 99,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB"
    ],
    "format": "Response must be numeric",
    "validations": [
      "Housing Units – Rental must be greater than or equal to Affordable Housing Units - Rental."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.affordable_housing_units_sale",
    "object": "tlr_project__c",
    "column": "AY",
    "label": "Affordable Housing Units – Sale",
    "page": 100,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.affordable_housing_units_rental",
    "object": "tlr_project__c",
    "column": "AZ",
    "label": "Affordable Housing Units – Rental",
    "page": 100,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.community_facility",
    "object": "tlr_project__c",
    "column": "BA",
    "label": "Community Facility",
    "page": 100,
    "mandatory": false,
    "conditions": [
      "Conditionally required when Purpose = Real Estate and QLIC Type = QALICB."
    ],
    "format": "Response must be YES, NO, or Don't Know",
    "validations": [
      "Include educational, childcare, healthcare, arts or any other type of community facility."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.capacity_of_educational_community",
    "object": "tlr_project__c",
    "column": "BB",
    "label": "Capacity of Educational Community Facility",
    "page": 100,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Community Facility = YES."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.capacity_of_childcare_community_facility",
    "object": "tlr_project__c",
    "column": "BC",
    "label": "Capacity of Childcare Community Facility",
    "page": 101,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Community Facility = YES."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.capacity_of_healthcare_community",
    "object": "tlr_project__c",
    "column": "BD",
    "label": "Capacity of Healthcare Community Facility",
    "page": 101,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Community Facility = YES."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.capacity_of_arts_center_community",
    "object": "tlr_project__c",
    "column": "BE",
    "label": "Capacity of Arts Center Community Facility",
    "page": 101,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Community Facility = YES."
    ],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.num_served_commercial_goods_or_services",
    "object": "tlr_project__c",
    "column": "BF",
    "label": "Number of People Served by Commercial Goods or Services",
    "page": 101,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report within 36 months of loan origination.",
      "Zero (0) value is allowed.",
      "Follow generally accepted practices for counting people or use the methodology that was described in the NMTC Allocation Application."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.num_served_community_goods_or_services",
    "object": "tlr_project__c",
    "column": "BG",
    "label": "Number of People Served by Community Goods or Services",
    "page": 102,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report within 36 months of loan origination.",
      "Zero (0) value is allowed.",
      "Follow generally accepted practices for counting people or use the methodology that was described in the NMTC Allocation Application."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.num_of_hh_served_infrastructure_services",
    "object": "tlr_project__c",
    "column": "BH",
    "label": "Number of Households Served by Infrastructure Services",
    "page": 102,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report within 36 months of Loan Origination.",
      "Zero (0) value is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.environmental_sustainability_measure",
    "object": "tlr_project__c",
    "column": "BI",
    "label": "Environmental Restoration/Sustainability Outcome Measure",
    "page": 102,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB and Date Originated ≥ 10/01/2023."
    ],
    "format": null,
    "validations": [
      "Report within 36 months of Loan Origination.",
      "NA is allowed."
    ],
    "options": [
      "NA"
    ],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false,
    "optionLabels": {
      "NA": "Not Applicable"
    }
  },
  {
    "fieldCode": "tlr_project.environmental_sustainability_outcome",
    "object": "tlr_project__c",
    "column": "BJ",
    "label": "Quantify Environmental Restoration/Sustainability Outcome",
    "page": 103,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Environmental Restoration/Sustainability Outcome Measure is not \"NA\" and Date Originated ≥ 10/01/2023."
    ],
    "format": "Response must be numeric",
    "validations": [
      "Report within 36 months of Loan Origination.",
      "Zero (0) value is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "thirty_six_month"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.qalicb_type",
    "object": "tlr_project__c",
    "column": "BK",
    "label": "QALICB Type",
    "page": 103,
    "mandatory": false,
    "conditions": [
      "Conditionally required if QLICI Type = QALICB."
    ],
    "format": null,
    "validations": [],
    "options": [
      "RE",
      "NRE",
      "SPE"
    ],
    "optionsCertain": true,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false,
    "optionLabels": {
      "RE": "Real Estate QALICB",
      "NRE": "Non-Real Estate QALICB",
      "SPE": "Special Purpose Entity QALICB"
    }
  },
  {
    "fieldCode": "tlr_project.nmtc_eligibility_criteria",
    "object": "tlr_project__c",
    "column": "BL",
    "label": "NMTC Eligibility Criteria",
    "page": 104,
    "mandatory": true,
    "conditions": [],
    "format": null,
    "validations": [],
    "options": [
      "TARGETPOP",
      "HIGHMIGRATION",
      "LIC-TRACTS"
    ],
    "optionsCertain": true,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false,
    "optionLabels": {
      "TARGETPOP": "Targeted Population",
      "HIGHMIGRATION": "High Migration Rural County",
      "LIC-TRACTS": "Low-Income Community Census Tract"
    }
  },
  {
    "fieldCode": "tlr_project.related_entity",
    "object": "tlr_project__c",
    "column": "BM",
    "label": "Related Entity",
    "page": 104,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.upfront_fees_to_investors",
    "object": "tlr_project__c",
    "column": "BN",
    "label": "Upfront Fees to Investors or Investor Affiliates",
    "page": 106,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all fees or revenue charged prior to or during the close of the QLICI transaction (i.e., origination fees, placement fees, sub-allocation fees, syndication fees, etc.).",
      "This includes any fees or revenue charged before the QEI is made.",
      "An upfront fee or revenue is a one-time charge and is not recurring.",
      "Exclude transaction costs (e.g., legal, financial modeling/projections, audit, tax preparation, and accounting expenses).",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.upfront_fees_to_the_cde_or_cde_affiliate",
    "object": "tlr_project__c",
    "column": "BO",
    "label": "Upfront Fees to the CDE or CDE Affiliate",
    "page": 107,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all fees, revenue, or payments charged prior to or during the close of the QLICI transaction, including any cash, loan or payment received by CDE or CDE Affiliates (e.g., placement fees, sub-allocation fees, syndication fees, etc.). This includes any fees, payments, revenue or loans received by the CDE/CDE affiliate before the QEI is made.",
      "If a CDE or a CDE Affiliate charges a fee for services provided that would normally be considered a project cost (e.g., real estate development consulting, financial consulting by a CDE or a CDE Affiliate, etc.), then such a fee must be reported under this data point.",
      "Do not include any amounts reported in \"Total QEI Proceeds Retained by the CDE or CDE Affiliate.\"",
      "An upfront fee or revenue is a one-time charge and is not recurring.",
      "Exclude transaction costs (e.g., legal, financial modeling/projections, audit, tax preparation, and accounting expenses).",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.upfront_fees_to_unaffiliated_parties",
    "object": "tlr_project__c",
    "column": "BP",
    "label": "Upfront Fees to Unaffiliated Third Parties",
    "page": 107,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include all fees or revenue charged prior to or during the close of the QLICI transaction (e.g., assistance with Allocation Application, identifying/underwriting transactions, managing a portfolio of QLICIs, Allocation Agreement compliance, etc.).",
      "This includes any fees or revenue charged before the QEI is made.",
      "Exclude transaction costs (e.g., legal, financial modeling/projections, audit, tax preparation, and accounting expenses).",
      "An upfront fee or revenue is a one-time charge and is not recurring.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.ongoing_fees_paid_to_investors",
    "object": "tlr_project__c",
    "column": "BQ",
    "label": "Ongoing Fees Paid to Investors or Investor Affiliates",
    "page": 108,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all revenue collected throughout the allocation compliance period (i.e., asset management fees, compliance fees, interest rate spread, loan servicing, etc.)",
      "Exclude transaction costs (e.g., legal, audit, tax preparation, and accounting expenses).",
      "Exclude any ordinary interest or dividend payments passed through to investors.",
      "An ongoing fee is charged after the QLICI is closed and during the seven-year compliance period.",
      "Allocatees must report the total, in aggregate, that will be charged over the seven-year compliance period.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.ongoing_fees_to_the_cde_or_cde_affiliate",
    "object": "tlr_project__c",
    "column": "BR",
    "label": "Ongoing Fees to the CDE or CDE Affiliate",
    "page": 108,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all fees or revenue collected throughout the allocation compliance period (e.g., asset management fees, compliance fees, interest rate spread, loan servicing fees, Allocation Agreement compliance, etc.).",
      "Exclude transaction costs (e.g., legal, audit, tax preparation, and accounting expenses).",
      "Exclude any ordinary interest or dividend payments passed through to investors. An ongoing fee or revenue is charged after the QLICI transaction is closed and during the seven-year compliance period.",
      "Allocatees must report the total, in aggregate, that will be charged over the seven-year compliance period.",
      "Include fees paid from QLICI interest if the fee represents a compensation mechanism (e.g., interest rate spread). Do not include ordinary interest payments passed through to investors.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.ongoing_fees_to_unaffiliated_parties",
    "object": "tlr_project__c",
    "column": "BS",
    "label": "Ongoing Fees to Unaffiliated Third Parties",
    "page": 109,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all revenue collected throughout the allocation compliance period (e.g., asset management fees, compliance fees, loan servicing, Allocation Agreement compliance, etc.).",
      "Exclude transaction costs (e.g., legal, audit, tax preparation, and accounting expenses).",
      "An ongoing fee or revenue is charged after the QLICI transaction is closed and during the seven-year compliance period.",
      "Allocatees must report the total, in aggregate, that will be charged over the seven-year compliance period.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.total_qei_proceeds_retained_by_the_cde",
    "object": "tlr_project__c",
    "column": "BT",
    "label": "Total QEI Proceeds Retained by the CDE or CDE Affiliate",
    "page": 109,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "QEI proceeds retained by the CDE + QLICIs + Loan Loss Reserves = QEI.",
      "Do not include any amounts included in \"Upfront Fees to the CDE or CDE Affiliate.\"",
      "Do not include amounts set aside for loan loss reserves. These are reported separately in the Loan Loss Reserve Requirement data point.",
      "Fees must be in dollar amounts. A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.back_end_fees_to_investors",
    "object": "tlr_project__c",
    "column": "BU",
    "label": "Back-end Fees to Investors or Investor Affiliates",
    "page": 110,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all revenue collected at the end of or after the seven year compliance period (e.g., success, residuals, exit fees, carried interest, etc.).",
      "Exclude transaction costs (e.g., legal, audit, tax preparation, and accounting expenses associated with exiting an NMTC transaction).",
      "A back-end fee or revenue is a one-time charge and not recurring.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.back_end_fees_to_cde_or_cde_affiliates",
    "object": "tlr_project__c",
    "column": "BV",
    "label": "Back-end to CDE or CDE Affiliates",
    "page": 110,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all fees, revenue, or repayments collected at the end of or after the seven- year compliance period retained by the CDE or CDE Affiliates (e.g., success, residuals, loan repayments, reserves, donations, exit fees, carried interest, Allocation Agreement reporting and compliance, etc.). Exclude third-party transaction costs paid to parties not affiliated to CDE (e.g., legal, audit, tax preparation, and accounting expenses associated with exiting an NMTC transaction).",
      "Exclude transaction costs (e.g., legal, audit, tax preparation, and accounting expenses associated with exiting an NMTC transaction).",
      "A back-end fee or revenue is a one-time charge and not recurring.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.back_end_fees_to_unaffiliated_parties",
    "object": "tlr_project__c",
    "column": "BW",
    "label": "Back-end Fees to Unaffiliated Third Parties",
    "page": 111,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all revenue collected at the end of or after the seven-year compliance period (e.g., success, residuals, exit fees, Allocation Agreement compliance, etc.), except for transaction costs.",
      "Exclude transaction costs (e.g., legal, financial modeling/projections, audit, tax preparation, and accounting expenses associated with exiting an NMTC transaction).",
      "A back-end fee or revenue is a one-time charge and not recurring.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.upfront_transaction_costs",
    "object": "tlr_project__c",
    "column": "BX",
    "label": "Upfront Transaction Costs",
    "page": 111,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all transaction costs collected prior to or during the close of the QLICI transaction paid to parties not affiliated to CDE (e.g., legal, financial modeling/projections, placement fees, syndication fees, audit, tax preparation, and accounting expenses associated with closing an NMTC transaction). If the fees are paid to an affiliate of the CDE, it must be reported under the Upfront Fees to the CDE or CDE Affiliate. Fees must be in dollar amount.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.ongoing_transaction_costs",
    "object": "tlr_project__c",
    "column": "BY",
    "label": "Ongoing Transaction Costs",
    "page": 112,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all transaction costs collected after the QLICI transaction is closed and during the seven- year compliance period (e.g., legal, audit, tax preparation, and accounting expenses).",
      "Applicants must report the total, in aggregate, that will be charged over the seven-year compliance period.",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.back_end_transaction_costs",
    "object": "tlr_project__c",
    "column": "BZ",
    "label": "Back-end Transaction Costs",
    "page": 112,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Mandatory field for TLR Notes originated on or after 10/01/2023.",
      "Include any and all transaction costs collected at the end of or after the seven year compliance period (e.g., legal, audit, tax preparation, and accounting expenses associated with exiting an NMTC transaction).",
      "Fees must be in dollar amounts.",
      "A value of $0 is allowed."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.below_market_interest_rate_at_orig",
    "object": "tlr_project__c",
    "column": "CA",
    "label": "Below Market Interest Rate at Origination",
    "page": 112,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.blended_interest_rate_at_origination",
    "object": "tlr_project__c",
    "column": "CB",
    "label": "Blended Interest Rate at Origination",
    "page": 113,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Below Market Interest Rate at Origination = YES."
    ],
    "format": "Response must be > 0 AND < 100.",
    "validations": [
      "When calculating the blended interest rate, users may treat equity investments as 0% interest loans"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.comparable_blended_interest_rate_at_orig",
    "object": "tlr_project__c",
    "column": "CC",
    "label": "Comparable Blended Interest Rate at Origination",
    "page": 113,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Below Market Interest Rate at Origination = YES."
    ],
    "format": "Response must be numeric up to three decimal places",
    "validations": [
      "Enter the percentage as a whole number (i.e., if the Blended Interest Rate is 2%, enter 2.0).",
      "Comparable Blended Interest Rate at Origination must be greater than Blended Interest Rate at Origination AND ≤ 100."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.lower_than_standard_origination_fees",
    "object": "tlr_project__c",
    "column": "CD",
    "label": "Lower than Standard Origination Fees",
    "page": 113,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.standard_origination_fees_project",
    "object": "tlr_project__c",
    "column": "CE",
    "label": "Standard Origination Fees (Project)",
    "page": 114,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Lower than Standard Origination Fees = YES."
    ],
    "format": "Response must be in dollars up to three decimal places",
    "validations": [
      "Value must be > 0 and ≤ Total Original Loan Amount (at Project level)."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.higher_than_standard_loan_to_value_ratio",
    "object": "tlr_project__c",
    "column": "CF",
    "label": "Higher than Standard Loan-to-Value Ratio",
    "page": 114,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.standard_loan_to_value_ratio",
    "object": "tlr_project__c",
    "column": "CG",
    "label": "Standard Loan to Value Ratio",
    "page": 114,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Higher than Standard Loan to Value Ratio = YES."
    ],
    "format": "Response must be numeric up to three decimal places",
    "validations": [
      "Enter the percentage as a whole number (i.e., if 2%, enter 2.0).",
      "Value must be > 0 AND less than the Loan-to-Value Ratio."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.more_flexible_borrower_credit_standards",
    "object": "tlr_project__c",
    "column": "CH",
    "label": "More Flexible Borrower Credit Standards",
    "page": 114,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.lower_than_standard_debt_service_ratio",
    "object": "tlr_project__c",
    "column": "CI",
    "label": "Lower than Standard Debt Service Coverage Ratio",
    "page": 115,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.standard_debt_service_coverage_ratio",
    "object": "tlr_project__c",
    "column": "CJ",
    "label": "Standard Debt Service Coverage Ratio",
    "page": 115,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Lower than Standard Debt Service Coverage Ratio = YES."
    ],
    "format": "Response must be numeric up to three decimal places",
    "validations": [
      "Must be expressed as a ratio (e.g., if response is 150%, enter 1.5).",
      "Value must be greater than the Projected Debt Service Coverage Ratio AND ≤ 5."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.lower_than_standard_loan_loss_req",
    "object": "tlr_project__c",
    "column": "CK",
    "label": "Lower than Standard Loan Loss Reserve Requirement",
    "page": 115,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES or NO",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.standard_loan_loss_reserve_requirement",
    "object": "tlr_project__c",
    "column": "CL",
    "label": "Standard Loan Loss Reserve Requirement",
    "page": 115,
    "mandatory": false,
    "conditions": [
      "Conditionally required if Lower than Standard Loan Loss Reserve Requirement = YES."
    ],
    "format": "Response must be numeric up to three decimal places",
    "validations": [
      "Enter the percentage as a whole number (i.e., if 25%, enter 25.0).",
      "Value must be greater than the Loan Los -Reserve Requirement AND ≤ 100."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.poverty_greater_than_25_less_than_30",
    "object": "tlr_project__c",
    "column": "CM",
    "label": "Poverty Rates Greater than 25% but less than or equal to 30%",
    "page": 116,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.poverty_rates_greater_than_30",
    "object": "tlr_project__c",
    "column": "CN",
    "label": "Poverty Rates Greater than 30%",
    "page": 116,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.med_inc_less_than_60_of_area_med_inc",
    "object": "tlr_project__c",
    "column": "CO",
    "label": "Median Income Less than or Equal to 60% of Area Median Income",
    "page": 116,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.median_income_60_70_area_median_income",
    "object": "tlr_project__c",
    "column": "CP",
    "label": "Median Income Greater than 60% of Area Median Income but less than 70%",
    "page": 117,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.unemployment_rates_1_25_1_5_nation_avg",
    "object": "tlr_project__c",
    "column": "CQ",
    "label": "Unemployment rates equal to or greater than 1.25 but less than 1.5 times the national average",
    "page": 117,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.unemployment_rates_1_5x_national_average",
    "object": "tlr_project__c",
    "column": "CR",
    "label": "Unemployment rates at least 1.5 times the national average",
    "page": 117,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.designated_for_redevelopment",
    "object": "tlr_project__c",
    "column": "CS",
    "label": "Designated for Redevelopment",
    "page": 117,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.designated_ez_ec_or_rc",
    "object": "tlr_project__c",
    "column": "CT",
    "label": "Designated EZ, EC, or RC",
    "page": 118,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.sba_designated_hub_zone",
    "object": "tlr_project__c",
    "column": "CU",
    "label": "SBA Designated HUB Zone",
    "page": 118,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "Round 1 and Round 2 Allocatees – For a project to qualify as an eligible AHD under this criterion, the project must only be located in an SBA designated HUB Zone.",
      "Round 3, Allocatees and all Allocatees thereafter – For a project to qualify as an eligible AHD under this criteria, the project must be located in an SBA designated HUB Zone and the QLICIs support businesses that obtain HUB Zone certification from the SBA."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.designated_native_american",
    "object": "tlr_project__c",
    "column": "CV",
    "label": "Designated Native American or Alaska Native Area, Hawaiian Homeland, or Redevelopment Area by Tribe or Other Authority",
    "page": 118,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.brownfield_redevelopment_area",
    "object": "tlr_project__c",
    "column": "CW",
    "label": "Brownfield Redevelopment Area",
    "page": 118,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.encompassed_hope_vi_redevelopment_plan",
    "object": "tlr_project__c",
    "column": "CX",
    "label": "Encompassed by HOPE VI Redevelopment Plan",
    "page": 119,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.located_in_a_hot_zone",
    "object": "tlr_project__c",
    "column": "CY",
    "label": "Located in a Hot Zone",
    "page": 119,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "Must be NO or NA if Date Originated is after 12/31/12."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.appalachian_commission_delta_authority",
    "object": "tlr_project__c",
    "column": "CZ",
    "label": "Appalachian Regional Commission or Delta Regional Authority",
    "page": 119,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.colonias",
    "object": "tlr_project__c",
    "column": "DA",
    "label": "Colonias",
    "page": 119,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.medically_underserved_area",
    "object": "tlr_project__c",
    "column": "DB",
    "label": "Medically Underserved Area",
    "page": 120,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.tif_district_or_enterprise_zone_program",
    "object": "tlr_project__c",
    "column": "DC",
    "label": "TIF District or Enterprise Zone Program",
    "page": 120,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [
      "TIF District or Enterprise Zone Program ≠ Designated for Redevelopment."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.high_migration_rural_county",
    "object": "tlr_project__c",
    "column": "DD",
    "label": "High Migration Rural County",
    "page": 120,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.non_metropolitan_census_tract",
    "object": "tlr_project__c",
    "column": "DE",
    "label": "Non-Metropolitan Census Tract",
    "page": 120,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.fema",
    "object": "tlr_project__c",
    "column": "DF",
    "label": "FEMA",
    "page": 121,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.taa_program",
    "object": "tlr_project__c",
    "column": "DG",
    "label": "TAA Program",
    "page": 121,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.food_desert",
    "object": "tlr_project__c",
    "column": "DH",
    "label": "Food Desert",
    "page": 121,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.targeted_populations",
    "object": "tlr_project__c",
    "column": "DI",
    "label": "Targeted Populations",
    "page": 122,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_project.other_areas_of_higher_distress",
    "object": "tlr_project__c",
    "column": "DJ",
    "label": "Other Areas of Higher Distress",
    "page": 122,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be YES, NO, or NA",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_number",
    "object": "tlr_address__c",
    "column": "B",
    "label": "Project Number",
    "page": 123,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric, up to eight digits",
    "validations": [
      "Project Number must match a Project Number reported on the TLR Project tab."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.census_vintage_year",
    "object": "tlr_address__c",
    "column": "C",
    "label": "Census Vintage Year",
    "page": 123,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.multi_cde_project_id",
    "object": "tlr_address__c",
    "column": "D",
    "label": "Multi-CDE Project Number",
    "page": 124,
    "mandatory": false,
    "conditions": [
      "Conditionally Required if the TLR Project that the TLR Address is being entered for is part of a Multi-CDE Project."
    ],
    "format": "Response must be a valid project number generated by AMIS under the Multi-CDE Project",
    "validations": [
      "Additional guidance can be found in the Multi-CDE section of AMIS."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_street_address_line_1",
    "object": "tlr_address__c",
    "column": "E",
    "label": "Investee Street Address Line 1",
    "page": 124,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Field is Mandatory unless one of the following two conditions are met:"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_street_address_line_2",
    "object": "tlr_address__c",
    "column": "F",
    "label": "Investee Street Address Line 2",
    "page": 124,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Optional Field.",
      "No post office boxes or rural routes."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_city",
    "object": "tlr_address__c",
    "column": "G",
    "label": "Investee City",
    "page": 125,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Field is Mandatory unless one of the following two conditions are met: o Investee Longitude and Latitude are populated; OR o The Investee State is a U.S. territory—Puerto Rico (PR), America Samoa (AS), Guam (GU), the Commonwealth of the Northern Mariana Islands (MP), or the United States Virgin Island (VI), in which case the Investee City MUST NOT be entered."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_state",
    "object": "tlr_address__c",
    "column": "H",
    "label": "Investee State",
    "page": 125,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_zip_code",
    "object": "tlr_address__c",
    "column": "I",
    "label": "Investee Zip Code",
    "page": 125,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Field is Mandatory unless one of the following two conditions is met: o Investee Longitude and Latitude are populated; OR o The Investee State is a U.S. territory—Puerto Rico (PR), America Samoa (AS), Guam (GU), the Commonwealth of the Northern Mariana Islands (MP) or the U.S. Virgin Island (VI), in which case the Investee ZIP Code MUST NOT be entered."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_zip_code_4",
    "object": "tlr_address__c",
    "column": "J",
    "label": "Investee Zip Code +4",
    "page": 126,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Optional Field."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_fips_code",
    "object": "tlr_address__c",
    "column": "K",
    "label": "Investee FIPS Code",
    "page": 126,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Optional Field.",
      "FIPS Code: The 11-digit Federal Information Processing Standards code, made up of the State, County, and Tract Code. To find a FIPS Code, visit here.",
      "When entering FIPS Codes in AMIS, use the format: 11001010700.",
      "As of December 2023, AMIS has been updated with 2020 Census tract data. Please use the most current census information when obtaining and reporting FIPS Codes."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_longitude_x_coordinate",
    "object": "tlr_address__c",
    "column": "L",
    "label": "Investee Longitude",
    "page": 126,
    "mandatory": false,
    "conditions": [
      "Conditionally required if primary address fields are not entered OR if location is within the five U.S. territories (i.e., Puerto Rico [PR], American Samoa [AS], Guam [GU], U.S. Virgin Islands [VI], or Northern Mariana Islands [MP])."
    ],
    "format": "Response must be a valid longitude for the state or territory reported.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.investee_latitude_y_coordinate",
    "object": "tlr_address__c",
    "column": "M",
    "label": "Investee Latitude",
    "page": 127,
    "mandatory": false,
    "conditions": [
      "Conditionally required if primary address fields are not entered OR if location is within the five U.S. territories (i.e., Puerto Rico [PR], American Samoa [AS], Guam [GU], U.S. Virgin Islands [VI], or Northern Mariana Islands [MP])."
    ],
    "format": "Response must be a valid latitude for the state or territory reported.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_street_address_line_1",
    "object": "tlr_address__c",
    "column": "N",
    "label": "Project Street Address Line 1",
    "page": 128,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Field is Mandatory unless one of the following two conditions are met:"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_street_address_line_2",
    "object": "tlr_address__c",
    "column": "O",
    "label": "Project Street Address Line 2",
    "page": 128,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Optional Field.",
      "No Post Office Boxes or Rural Routes."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_city",
    "object": "tlr_address__c",
    "column": "P",
    "label": "Project City",
    "page": 129,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be text",
    "validations": [
      "Field is Mandatory unless one of the following two conditions are met:"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_state",
    "object": "tlr_address__c",
    "column": "Q",
    "label": "Project State",
    "page": 129,
    "mandatory": true,
    "conditions": [],
    "format": "Response must be text",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_zip_code",
    "object": "tlr_address__c",
    "column": "R",
    "label": "Project Zip Code",
    "page": 129,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Field is mandatory unless one of the following two conditions is met:"
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_zip_code_4",
    "object": "tlr_address__c",
    "column": "S",
    "label": "Project Zip Code +4",
    "page": 129,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Optional Field."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [
      "compliance_check"
    ],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_fips_code",
    "object": "tlr_address__c",
    "column": "T",
    "label": "Project FIPS Code",
    "page": 130,
    "mandatory": false,
    "conditions": [],
    "format": "Response must be numeric",
    "validations": [
      "Optional Field.",
      "FIPS Code: The 11-digit Federal Information Processing Standards code, made up of the State, County, and Tract Code. To find a FIPS Code, visit here.",
      "When entering FIPS Codes in AMIS, use the format: 11001010700.",
      "As of December 2023, AMIS has been updated with 2020 Census tract data. Please use the most current census information when obtaining and reporting FIPS Codes."
    ],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_longitude_x_coordinate",
    "object": "tlr_address__c",
    "column": "U",
    "label": "Project Longitude",
    "page": 130,
    "mandatory": false,
    "conditions": [
      "Conditionally required if primary address fields are not entered OR if location is within the five U.S. territories (i.e., Puerto Rico [PR], American Samoa [AS], Guam [GU], U.S. Virgin Islands [VI], or Northern Mariana Islands [MP])."
    ],
    "format": "Response must be a valid longitude for the state or territory reported.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  },
  {
    "fieldCode": "tlr_address.project_latitude_y_coordinate",
    "object": "tlr_address__c",
    "column": "V",
    "label": "Project Latitude",
    "page": 130,
    "mandatory": false,
    "conditions": [
      "Conditionally required if primary address fields are not entered OR if location is within the five U.S. territories (i.e., Puerto Rico [PR], American Samoa [AS], Guam [GU], U.S. Virgin Islands [VI], or Northern Mariana Islands [MP])."
    ],
    "format": "Response must be a valid latitude for the state or territory reported.",
    "validations": [],
    "options": [],
    "optionsCertain": false,
    "callouts": [],
    "multiSelect": false
  }
];
