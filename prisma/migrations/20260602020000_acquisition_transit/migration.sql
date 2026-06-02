-- Melt / transit lifecycle + recorded sale value for acquired loans.
ALTER TABLE "Loan" ADD COLUMN "transitStatus" TEXT;
ALTER TABLE "Loan" ADD COLUMN "saleValue" DECIMAL(12,2);
