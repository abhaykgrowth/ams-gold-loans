-- Add 60- and 365-day interest columns (client-confirmed redemption periods)
-- and storage-fee tracking on loans (calculated-but-not-applied model).

ALTER TABLE "InterestTier" ADD COLUMN "rate60"  DECIMAL(6,4) NOT NULL DEFAULT 0;
ALTER TABLE "InterestTier" ADD COLUMN "rate365" DECIMAL(6,4) NOT NULL DEFAULT 0;

ALTER TABLE "Loan" ADD COLUMN "storageApplied"   BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Loan" ADD COLUMN "storageFeeAmount" DECIMAL(12,2);
