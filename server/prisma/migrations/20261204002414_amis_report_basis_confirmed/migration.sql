-- The annual AMIS report's 180-day deadline is stated in the CDFI Fund's TLR guidance
-- (May 2026, pp.8–9), so obligations created from the template no longer need confirming.
-- Only rows still carrying the template's exact text are changed; edited ones are left alone.
UPDATE "cde_obligations"
SET "basis" = 'TLR guidance (May 2026) pp.8–9 · Final Certification due within 180 days after fiscal year end'
WHERE "kind" = 'annual_amis_report' AND "basis" = 'Allocation Agreement · 180 days after fiscal year end (template — confirm)';
