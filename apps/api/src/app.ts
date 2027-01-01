import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import crypto from "node:crypto";
import cookieParser from "cookie-parser";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { Prisma, type PrismaClient } from "@prisma/client";
import { OpenAiCompatibleProvider, UnconfiguredProviderError } from "./providers.js";
import { databaseHealth, getPrisma } from "./repository.js";
import {
  assessGovernanceRisk,
  dcfSensitivity,
  dcfValue,
  scoreOpportunity,
  screenHiddenGems,
} from "@rn-alphalens/financial-engine";

export const demoCompanies = [
  { symbol: "TATAELXSI", name: "Tata Elxsi", sector: "Technology", industry: "Design & Engineering", marketCap: 24920, price: 4006, change: 2.4, roce: 42.1, roe: 31.8, revenueCagr: 14.6, patCagr: 18.2, debtEquity: 0.02, pe: 52.4, score: 91, risk: "Moderate", fairValue: 4210, dataFreshness: "Demo fixture", label: "Quality Compounder" },
  { symbol: "KPITTECH", name: "KPIT Technologies", sector: "Technology", industry: "Automotive Software", marketCap: 40510, price: 1476, change: 1.8, roce: 31.4, roe: 25.7, revenueCagr: 22.1, patCagr: 29.4, debtEquity: 0.08, pe: 38.9, score: 88, risk: "Moderate", fairValue: 1620, dataFreshness: "Demo fixture", label: "Emerging Growth" },
  { symbol: "CAMs", name: "Computer Age Management Services", sector: "Financial Services", industry: "RTA Services", marketCap: 19920, price: 4068, change: -0.6, roce: 27.8, roe: 38.2, revenueCagr: 15.3, patCagr: 16.8, debtEquity: 0.01, pe: 39.1, score: 86, risk: "Low", fairValue: 3890, dataFreshness: "Demo fixture", label: "Undervalued Quality" },
  { symbol: "ELECON", name: "Elecon Engineering", sector: "Industrials", industry: "Industrial Machinery", marketCap: 6840, price: 612, change: 3.1, roce: 29.6, roe: 24.1, revenueCagr: 18.7, patCagr: 31.2, debtEquity: 0.12, pe: 29.8, score: 84, risk: "Moderate", fairValue: 690, dataFreshness: "Demo fixture", label: "Hidden Gem Candidate" },
  { symbol: "GRAVITA", name: "Gravita India", sector: "Materials", industry: "Recycling", marketCap: 13240, price: 1940, change: -1.2, roce: 24.8, roe: 21.6, revenueCagr: 26.4, patCagr: 30.8, debtEquity: 0.31, pe: 34.6, score: 82, risk: "Moderate", fairValue: 2210, dataFreshness: "Demo fixture", label: "Emerging Growth" },
];

const dcfInputSchema = z.object({
  currentRevenue: z.number().positive(),
  revenueGrowth: z.number().min(-0.99).max(1),
  ebitMargin: z.number().min(0).max(1),
  taxRate: z.number().min(0).max(1),
  depreciation: z.number().nonnegative(),
  capex: z.number().nonnegative(),
  changeInWorkingCapital: z.number(),
  wacc: z.number().min(0.0001).max(1),
  terminalGrowth: z.number().min(-0.99).max(0.2),
  netDebt: z.number(),
  sharesOutstanding: z.number().positive(),
  projectionYears: z.number().int().min(1).max(50).optional(),
});

const symbolSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9.&-]{1,20}$/);
const quantitySchema = z.number().positive().max(999_999_999_999);
const averageCostSchema = z.number().positive().max(99_999_999_999_999);

const thesisSchema = z.object({
  symbol: symbolSchema,
  thesis: z.string().trim().min(1).max(4000),
  undervalued: z.string().trim().min(1).max(4000),
  growthDrivers: z.string().trim().min(1).max(4000),
  competitiveAdvantages: z.string().trim().min(1).max(4000),
  holdingPeriod: z.string().trim().min(1).max(200),
  valuationAssumptions: z.string().trim().min(1).max(4000),
  majorRisks: z.string().trim().min(1).max(4000),
  invalidationConditions: z.string().trim().min(1).max(4000),
});

export function createApp() {
  const app = express();
  const routeParam = (value: string | string[] | undefined): string => Array.isArray(value) ? value[0] ?? "" : value ?? "";
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:5173", credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  const csvUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  });
  app.use("/api/v1/auth", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }));

  app.get("/api/v1/health", async (_req, res) => {
    const database = await databaseHealth();
    const degraded = database.configured && !database.connected;
    res.status(degraded ? 503 : 200).json({
      status: degraded ? "degraded" : "ok",
      demo: !database.configured,
      database,
    });
  });

  app.get("/api/v1/companies", (req, res) => {
    const search = String(req.query.search ?? "").trim().toLowerCase();
    const sector = String(req.query.sector ?? "").trim().toLowerCase();
    const filtered = demoCompanies.filter((company) =>
      (!search || company.name.toLowerCase().includes(search) || company.symbol.toLowerCase().includes(search)) &&
      (!sector || company.sector.toLowerCase() === sector));
    res.json({ data: filtered, meta: { total: filtered.length, demo: true } });
  });

  app.get("/api/v1/companies/:symbol", (req, res) => {
    const company = demoCompanies.find((item) => item.symbol.toLowerCase() === req.params.symbol.toLowerCase());
    if (!company) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Company not found" } });
    return res.json({
      data: {
        ...company,
        description: "Illustrative research fixture for local product development. Replace with verified provider ingestion before using for investment decisions.",
        dataConfidence: {
          overall: "LOW",
          reason: "Demo values are not independently sourced or verified; financial data coverage is incomplete.",
          metrics: [
            { metric: "ROCE", value: company.roce, unit: "%", confidence: "LOW", reason: "Demo fixture; source and reporting date are not verified." },
            { metric: "Revenue CAGR", value: company.revenueCagr, unit: "%", confidence: "LOW", reason: "Demo fixture; source and reporting period are not verified." },
            { metric: "CFO/PAT", value: null, unit: "", confidence: "LOW", reason: "Cash-flow evidence is unavailable." },
            { metric: "Promoter pledging", value: null, unit: "%", confidence: "LOW", reason: "Shareholding evidence is unavailable." },
            { metric: "Order book", value: null, unit: "", confidence: "LOW", reason: "Order-book evidence is unavailable." },
          ],
        },
        financialHistory: [
          { period: "FY23", revenue: 100, pat: 12, roce: company.roce - 8 },
          { period: "FY24", revenue: 114, pat: 15, roce: company.roce - 4 },
          { period: "FY25", revenue: 129, pat: 19, roce: company.roce },
        ],
        redFlags: [
          { title: "Provider freshness", severity: "Informational", description: "Live market and filing data are not connected.", source: "System", date: "2027-01-01" },
        ],
      },
      meta: { demo: true },
    });
  });

  app.get("/api/v1/screeners/hidden-gems", (_req, res) => {
    const assessments = screenHiddenGems(demoCompanies.map((company) => ({
      symbol: company.symbol,
      marketCap: company.marketCap,
      roce: company.roce,
      roe: company.roe,
      operatingCashFlow: null,
      operatingMargin: null,
      debtToEquity: company.debtEquity,
    })));
    return res.json({
      data: assessments.map((assessment, index) => ({ company: demoCompanies[index], ...assessment })),
      meta: { demo: true, disclaimer: "Illustrative data only; missing inputs cannot establish eligibility." },
    });
  });

  app.post("/api/v1/screeners/run", (req, res) => {
    const schema = z.object({
      minMarketCap: z.number().optional(),
      maxMarketCap: z.number().optional(),
      minRoce: z.number().optional(),
      maxDebtEquity: z.number().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const f = parsed.data;
    const data = demoCompanies.filter((company) =>
      (f.minMarketCap === undefined || company.marketCap >= f.minMarketCap) &&
      (f.maxMarketCap === undefined || company.marketCap <= f.maxMarketCap) &&
      (f.minRoce === undefined || company.roce >= f.minRoce) &&
      (f.maxDebtEquity === undefined || company.debtEquity <= f.maxDebtEquity));
    return res.json({ data, meta: { total: data.length, demo: true } });
  });

  app.post("/api/v1/scoring/opportunity", (req, res) => {
    const categories = [
      "businessQuality",
      "financialStrength",
      "growthQuality",
      "cashFlowQuality",
      "governance",
      "valuation",
      "competitiveAdvantage",
      "capitalAllocation",
    ] as const;
    const categorySchema = z.object(Object.fromEntries(
      categories.map((category) => [category, z.number().min(0).max(100).nullable().optional()]),
    ));
    const weightsSchema = z.object(Object.fromEntries(
      categories.map((category) => [category, z.number().min(0).optional()]),
    )).optional();
    const schema = z.object({ scores: categorySchema, weights: weightsSchema });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    try {
      return res.json({
        data: scoreOpportunity(parsed.data.scores, parsed.data.weights),
        meta: {
          model: "Configurable RN opportunity checklist",
          validatedProbability: false,
          confidenceMeaning: "Weighted category coverage only; source reliability and freshness are not verified.",
        },
      });
    } catch (error) {
      return res.status(400).json({
        error: {
          code: "INVALID_SCORING_WEIGHTS",
          message: error instanceof Error ? error.message : "Scoring configuration is invalid",
        },
      });
    }
  });

  app.post("/api/v1/governance/assess", (req, res) => {
    const metricSchema = z.enum([
      "promoterPledgePercent",
      "auditorResignation",
      "qualifiedAuditOpinion",
      "relatedPartyTransactionsPercent",
      "debtToEquity",
      "interestCoverage",
      "cfoToPat",
      "receivablesGrowthPercent",
      "equityDilutionPercent",
      "customerConcentrationPercent",
      "orderBookCancellationPercent",
    ]);
    const schema = z.object({
      evidence: z.array(z.object({
        metric: metricSchema,
        value: z.number(),
        source: z.string().trim().min(1),
        date: z.string().date(),
        reportingPeriod: z.string().trim().min(1),
        sourceUrl: z.string().url().optional(),
        evidenceDescription: z.string().trim().max(1000).optional(),
      })).max(500),
      thresholds: z.partialRecord(metricSchema, z.number()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    try {
      return res.json({
        data: assessGovernanceRisk(parsed.data.evidence, parsed.data.thresholds),
        meta: { model: "Evidence-based screening rules", thresholdsConfigurable: true },
      });
    } catch (error) {
      return res.status(400).json({
        error: { code: "INVALID_GOVERNANCE_CONFIG", message: error instanceof Error ? error.message : "Configuration is invalid" },
      });
    }
  });

  app.post("/api/v1/valuation/dcf", (req, res) => {
    const parsed = dcfInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const result = dcfValue(parsed.data);
    if (!result) {
      return res.status(400).json({
        error: {
          code: "INVALID_ASSUMPTIONS",
          message: "DCF assumptions are mathematically invalid. WACC must exceed terminal growth and all inputs must be valid.",
        },
      });
    }
    return res.json({
      data: result,
      meta: {
        demo: true,
        model: "FCFF with fixed base-year depreciation, capex, and working-capital intensity",
        assumptions: "Depreciation, capex, and change in working capital scale with projected revenue.",
      },
    });
  });

  app.post("/api/v1/valuation/sensitivity", (req, res) => {
    const schema = z.object({
      input: dcfInputSchema,
      waccValues: z.array(z.number().min(0.0001).max(1)).min(1).max(20),
      terminalGrowthValues: z.array(z.number().min(-0.99).max(0.2)).min(1).max(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const table = dcfSensitivity(
      parsed.data.input,
      parsed.data.waccValues,
      parsed.data.terminalGrowthValues,
    );
    return res.json({
      data: table,
      meta: {
        model: "FCFF sensitivity",
        units: "Intrinsic value per share; input monetary units and shares must be consistent.",
        invalidAssumptions: "Cells with WACC less than or equal to terminal growth are null.",
      },
    });
  });

  app.post("/api/v1/valuation/scenarios", (req, res) => {
    const assumptions = z.object({
      revenueGrowth: z.number().min(-0.99).max(1).optional(),
      ebitMargin: z.number().min(0).max(1).optional(),
      wacc: z.number().min(0.0001).max(1).optional(),
      terminalGrowth: z.number().min(-0.99).max(0.2).optional(),
    }).optional();
    const schema = z.object({
      input: dcfInputSchema,
      scenarios: z.object({ bear: assumptions, base: assumptions, bull: assumptions }).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });

    const base = parsed.data.input;
    const defaults = {
      bear: { revenueGrowth: Math.max(-0.99, base.revenueGrowth - 0.05), ebitMargin: Math.max(0, base.ebitMargin - 0.03), wacc: base.wacc + 0.02, terminalGrowth: base.terminalGrowth - 0.01 },
      base: {},
      bull: { revenueGrowth: Math.min(1, base.revenueGrowth + 0.05), ebitMargin: Math.min(1, base.ebitMargin + 0.03), wacc: Math.max(0.0001, base.wacc - 0.01), terminalGrowth: base.terminalGrowth + 0.01 },
    };
    const scenarios = (["bear", "base", "bull"] as const).map((name) => {
      const input = {
        ...base,
        ...defaults[name],
        ...parsed.data.scenarios?.[name],
      };
      return { name, assumptions: input, valuation: dcfValue(input) };
    });
    return res.json({
      data: scenarios,
      meta: { model: "FCFF scenarios", disclaimer: "Scenario outputs are model estimates, not investment advice." },
    });
  });

  type AuthUser = { id: string; name: string; email: string; password: string; role: "USER" | "PREMIUM_USER" | "ADMIN" };
  type RefreshRecord = { id: string; userId: string; tokenHash: string; expiresAt: Date; revoked: boolean; replacedByTokenHash?: string };
  const users = new Map<string, AuthUser>();
  const refreshTokens = new Map<string, RefreshRecord>();
  const passwordResetTokens = new Map<string, { userId: string; expiresAt: Date; used: boolean }>();
  const auditEvents: Array<{ userId?: string; action: string; outcome: string; at: Date }> = [];

  const jwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET is required in production");
      return "development-only-secret-change-me";
    }
    return secret;
  };

  const issueRefreshToken = (userId: string) => {
    const token = crypto.randomBytes(48).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    refreshTokens.set(tokenHash, {
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      revoked: false,
    });
    return token;
  };

  const setRefreshCookie = (res: Response, token: string) => {
    res.cookie("refresh_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/api/v1/auth",
    });
  };

  const clearRefreshCookie = (res: Response) => {
    res.clearCookie("refresh_token", { httpOnly: true, sameSite: "lax", path: "/api/v1/auth" });
  };

  const authRequired = (req: Request, res: Response, next: NextFunction) => {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Bearer access token required" } });
    }
    try {
      const payload = jwt.verify(authorization.slice(7), jwtSecret()) as jwt.JwtPayload;
      if (!payload.sub) throw new Error("Missing subject");
      const client = getPrisma();
      if (client) {
        void client.user.findUnique({ where: { id: payload.sub } }).then((dbUser) => {
          if (!dbUser) return res.status(401).json({ error: { code: "UNKNOWN_USER", message: "User no longer exists" } });
          (req as Request & { authUser?: AuthUser }).authUser = {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            password: dbUser.password,
            role: dbUser.role,
          };
          return next();
        }).catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database authentication is unavailable" } }));
        return;
      }
      const user = [...users.values()].find((item) => item.id === payload.sub);
      if (!user) throw new Error("Unknown user");
      (req as Request & { authUser?: AuthUser }).authUser = user;
      return next();
    } catch {
      return res.status(401).json({ error: { code: "INVALID_ACCESS_TOKEN", message: "Access token is invalid or expired" } });
    }
  };

  const withUserLock = <T>(client: PrismaClient, userId: string, work: (tx: Prisma.TransactionClient) => Promise<T>) =>
    client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      return work(tx);
    });

  const getOrCreatePortfolio = (client: PrismaClient, userId: string) =>
    withUserLock(client, userId, async (tx) => {
      const existing = await tx.portfolio.findFirst({ where: { userId }, include: { holdings: true } });
      return existing ?? tx.portfolio.create({ data: { name: "Main Portfolio", userId }, include: { holdings: true } });
    });

  app.post("/api/v1/auth/register", async (req, res) => {
    const schema = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const email = parsed.data.email.toLowerCase();
    const client = getPrisma();
    if (client) {
      try {
        const existing = await client.user.findUnique({ where: { email } });
        if (existing) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "Email is already registered" } });
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        const refreshToken = crypto.randomBytes(48).toString("base64url");
        const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
        const dbUser = await client.$transaction(async (tx) => {
          const created = await tx.user.create({ data: { name: parsed.data.name, email, password: passwordHash } });
          await tx.session.create({
            data: {
              userId: created.id,
              expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
              refreshTokens: {
                create: {
                  tokenHash,
                  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
              },
            },
          });
          await tx.auditLog.create({ data: { userId: created.id, action: "auth.register", outcome: "success" } });
          return created;
        });
        const token = jwt.sign({ sub: dbUser.id, email: dbUser.email, role: dbUser.role }, jwtSecret(), { expiresIn: "15m" });
        setRefreshCookie(res, refreshToken);
        return res.status(201).json({ data: { user: { id: dbUser.id, name: dbUser.name, email: dbUser.email, role: dbUser.role }, accessToken: token } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
          error.meta?.modelName === "User" && Array.isArray(error.meta.target) && error.meta.target.includes("email")) {
          return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "Email is already registered" } });
        }
        console.error("Database registration failed", error);
        return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Registration is unavailable." } });
      }
    }
    if (users.has(email)) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "Email is already registered" } });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    if (users.has(email)) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "Email is already registered" } });
    const user: AuthUser = { id: crypto.randomUUID(), name: parsed.data.name, email, password: passwordHash, role: "USER" };
    users.set(email, user);
    const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: "15m" });
    const refreshToken = issueRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);
    auditEvents.push({ userId: user.id, action: "auth.register", outcome: "success", at: new Date() });
    return res.status(201).json({ data: { user: { id: user.id, name: user.name, email: user.email, role: user.role }, accessToken: token } });
  });

  app.post("/api/v1/auth/login", async (req, res) => {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const client = getPrisma();
    if (client) {
      try {
        const dbUser = await client.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
        if (!dbUser || !(await bcrypt.compare(parsed.data.password, dbUser.password))) {
          return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } });
        }
        const refreshToken = crypto.randomBytes(48).toString("base64url");
        const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
        await client.$transaction(async (tx) => {
          await tx.session.create({
            data: {
              userId: dbUser.id,
              expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
              refreshTokens: {
                create: {
                  tokenHash,
                  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
              },
            },
          });
          await tx.auditLog.create({ data: { userId: dbUser.id, action: "auth.login", outcome: "success" } });
        });
        const token = jwt.sign({ sub: dbUser.id, email: dbUser.email, role: dbUser.role }, jwtSecret(), { expiresIn: "15m" });
        setRefreshCookie(res, refreshToken);
        return res.json({ data: { user: { id: dbUser.id, name: dbUser.name, email: dbUser.email, role: dbUser.role }, accessToken: token } });
      } catch (error) {
        console.error("Database login failed", error);
        return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Login is unavailable." } });
      }
    }
    const user = users.get(parsed.data.email.toLowerCase());
    if (!user || !(await bcrypt.compare(parsed.data.password, user.password))) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } });
    }
    const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: "15m" });
    const refreshToken = issueRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);
    auditEvents.push({ userId: user.id, action: "auth.login", outcome: "success", at: new Date() });
    return res.json({ data: { user: { id: user.id, name: user.name, email: user.email, role: user.role }, accessToken: token } });
  });

  app.post("/api/v1/auth/refresh", (req, res) => {
    const presentedToken = String(req.cookies?.refresh_token ?? req.body?.refreshToken ?? "");
    if (!presentedToken) return res.status(401).json({ error: { code: "MISSING_REFRESH_TOKEN", message: "Refresh token is missing" } });
    const tokenHash = crypto.createHash("sha256").update(presentedToken).digest("hex");
    const client = getPrisma();
    if (client) {
      void client.refreshToken.findUnique({
        where: { tokenHash },
        include: { session: { include: { user: true } } },
      }).then(async (record) => {
        if (!record || record.revoked || record.expiresAt <= new Date() || record.session.revoked || record.session.expiresAt <= new Date()) {
          return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired" } });
        }
        const replacement = crypto.randomBytes(48).toString("base64url");
        const replacementHash = crypto.createHash("sha256").update(replacement).digest("hex");
        const claimed = await client.$transaction(async (tx) => {
          const now = new Date();
          const updated = await tx.refreshToken.updateMany({
            where: { id: record.id, revoked: false, expiresAt: { gt: now }, session: { is: { revoked: false, expiresAt: { gt: now } } } },
            data: { revoked: true, replacedByTokenHash: replacementHash },
          });
          if (updated.count !== 1) return false;
          await tx.refreshToken.create({
            data: {
              sessionId: record.sessionId,
              tokenHash: replacementHash,
              expiresAt: new Date(Math.min(record.session.expiresAt.getTime(), now.getTime() + 30 * 24 * 60 * 60 * 1000)),
            },
          });
          await tx.auditLog.create({ data: { userId: record.session.user.id, action: "auth.refresh", outcome: "success" } });
          return true;
        });
        if (!claimed) return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired" } });
        const dbUser = record.session.user;
        const accessToken = jwt.sign({ sub: dbUser.id, email: dbUser.email, role: dbUser.role }, jwtSecret(), { expiresIn: "15m" });
        setRefreshCookie(res, replacement);
        return res.json({ data: { accessToken } });
      }).catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database authentication is unavailable" } }));
      return;
    }
    const record = refreshTokens.get(tokenHash);
    if (!record || record.revoked || record.expiresAt <= new Date()) {
      return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired" } });
    }
    const user = [...users.values()].find((item) => item.id === record.userId);
    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json({ error: { code: "UNKNOWN_USER", message: "Refresh token belongs to no active user" } });
    }
    record.revoked = true;
    const replacement = issueRefreshToken(user.id);
    record.replacedByTokenHash = crypto.createHash("sha256").update(replacement).digest("hex");
    const accessToken = jwt.sign({ sub: user.id, email: user.email, role: user.role }, jwtSecret(), { expiresIn: "15m" });
    setRefreshCookie(res, replacement);
    auditEvents.push({ userId: user.id, action: "auth.refresh", outcome: "success", at: new Date() });
    return res.json({ data: { accessToken } });
  });

  app.post("/api/v1/auth/logout", async (req, res) => {
    const presentedToken = String(req.cookies?.refresh_token ?? req.body?.refreshToken ?? "");
    const client = getPrisma();
    if (client && presentedToken) {
      const tokenHash = crypto.createHash("sha256").update(presentedToken).digest("hex");
      try {
        await client.refreshToken.updateMany({
          where: { tokenHash, revoked: false },
          data: { revoked: true },
        });
      } catch {
        clearRefreshCookie(res);
        return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Logout could not be completed" } });
      }
      clearRefreshCookie(res);
      return res.json({ data: { loggedOut: true } });
    }
    if (presentedToken) {
      const tokenHash = crypto.createHash("sha256").update(presentedToken).digest("hex");
      const record = refreshTokens.get(tokenHash);
      if (record) record.revoked = true;
    }
    clearRefreshCookie(res);
    return res.json({ data: { loggedOut: true } });
  });

  app.post("/api/v1/auth/forgot-password", (req, res) => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    return res.status(503).json({
      error: {
        code: "PASSWORD_RESET_DELIVERY_UNAVAILABLE",
        message: "Password reset delivery is not configured.",
      },
    });
  });

  app.post("/api/v1/auth/reset-password", async (req, res) => {
    const schema = z.object({ token: z.string().min(20), password: z.string().min(8) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
    const client = getPrisma();
    if (client) {
      const record = await client.passwordReset.findUnique({ where: { tokenHash } });
      if (!record || record.used || record.expiresAt <= new Date()) {
        return res.status(400).json({ error: { code: "INVALID_RESET_TOKEN", message: "Reset token is invalid or expired" } });
      }
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      await client.$transaction([
        client.user.update({ where: { id: record.userId }, data: { password: passwordHash } }),
        client.passwordReset.update({ where: { id: record.id }, data: { used: true } }),
        client.session.updateMany({ where: { userId: record.userId, revoked: false }, data: { revoked: true } }),
      ]);
      await client.auditLog.create({ data: { userId: record.userId, action: "auth.password_reset", outcome: "success" } });
      return res.json({ data: { reset: true } });
    }
    const record = passwordResetTokens.get(tokenHash);
    if (!record || record.used || record.expiresAt <= new Date()) {
      return res.status(400).json({ error: { code: "INVALID_RESET_TOKEN", message: "Reset token is invalid or expired" } });
    }
    const user = [...users.values()].find((item) => item.id === record.userId);
    if (!user) return res.status(400).json({ error: { code: "INVALID_RESET_TOKEN", message: "Reset token is invalid" } });
    user.password = await bcrypt.hash(parsed.data.password, 12);
    record.used = true;
    auditEvents.push({ userId: user.id, action: "auth.password_reset", outcome: "success", at: new Date() });
    return res.json({ data: { reset: true } });
  });

  app.get("/api/v1/data/status", (_req, res) => res.json({
    data: {
      liveProvidersConfigured: false,
      demoDatasetActive: true,
      sources: [
        { name: "NSE", status: "NOT_CONFIGURED", lastSuccessfulUpdate: null },
        { name: "BSE", status: "NOT_CONFIGURED", lastSuccessfulUpdate: null },
        { name: "Licensed market provider", status: "NOT_CONFIGURED", lastSuccessfulUpdate: null },
      ],
    },
  }));

  app.post("/api/v1/data/refresh", (_req, res) => res.status(503).json({
    error: {
      code: "DATA_PROVIDER_NOT_CONFIGURED",
      message: "No live data provider is configured.",
    },
  }));

  app.post("/api/v1/ai/research", async (req, res) => {
    const schema = z.object({ prompt: z.string().trim().min(3).max(4000), symbol: z.string().optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: {
          code: "AI_PROVIDER_NOT_CONFIGURED",
          message: "No AI provider is configured. Add OPENAI_API_KEY and OPENAI_BASE_URL to enable research.",
        },
      });
    }
    const company = parsed.data.symbol
      ? demoCompanies.find((item) => item.symbol.toLowerCase() === parsed.data.symbol?.toLowerCase())
      : undefined;
    try {
      const provider = new OpenAiCompatibleProvider();
      const answer = await provider.complete(parsed.data.prompt, {
        source: "RN AlphaLens demo context",
        dataStatus: "DEMO_ONLY",
        disclaimer: "Informational research only; not personalized financial advice.",
        company: company ?? null,
      });
      return res.json({ data: { answer, provider: provider.name, citations: company ? ["DEMO_FIXTURE"] : [] } });
    } catch (error) {
      if (error instanceof UnconfiguredProviderError) {
        return res.status(503).json({ error: { code: "AI_PROVIDER_NOT_CONFIGURED", message: error.message } });
      }
      console.error(error);
      return res.status(502).json({ error: { code: "AI_PROVIDER_ERROR", message: "The configured AI provider could not complete the request." } });
    }
  });

  app.post("/api/v1/data/import/csv", authRequired, csvUpload.single("file"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: { code: "FILE_REQUIRED", message: "CSV file is required" } });
    if (!req.file.originalname.toLowerCase().endsWith(".csv")) {
      return res.status(400).json({ error: { code: "INVALID_FILE_TYPE", message: "Only CSV files are supported" } });
    }
    try {
      const text = req.file.buffer.toString("utf8");
      let duplicateHeaders = false;
      const normalizeHeader = (header: string) => header.toLowerCase().replace(/[\s_-]/g, "");
      const records = parse(text, {
        columns: (columns: string[]) => {
          const normalized = columns.map(normalizeHeader);
          duplicateHeaders = new Set(normalized).size !== normalized.length;
          return columns;
        },
        skip_empty_lines: true,
        trim: true,
        bom: true,
      }) as Array<Record<string, string>>;
      if (duplicateHeaders) {
        return res.status(400).json({ error: { code: "DUPLICATE_CSV_HEADERS", message: "CSV column names must be unique." } });
      }
      if (records.length === 0) {
        return res.status(400).json({ error: { code: "EMPTY_CSV", message: "The CSV contains no data rows" } });
      }
      const requiredHeaders = ["symbol", "quantity", "averagecost"];
      const headers = Object.keys(records[0] ?? {}).map(normalizeHeader);
      if (requiredHeaders.some((header) => !headers.includes(header))) {
        return res.status(400).json({
          error: {
            code: "INVALID_CSV_HEADERS",
            message: "CSV must have symbol, quantity, and averageCost columns.",
          },
        });
      }

      const rows = records.map((record, index) => {
        const values = new Map(Object.entries(record).map(([key, value]) => [normalizeHeader(key), value]));
        const symbol = (values.get("symbol") ?? "").trim().toUpperCase();
        const quantity = Number(values.get("quantity"));
        const averageCost = Number(values.get("averagecost"));
        if (!symbolSchema.safeParse(symbol).success || !quantitySchema.safeParse(quantity).success ||
          !averageCostSchema.safeParse(averageCost).success) {
          throw new Error(`Invalid symbol, quantity, or averageCost at CSV row ${index + 2}.`);
        }
        return { symbol, quantity, averageCost };
      });
      const symbols = new Set(rows.map((row) => row.symbol));
      if (symbols.size !== rows.length) {
        return res.status(400).json({ error: { code: "DUPLICATE_CSV_SYMBOL", message: "Each symbol must appear only once in the CSV." } });
      }

      const user = (req as Request & { authUser: AuthUser }).authUser;
      const client = getPrisma();
      if (client) {
        void (async () => {
          const portfolio = await getOrCreatePortfolio(client, user.id);
          await client.$transaction(rows.map((row) => client.portfolioHolding.upsert({
            where: { portfolioId_symbol: { portfolioId: portfolio.id, symbol: row.symbol } },
            update: { quantity: row.quantity, averageCost: row.averageCost },
            create: { portfolioId: portfolio.id, ...row },
          })));
          await client.auditLog.create({
            data: {
              userId: user.id,
              action: "portfolio.csv_import",
              outcome: "success",
              metadata: { importedRows: rows.length, filename: req.file?.originalname },
            },
          });
          res.status(200).json({ data: { filename: req.file?.originalname, importedRows: rows.length, symbols: rows.map((row) => row.symbol), persisted: true } });
        })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "CSV holdings could not be saved" } }));
        return;
      }

      const current = portfolios.get(user.id) ?? [];
      const holdings = rows.map((row) => ({
        id: crypto.randomUUID(),
        ...row,
        ...demoQuote(row.symbol),
      }));
      portfolios.set(user.id, [
        ...current.filter((holding) => !symbols.has(holding.symbol)),
        ...holdings,
      ]);
      auditEvents.push({ userId: user.id, action: "portfolio.csv_import", outcome: "success", at: new Date() });
      return res.status(200).json({ data: { filename: req.file.originalname, importedRows: rows.length, symbols: rows.map((row) => row.symbol), persisted: false, demo: true } });
    } catch (error) {
      return res.status(400).json({
        error: {
          code: "INVALID_CSV",
          message: error instanceof Error ? error.message : "The CSV could not be parsed",
        },
      });
    }
  });

  type PortfolioHolding = {
    id: string;
    symbol: string;
    quantity: number;
    averageCost: number;
    currentPrice: number | null;
    priceSource: "demo" | "unavailable";
  };
  const demoQuote = (symbol: string): Pick<PortfolioHolding, "currentPrice" | "priceSource"> => {
    const company = demoCompanies.find((item) => item.symbol.toUpperCase() === symbol.toUpperCase());
    return company
      ? { currentPrice: company.price, priceSource: "demo" }
      : { currentPrice: null, priceSource: "unavailable" };
  };
  const portfolioTotals = (holdings: PortfolioHolding[]) => {
    const invested = holdings.reduce((sum, holding) => sum + holding.quantity * holding.averageCost, 0);
    let marketValue = 0;
    for (const holding of holdings) {
      if (holding.currentPrice === null) return { invested, marketValue: null, unrealizedPnL: null };
      marketValue += holding.quantity * holding.currentPrice;
    }
    return { invested, marketValue, unrealizedPnL: marketValue - invested };
  };
  type WatchlistRecord = { id: string; name: string; stocks: Array<{ id: string; symbol: string; notes?: string; targetPrice?: number }> };
  const portfolios = new Map<string, PortfolioHolding[]>();
  const watchlists = new Map<string, WatchlistRecord[]>();
  type ThesisRecord = z.infer<typeof thesisSchema> & { id: string; userId: string; status: string };
  const theses = new Map<string, ThesisRecord[]>();

  app.get("/api/v1/theses", authRequired, async (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (!client) return res.json({ data: theses.get(user.id) ?? [], meta: { demo: true } });
    try {
      const data = await client.investmentJournal.findMany({ where: { userId: user.id }, orderBy: { symbol: "asc" } });
      return res.json({ data, meta: { demo: false } });
    } catch (error) {
      console.error("Could not load investment theses", error);
      return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Investment theses are unavailable." } });
    }
  });

  app.post("/api/v1/theses", authRequired, async (req, res) => {
    const parsed = thesisSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (!client) {
      const record = { ...parsed.data, id: crypto.randomUUID(), userId: user.id, status: "ACTIVE" };
      theses.set(user.id, [...(theses.get(user.id) ?? []), record]);
      return res.status(201).json({ data: record, meta: { demo: true } });
    }
    try {
      const data = await client.investmentJournal.create({ data: { ...parsed.data, userId: user.id, status: "ACTIVE" } });
      return res.status(201).json({ data, meta: { demo: false } });
    } catch (error) {
      console.error("Could not save investment thesis", error);
      return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Investment thesis could not be saved." } });
    }
  });

  app.put("/api/v1/theses/:id", authRequired, async (req, res) => {
    const parsed = thesisSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const id = routeParam(req.params.id);
    const client = getPrisma();
    if (!client) {
      const record = (theses.get(user.id) ?? []).find((item) => item.id === id);
      if (!record) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Investment thesis not found." } });
      Object.assign(record, parsed.data);
      return res.json({ data: record, meta: { demo: true } });
    }
    try {
      const result = await client.investmentJournal.updateMany({ where: { id, userId: user.id }, data: parsed.data });
      if (result.count === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Investment thesis not found." } });
      const data = await client.investmentJournal.findFirst({ where: { id, userId: user.id } });
      if (!data) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Investment thesis not found." } });
      return res.json({ data, meta: { demo: false } });
    } catch (error) {
      console.error("Could not update investment thesis", error);
      return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Investment thesis could not be updated." } });
    }
  });

  app.delete("/api/v1/theses/:id", authRequired, async (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const id = routeParam(req.params.id);
    const client = getPrisma();
    if (!client) {
      const current = theses.get(user.id) ?? [];
      const remaining = current.filter((item) => item.id !== id);
      if (remaining.length === current.length) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Investment thesis not found." } });
      theses.set(user.id, remaining);
      return res.status(204).send();
    }
    try {
      const result = await client.investmentJournal.deleteMany({ where: { id, userId: user.id } });
      if (result.count === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Investment thesis not found." } });
      return res.status(204).send();
    } catch (error) {
      console.error("Could not delete investment thesis", error);
      return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Investment thesis could not be deleted." } });
    }
  });

  app.get("/api/v1/portfolio", authRequired, (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const portfolio = await getOrCreatePortfolio(client, user.id);
        const holdings = portfolio.holdings.map((holding) => ({
          id: holding.id,
          symbol: holding.symbol,
          quantity: Number(holding.quantity),
          averageCost: Number(holding.averageCost),
          ...demoQuote(holding.symbol),
        }));
        res.json({ data: { ...portfolioTotals(holdings), holdings }, meta: { demo: false } });
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Portfolio data is unavailable" } }));
      return;
    }
    const demoHoldings: PortfolioHolding[] = [
      { id: "holding-kpit", symbol: "KPITTECH", quantity: 100, averageCost: 1250, ...demoQuote("KPITTECH") },
      { id: "holding-elecon", symbol: "ELECON", quantity: 250, averageCost: 540, ...demoQuote("ELECON") },
    ];
    const holdings = portfolios.get(user.id) ?? demoHoldings;
    portfolios.set(user.id, holdings);
    return res.json({
      data: { ...portfolioTotals(holdings), holdings },
      meta: { demo: true },
    });
  });

  app.post("/api/v1/portfolio/holdings", authRequired, (req, res) => {
    const schema = z.object({ symbol: symbolSchema, quantity: quantitySchema, averageCost: averageCostSchema });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const portfolio = await getOrCreatePortfolio(client, user.id);
        const symbol = parsed.data.symbol.toUpperCase();
        const holding = await client.portfolioHolding.upsert({
          where: { portfolioId_symbol: { portfolioId: portfolio.id, symbol } },
          update: { quantity: parsed.data.quantity, averageCost: parsed.data.averageCost },
          create: { portfolioId: portfolio.id, symbol, quantity: parsed.data.quantity, averageCost: parsed.data.averageCost },
        });
        res.status(201).json({
          data: {
            id: holding.id,
            symbol,
            quantity: Number(holding.quantity),
            averageCost: Number(holding.averageCost),
            ...demoQuote(symbol),
          },
        });
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Portfolio data is unavailable" } }));
      return;
    }
    const existing = portfolios.get(user.id) ?? [];
    const existingHolding = existing.find((item) => item.symbol === parsed.data.symbol);
    const holding: PortfolioHolding = {
      id: existingHolding?.id ?? crypto.randomUUID(),
      symbol: parsed.data.symbol,
      quantity: parsed.data.quantity,
      averageCost: parsed.data.averageCost,
      ...demoQuote(parsed.data.symbol),
    };
    portfolios.set(user.id, [...existing.filter((item) => item.symbol !== holding.symbol), holding]);
    auditEvents.push({ userId: user.id, action: "portfolio.holding_upsert", outcome: "success", at: new Date() });
    return res.status(201).json({ data: holding });
  });

  app.patch("/api/v1/portfolio/holdings/:id", authRequired, (req, res) => {
    const schema = z.object({ quantity: quantitySchema.optional(), averageCost: averageCostSchema.optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const holding = await client.portfolioHolding.findFirst({
          where: { id: routeParam(req.params.id), portfolio: { userId: user.id } },
        });
        if (!holding) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Holding not found" } });
        const updated = await client.portfolioHolding.update({
          where: { id: holding.id },
          data: {
            ...(parsed.data.quantity !== undefined ? { quantity: parsed.data.quantity } : {}),
            ...(parsed.data.averageCost !== undefined ? { averageCost: parsed.data.averageCost } : {}),
          },
        });
        return res.json({ data: { id: updated.id, symbol: updated.symbol, quantity: Number(updated.quantity), averageCost: Number(updated.averageCost) } });
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Portfolio data is unavailable" } }));
      return;
    }
    const holdings = portfolios.get(user.id) ?? [];
    const holding = holdings.find((item) => item.id === routeParam(req.params.id));
    if (!holding) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Holding not found" } });
    if (parsed.data.quantity !== undefined) holding.quantity = parsed.data.quantity;
    if (parsed.data.averageCost !== undefined) holding.averageCost = parsed.data.averageCost;
    return res.json({ data: holding });
  });

  app.delete("/api/v1/portfolio/holdings/:id", authRequired, (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const holding = await client.portfolioHolding.findFirst({
          where: { id: routeParam(req.params.id), portfolio: { userId: user.id } },
        });
        if (!holding) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Holding not found" } });
        await client.portfolioHolding.delete({ where: { id: holding.id } });
        res.status(204).send();
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Portfolio data is unavailable" } }));
      return;
    }
    const holdings = portfolios.get(user.id) ?? [];
    const next = holdings.filter((item) => item.id !== routeParam(req.params.id));
    if (next.length === holdings.length) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Holding not found" } });
    portfolios.set(user.id, next);
    return res.status(204).send();
  });

  app.get("/api/v1/watchlists", authRequired, (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const lists = await withUserLock(client, user.id, async (tx) => {
          const existing = await tx.watchlist.findMany({ where: { userId: user.id }, include: { stocks: true } });
          if (existing.length) return existing;
          const created = await tx.watchlist.create({
            data: {
              name: "Core Research",
              userId: user.id,
              stocks: {
                create: demoCompanies.slice(0, 3).map((company) => ({ symbol: company.symbol })),
              },
            },
            include: { stocks: true },
          });
          return [created];
        });
        res.json({
          data: lists.map((list) => ({
            id: list.id,
            name: list.name,
            stocks: list.stocks.map((stock) => ({
              id: stock.id,
              symbol: stock.symbol,
              notes: stock.notes ?? undefined,
              targetPrice: stock.targetPrice ? Number(stock.targetPrice) : undefined,
            })),
          })),
        });
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Watchlist data is unavailable" } }));
      return;
    }
    const existing = watchlists.get(user.id);
    if (!existing) {
      watchlists.set(user.id, [{
        id: "core",
        name: "Core Research",
        stocks: demoCompanies.slice(0, 3).map((company) => ({ id: crypto.randomUUID(), symbol: company.symbol })),
      }]);
    }
    return res.json({ data: watchlists.get(user.id), meta: { demo: true } });
  });

  app.post("/api/v1/watchlists", authRequired, (req, res) => {
    const schema = z.object({ name: z.string().trim().min(1).max(80) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void client.watchlist.create({ data: { name: parsed.data.name, userId: user.id }, include: { stocks: true } })
        .then((watchlist) => res.status(201).json({ data: { id: watchlist.id, name: watchlist.name, stocks: [] } }))
        .catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Watchlist data is unavailable" } }));
      return;
    }
    const watchlist: WatchlistRecord = { id: crypto.randomUUID(), name: parsed.data.name, stocks: [] };
    watchlists.set(user.id, [...(watchlists.get(user.id) ?? []), watchlist]);
    return res.status(201).json({ data: watchlist });
  });

  app.post("/api/v1/watchlists/:id/stocks", authRequired, (req, res) => {
    const schema = z.object({ symbol: symbolSchema, targetPrice: z.number().positive().optional(), notes: z.string().max(1000).optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } });
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const watchlist = await client.watchlist.findFirst({ where: { id: routeParam(req.params.id), userId: user.id }, include: { stocks: true } });
        if (!watchlist) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Watchlist not found" } });
        const symbol = parsed.data.symbol.toUpperCase();
        if (watchlist.stocks.some((item) => item.symbol === symbol)) {
          return res.status(409).json({ error: { code: "STOCK_EXISTS", message: "Stock is already in this watchlist" } });
        }
        await client.watchlistStock.create({
          data: {
            watchlistId: watchlist.id,
            symbol,
            targetPrice: parsed.data.targetPrice,
            notes: parsed.data.notes,
          },
        });
        const updated = await client.watchlist.findUnique({ where: { id: watchlist.id }, include: { stocks: true } });
        return res.status(201).json({ data: { id: updated?.id, name: updated?.name, stocks: updated?.stocks ?? [] } });
      })().catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && error.meta?.modelName === "WatchlistStock") {
          return res.status(409).json({ error: { code: "STOCK_EXISTS", message: "Stock is already in this watchlist" } });
        }
        console.error("Could not add watchlist stock", error);
        return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Watchlist data is unavailable" } });
      });
      return;
    }
    const lists = watchlists.get(user.id) ?? [];
    const watchlist = lists.find((item) => item.id === routeParam(req.params.id));
    if (!watchlist) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Watchlist not found" } });
    const symbol = parsed.data.symbol.toUpperCase();
    if (watchlist.stocks.some((item) => item.symbol === symbol)) {
      return res.status(409).json({ error: { code: "STOCK_EXISTS", message: "Stock is already in this watchlist" } });
    }
    watchlist.stocks.push({ id: crypto.randomUUID(), symbol, targetPrice: parsed.data.targetPrice, notes: parsed.data.notes });
    return res.status(201).json({ data: watchlist });
  });

  app.delete("/api/v1/watchlists/:id/stocks/:stockId", authRequired, (req, res) => {
    const user = (req as Request & { authUser: AuthUser }).authUser;
    const client = getPrisma();
    if (client) {
      void (async () => {
        const watchlist = await client.watchlist.findFirst({ where: { id: routeParam(req.params.id), userId: user.id } });
        if (!watchlist) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Watchlist not found" } });
        const stock = await client.watchlistStock.findFirst({
          where: { id: routeParam(req.params.stockId), watchlistId: watchlist.id },
        });
        if (!stock) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Stock not found" } });
        await client.watchlistStock.delete({ where: { id: stock.id } });
        res.status(204).send();
      })().catch(() => res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Watchlist data is unavailable" } }));
      return;
    }
    const watchlist = (watchlists.get(user.id) ?? []).find((item) => item.id === routeParam(req.params.id));
    if (!watchlist) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Watchlist not found" } });
    const next = watchlist.stocks.filter((item) => item.id !== routeParam(req.params.stockId));
    if (next.length === watchlist.stocks.length) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Stock not found" } });
    watchlist.stocks = next;
    return res.status(204).send();
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Error && "type" in err && err.type === "entity.parse.failed") {
      return res.status(400).json({ error: { code: "INVALID_JSON", message: "Request body contains invalid JSON." } });
    }
    if (err instanceof Error && "type" in err && err.type === "entity.too.large") {
      return res.status(413).json({ error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large." } });
    }
    if (err instanceof multer.MulterError) {
      return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        error: {
          code: err.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "INVALID_UPLOAD",
          message: err.code === "LIMIT_FILE_SIZE" ? "CSV files must be 5 MB or smaller" : "CSV upload could not be processed",
        },
      });
    }
    console.error(err);
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } });
  });

  return app;
}
