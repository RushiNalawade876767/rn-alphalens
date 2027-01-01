CREATE TYPE "Role" AS ENUM ('USER', 'PREMIUM_USER', 'ADMIN');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'USER',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revoked" BOOLEAN NOT NULL DEFAULT false,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

CREATE TABLE "RefreshToken" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revoked" BOOLEAN NOT NULL DEFAULT false,
  "replacedByTokenHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");
CREATE INDEX "RefreshToken_sessionId_revoked_idx" ON "RefreshToken"("sessionId", "revoked");

CREATE TABLE "PasswordReset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "used" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");
CREATE INDEX "PasswordReset_userId_used_idx" ON "PasswordReset"("userId", "used");

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "action" TEXT NOT NULL,
  "resource" TEXT,
  "resourceId" TEXT,
  "ipAddress" TEXT,
  "outcome" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

CREATE TABLE "Company" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "exchange" TEXT NOT NULL,
  "sector" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Company_symbol_key" ON "Company"("symbol");

CREATE TABLE "Stock" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "exchange" TEXT NOT NULL,
  CONSTRAINT "Stock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Stock_symbol_key" ON "Stock"("symbol");
CREATE INDEX "Stock_companyId_idx" ON "Stock"("companyId");

CREATE TABLE "FinancialStatement" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "financialYear" TEXT NOT NULL,
  "statementType" TEXT NOT NULL,
  "basis" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "retrievedAt" TIMESTAMP(3) NOT NULL,
  "normalizedUnit" TEXT NOT NULL,
  "qualityStatus" TEXT NOT NULL,
  CONSTRAINT "FinancialStatement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FinancialStatement_companyId_period_financialYear_statementType_basis_source_key"
  ON "FinancialStatement"("companyId", "period", "financialYear", "statementType", "basis", "source");
CREATE INDEX "FinancialStatement_companyId_financialYear_idx" ON "FinancialStatement"("companyId", "financialYear");

CREATE TABLE "HistoricalPrice" (
  "id" TEXT NOT NULL,
  "stockId" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "close" DECIMAL(18,4) NOT NULL,
  CONSTRAINT "HistoricalPrice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "HistoricalPrice_stockId_date_key" ON "HistoricalPrice"("stockId", "date");

CREATE TABLE "CorporateAnnouncement" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3) NOT NULL,
  "sourceUrl" TEXT,
  CONSTRAINT "CorporateAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Watchlist" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  CONSTRAINT "Watchlist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WatchlistStock" (
  "id" TEXT NOT NULL,
  "watchlistId" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "targetPrice" DECIMAL(18,4),
  "notes" TEXT,
  CONSTRAINT "WatchlistStock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WatchlistStock_watchlistId_symbol_key" ON "WatchlistStock"("watchlistId", "symbol");

CREATE TABLE "Portfolio" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  CONSTRAINT "Portfolio_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PortfolioHolding" (
  "id" TEXT NOT NULL,
  "portfolioId" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "quantity" DECIMAL(18,6) NOT NULL,
  "averageCost" DECIMAL(18,4) NOT NULL,
  CONSTRAINT "PortfolioHolding_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PortfolioHolding_portfolioId_symbol_key" ON "PortfolioHolding"("portfolioId", "symbol");

CREATE TABLE "PortfolioTransaction" (
  "id" TEXT NOT NULL,
  "portfolioId" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "quantity" DECIMAL(18,6) NOT NULL,
  "price" DECIMAL(18,4) NOT NULL,
  "executedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PortfolioTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvestmentJournal" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "thesis" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  CONSTRAINT "InvestmentJournal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "theme" TEXT NOT NULL DEFAULT 'dark',
  CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinancialStatement" ADD CONSTRAINT "FinancialStatement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HistoricalPrice" ADD CONSTRAINT "HistoricalPrice_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "Stock"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CorporateAnnouncement" ADD CONSTRAINT "CorporateAnnouncement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Watchlist" ADD CONSTRAINT "Watchlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WatchlistStock" ADD CONSTRAINT "WatchlistStock_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES "Watchlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PortfolioHolding" ADD CONSTRAINT "PortfolioHolding_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PortfolioTransaction" ADD CONSTRAINT "PortfolioTransaction_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvestmentJournal" ADD CONSTRAINT "InvestmentJournal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
