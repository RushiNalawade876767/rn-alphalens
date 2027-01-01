ALTER TABLE "InvestmentJournal"
  ADD COLUMN "undervalued" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "growthDrivers" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "competitiveAdvantages" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "holdingPeriod" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "valuationAssumptions" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "majorRisks" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "invalidationConditions" TEXT NOT NULL DEFAULT '';

CREATE INDEX "InvestmentJournal_userId_idx" ON "InvestmentJournal"("userId");
