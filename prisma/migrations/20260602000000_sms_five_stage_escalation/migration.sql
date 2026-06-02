-- Replace the SmsType enum with the 5-stage collection escalation values.
-- Old values (FIVE_DAYS_BEFORE, TWO_DAYS_AFTER_UNPAID, EXPIRY_NOTICE) are
-- removed; THREE_DAYS_BEFORE is retained. Postgres cannot drop enum values
-- in place, so we swap the type, remapping old rows in the USING clause.

-- 1. New enum
CREATE TYPE "SmsType_new" AS ENUM (
  'SEVEN_DAYS_BEFORE',
  'THREE_DAYS_BEFORE',
  'TWO_DAYS_AFTER',
  'FIVE_DAYS_AFTER',
  'TEN_DAYS_AFTER'
);

-- 2. Switch the column to the new enum, remapping any existing rows from the
--    old vocabulary in the USING expression (no-op if the table is empty).
ALTER TABLE "SmsLog"
  ALTER COLUMN "type" TYPE "SmsType_new"
  USING (
    CASE "type"::text
      WHEN 'FIVE_DAYS_BEFORE'      THEN 'SEVEN_DAYS_BEFORE'
      WHEN 'TWO_DAYS_AFTER_UNPAID' THEN 'TWO_DAYS_AFTER'
      WHEN 'EXPIRY_NOTICE'         THEN 'TEN_DAYS_AFTER'
      ELSE "type"::text
    END::"SmsType_new"
  );

-- 3. Drop old enum and rename new into place.
DROP TYPE "SmsType";
ALTER TYPE "SmsType_new" RENAME TO "SmsType";
