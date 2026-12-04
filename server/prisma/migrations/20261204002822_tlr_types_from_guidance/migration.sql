-- TLR field types corrected to what the CDFI Fund's TLR guidance (May 2026) states, where the
-- sample workbook had led the catalog to infer text.

-- YES/NO(/NA) fields become boolean. YES/NO move to value_boolean; NA stays in value_text,
-- which is how boolean fields that allow NA are stored.
UPDATE "structured_values" sv
SET "value_boolean" = (upper(trim(sv."value_text")) IN ('YES', 'Y', 'TRUE')), "value_text" = NULL
FROM "field_definitions" fd
WHERE sv."field_definition_id" = fd."id"
  AND fd."field_code" IN (
    'tlr_note.below_market_interest_rate_origination',
    'tlr_note.longer_than_period_interest_only_payment',
    'tlr_note.longer_than_standard_amortization_period',
    'tlr_project.native_owned_or_controlled_businesses',
    'tlr_project.located_in_a_hot_zone',
    'tlr_project.medically_underserved_area',
    'tlr_project.food_desert')
  AND upper(trim(sv."value_text")) IN ('YES', 'NO', 'Y', 'N', 'TRUE', 'FALSE');

UPDATE "field_definitions" SET "data_type" = 'boolean'
WHERE "field_code" IN (
  'tlr_note.below_market_interest_rate_origination',
  'tlr_note.longer_than_period_interest_only_payment',
  'tlr_note.longer_than_standard_amortization_period',
  'tlr_project.native_owned_or_controlled_businesses',
  'tlr_project.located_in_a_hot_zone',
  'tlr_project.medically_underserved_area',
  'tlr_project.food_desert');

-- The environmental outcome is a measured quantity. Numeric text moves to value_number;
-- anything else is left in value_text, where validation will flag it.
UPDATE "structured_values" sv
SET "value_number" = trim(sv."value_text")::numeric, "value_text" = NULL
FROM "field_definitions" fd
WHERE sv."field_definition_id" = fd."id"
  AND fd."field_code" = 'tlr_project.environmental_sustainability_outcome'
  AND trim(sv."value_text") ~ '^-?[0-9]+(\.[0-9]+)?$';

UPDATE "field_definitions" SET "data_type" = 'decimal'
WHERE "field_code" = 'tlr_project.environmental_sustainability_outcome';
