import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { disconnectPrisma } from "./repository.js";
import jwt from "jsonwebtoken";

describe("RN AlphaLens API", () => {
  const app = createApp();

  it("reports health", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it("reports configured but invalid database URLs as degraded without leaking details", async () => {
    const previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "not-a-valid-postgresql-url";
    try {
      const response = await request(createApp()).get("/api/v1/health");
      expect(response.status).toBe(503);
      expect(response.body.status).toBe("degraded");
      expect(response.body.database).toEqual({
        configured: true,
        connected: false,
        error: "Database connection failed",
      });
    } finally {
      await disconnectPrisma();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });

  it("lists demo companies", async () => {
    const response = await request(app).get("/api/v1/companies");
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.meta.demo).toBe(true);
  });

  it("keeps investment theses private and validates complete input", async () => {
    const newUser = async (email: string) => {
      const response = await request(app).post("/api/v1/auth/register").send({ name: "Thesis User", email, password: "test-password-123" });
      expect(response.status).toBe(201);
      return response.body.data.accessToken as string;
    };
    const first = await newUser("thesis-one@example.test");
    const second = await newUser("thesis-two@example.test");
    const input = {
      symbol: "elecon", thesis: "Attractive business", undervalued: "Discount to estimate",
      growthDrivers: "Demand", competitiveAdvantages: "Engineering", holdingPeriod: "Five years",
      valuationAssumptions: "Moderate growth", majorRisks: "Execution", invalidationConditions: "Loss of customers",
    };
    const invalid = await request(app).post("/api/v1/theses").set("Authorization", `Bearer ${first}`).send({ ...input, majorRisks: "" });
    expect(invalid.status).toBe(400);
    const created = await request(app).post("/api/v1/theses").set("Authorization", `Bearer ${first}`).send(input);
    expect(created.status).toBe(201);
    expect(created.body.data.symbol).toBe("ELECON");
    expect(created.body.meta.demo).toBe(true);
    const id = created.body.data.id as string;
    const otherList = await request(app).get("/api/v1/theses").set("Authorization", `Bearer ${second}`);
    expect(otherList.body.data).toEqual([]);
    expect((await request(app).put(`/api/v1/theses/${id}`).set("Authorization", `Bearer ${second}`).send(input)).status).toBe(404);
    expect((await request(app).delete(`/api/v1/theses/${id}`).set("Authorization", `Bearer ${second}`)).status).toBe(404);
    const updated = await request(app).put(`/api/v1/theses/${id}`).set("Authorization", `Bearer ${first}`).send({ ...input, majorRisks: "New risk" });
    expect(updated.body.data.majorRisks).toBe("New risk");
    expect((await request(app).delete(`/api/v1/theses/${id}`).set("Authorization", `Bearer ${first}`)).status).toBe(204);
  });

  it("reports low confidence for demo and unavailable research metrics", async () => {
    const response = await request(app).get("/api/v1/companies/ELECON");
    expect(response.status).toBe(200);
    expect(response.body.data.dataConfidence.overall).toBe("LOW");
    expect(response.body.data.dataConfidence.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ metric: "ROCE", value: 29.6, confidence: "LOW" }),
      expect.objectContaining({ metric: "CFO/PAT", value: null, confidence: "LOW" }),
      expect.objectContaining({ metric: "Promoter pledging", value: null, confidence: "LOW" }),
      expect.objectContaining({ metric: "Order book", value: null, confidence: "LOW" }),
    ]));
  });

  it("validates DCF inputs", async () => {
    const response = await request(app).post("/api/v1/valuation/dcf").send({
      currentRevenue: 1000,
      revenueGrowth: 0.12,
      ebitMargin: 0.20,
      taxRate: 0.25,
      depreciation: 40,
      capex: 60,
      changeInWorkingCapital: 30,
      wacc: 0.11,
      terminalGrowth: 0.04,
      netDebt: 100,
      sharesOutstanding: 10,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.intrinsicValuePerShare).toBeGreaterThan(0);
  });

  it("returns DCF sensitivity with invalid WACC/growth cells marked unavailable", async () => {
    const response = await request(app).post("/api/v1/valuation/sensitivity").send({
      input: {
        currentRevenue: 1000,
        revenueGrowth: 0.1,
        ebitMargin: 0.2,
        taxRate: 0.25,
        depreciation: 40,
        capex: 60,
        changeInWorkingCapital: 20,
        wacc: 0.1,
        terminalGrowth: 0.03,
        netDebt: 100,
        sharesOutstanding: 10,
      },
      waccValues: [0.1, 0.12],
      terminalGrowthValues: [0.02, 0.14],
    });
    expect(response.status).toBe(200);
    expect(response.body.data[0].values[1].intrinsicValuePerShare).toBeNull();
    expect(response.body.data[1].values[0].intrinsicValuePerShare).toBeGreaterThan(0);
  });

  it("returns transparent bear, base, and bull DCF scenarios", async () => {
    const response = await request(app).post("/api/v1/valuation/scenarios").send({
      input: {
        currentRevenue: 1000,
        revenueGrowth: 0.1,
        ebitMargin: 0.2,
        taxRate: 0.25,
        depreciation: 40,
        capex: 60,
        changeInWorkingCapital: 20,
        wacc: 0.1,
        terminalGrowth: 0.03,
        netDebt: 100,
        sharesOutstanding: 10,
      },
    });
    expect(response.status).toBe(200);
    expect(response.body.data.map((scenario: { name: string }) => scenario.name)).toEqual(["bear", "base", "bull"]);
    expect(response.body.data[0].valuation.intrinsicValuePerShare)
      .toBeLessThan(response.body.data[2].valuation.intrinsicValuePerShare);
  });

  it("returns an opportunity score with missing-data confidence", async () => {
    const response = await request(app).post("/api/v1/scoring/opportunity").send({
      scores: { businessQuality: 100, financialStrength: 80 },
    });
    expect(response.status).toBe(200);
    expect(response.body.data.score).toBe(32);
    expect(response.body.data.confidencePercent).toBe(35);
    expect(response.body.data.missingCategories).toContain("governance");
    expect(response.body.meta.confidenceMeaning).toContain("source reliability and freshness are not verified");
  });

  it("requires cited evidence for governance flags", async () => {
    const response = await request(app).post("/api/v1/governance/assess").send({
      evidence: [{
        metric: "promoterPledgePercent",
        value: 12,
        source: "Exchange shareholding filing",
        date: "2026-12-31",
        reportingPeriod: "Q3 FY27",
        sourceUrl: "https://example.test/filing",
      }],
    });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.data.flags[0].classification).toBe("UNVERIFIED_EVIDENCE");
    expect(response.body.data.flags[0].evidence.source).toBe("Exchange shareholding filing");
  });

  it("accepts a partial governance threshold override", async () => {
    const response = await request(app).post("/api/v1/governance/assess").send({
      evidence: [{ metric: "promoterPledgePercent", value: 5, source: "Filing", date: "2026-12-31", reportingPeriod: "Q3" }],
      thresholds: { promoterPledgePercent: 10 },
    });
    expect(response.status).toBe(200);
    expect(response.body.data.flags).toHaveLength(0);
  });

  it("rejects malformed JSON and invalid access tokens", async () => {
    const malformed = await request(app).post("/api/v1/screeners/run").set("Content-Type", "application/json").send('{"minRoce":');
    expect(malformed.status).toBe(400);
    const token = await request(app).get("/api/v1/portfolio").set("Authorization", "Bearer invalid.token.value");
    expect(token.status).toBe(401);
    const expired = jwt.sign({ sub: "example" }, "development-only-secret-change-me", { expiresIn: -1 });
    expect((await request(app).get("/api/v1/portfolio").set("Authorization", `Bearer ${expired}`)).status).toBe(401);
  });

  it("reports database failures explicitly during registration and login", async () => {
    const previousUrl = process.env.DATABASE_URL;
    await disconnectPrisma();
    process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/alphalens_test?connect_timeout=1";
    try {
      const databaseApp = createApp();
      const input = { name: "Test User", email: "db-error@example.test", password: "test-password-123" };
      const registered = await request(databaseApp).post("/api/v1/auth/register").send(input);
      const loggedIn = await request(databaseApp).post("/api/v1/auth/login").send(input);
      expect(registered.status).toBe(503);
      expect(loggedIn.status).toBe(503);
      expect(registered.body.error.code).toBe("DATABASE_UNAVAILABLE");
      expect(loggedIn.body.error.code).toBe("DATABASE_UNAVAILABLE");
    } finally {
      await disconnectPrisma();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });

  it("rejects simultaneous duplicate registrations", async () => {
    const isolatedApp = createApp();
    const body = { name: "Concurrent User", email: "concurrent@example.test", password: "test-password-123" };
    const responses = await Promise.all([
      request(isolatedApp).post("/api/v1/auth/register").send(body),
      request(isolatedApp).post("/api/v1/auth/register").send(body),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it("filters the demo screener", async () => {
    const response = await request(app).post("/api/v1/screeners/run").send({
      minRoce: 30,
      maxDebtEquity: 0.5,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.every((company: { roce: number }) => company.roce >= 30)).toBe(true);
  });

  it("does not classify demo companies as hidden gems when core inputs are missing", async () => {
    const response = await request(app).get("/api/v1/screeners/hidden-gems");
    expect(response.status).toBe(200);
    expect(response.body.meta.demo).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    for (const result of response.body.data) {
      expect(result.eligible).toBe(false);
      expect(result.missingData).toContain("Operating cash flow");
      expect(result.missingData).toContain("Operating margin");
    }
  });

  it("registers and protects portfolio operations", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Test Investor",
      email: `investor-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    expect(registered.status).toBe(201);
    const accessToken = registered.body.data.accessToken as string;

    const portfolio = await request(app)
      .get("/api/v1/portfolio")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(portfolio.status).toBe(200);

    const unauthenticated = await request(app).get("/api/v1/watchlists");
    expect(unauthenticated.status).toBe(401);
  });

  it("rotates refresh tokens", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Refresh Investor",
      email: `refresh-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    const refreshCookie = registered.headers["set-cookie"]?.[0];
    expect(refreshCookie).toContain("refresh_token=");
    expect(refreshCookie).toContain("HttpOnly");

    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    const replayed = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookie);
    expect(replayed.status).toBe(401);
  });

  it("revokes the refresh token on logout", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Logout Investor",
      email: `logout-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    const refreshCookie = registered.headers["set-cookie"]?.[0];
    const loggedOut = await request(app).post("/api/v1/auth/logout").set("Cookie", refreshCookie);
    expect(loggedOut.status).toBe(200);
    expect(loggedOut.body.data.loggedOut).toBe(true);

    const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", refreshCookie);
    expect(refreshed.status).toBe(401);
  });

  it("fails safely when AI provider is not configured", async () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const response = await request(app).post("/api/v1/ai/research").send({
      prompt: "Analyze the company",
      symbol: "TATAELXSI",
    });
    if (previous) process.env.OPENAI_API_KEY = previous;
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("AI_PROVIDER_NOT_CONFIGURED");
  });

  it("does not claim password reset instructions were sent without delivery configuration", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Reset Investor",
      email: `reset-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    expect(registered.status).toBe(201);
    const existingAccount = await request(app).post("/api/v1/auth/forgot-password").send({
      email: registered.body.data.user.email,
    });
    const unknownAccount = await request(app).post("/api/v1/auth/forgot-password").send({
      email: `unknown-${Date.now()}@example.com`,
    });

    expect(existingAccount.status).toBe(503);
    expect(existingAccount.body.error.code).toBe("PASSWORD_RESET_DELIVERY_UNAVAILABLE");
    expect(unknownAccount.status).toBe(503);
    expect(unknownAccount.body.error).toEqual(existingAccount.body.error);
  });

  it("reports data refresh as unavailable when no live provider is configured", async () => {
    const response = await request(app).post("/api/v1/data/refresh");
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("DATA_PROVIDER_NOT_CONFIGURED");
    expect(response.body.data).toBeUndefined();
  });

  it("requires authentication for CSV imports", async () => {
    const response = await request(app)
      .post("/api/v1/data/import/csv")
      .attach("file", Buffer.from("symbol,quantity\nKPITTECH,10"), "holdings.csv");
    expect(response.status).toBe(401);
  });

  it("imports validated CSV holdings into the authenticated portfolio", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "CSV Investor",
      email: `csv-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    const token = registered.body.data.accessToken as string;
    const imported = await request(app)
      .post("/api/v1/data/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("symbol,quantity,averageCost\nKPITTECH,12,1200\nELECON,5,500"), "portfolio.csv");
    expect(imported.status).toBe(200);
    expect(imported.body.data.importedRows).toBe(2);
    expect(imported.body.data.persisted).toBe(false);

    const portfolio = await request(app).get("/api/v1/portfolio").set("Authorization", `Bearer ${token}`);
    expect(portfolio.body.data.holdings).toHaveLength(2);
    expect(portfolio.body.data.invested).toBe(16900);
  });

  it("does not substitute purchase cost for missing portfolio quotes", async () => {
    const isolatedApp = createApp();
    const registered = await request(isolatedApp).post("/api/v1/auth/register").send({
      name: "Quote Investor",
      email: `quote-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    const authorization = `Bearer ${registered.body.data.accessToken as string}`;
    const imported = await request(isolatedApp)
      .post("/api/v1/data/import/csv")
      .set("Authorization", authorization)
      .attach("file", Buffer.from("symbol,quantity,averageCost\nKPITTECH,2,1000\nUNKNOWN,3,200"), "holdings.csv");
    expect(imported.status).toBe(200);

    const portfolio = await request(isolatedApp).get("/api/v1/portfolio").set("Authorization", authorization);
    expect(portfolio.body.data.invested).toBe(2600);
    expect(portfolio.body.data.marketValue).toBeNull();
    expect(portfolio.body.data.unrealizedPnL).toBeNull();
    expect(portfolio.body.data.holdings).toEqual(expect.arrayContaining([
      expect.objectContaining({ symbol: "KPITTECH", currentPrice: 1476, priceSource: "demo" }),
      expect.objectContaining({ symbol: "UNKNOWN", currentPrice: null, priceSource: "unavailable" }),
    ]));

    const missing = portfolio.body.data.holdings.find((holding: { symbol: string }) => holding.symbol === "UNKNOWN");
    expect((await request(isolatedApp).delete(`/api/v1/portfolio/holdings/${missing.id}`).set("Authorization", authorization)).status).toBe(204);
    const complete = await request(isolatedApp).get("/api/v1/portfolio").set("Authorization", authorization);
    expect(complete.body.data.marketValue).toBe(2952);
    expect(complete.body.data.unrealizedPnL).toBe(952);

    const added = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", authorization)
      .send({ symbol: "another", quantity: 1, averageCost: 50 });
    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({ symbol: "ANOTHER", currentPrice: null, priceSource: "unavailable" });
    const mixedCase = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", authorization)
      .send({ symbol: "cams", quantity: 1, averageCost: 50 });
    expect(mixedCase.body.data).toMatchObject({ symbol: "CAMS", currentPrice: 4068, priceSource: "demo" });
  });

  it("rejects malformed CSV without changing holdings", async () => {
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "CSV Validation",
      email: `csv-validation-${Date.now()}@example.com`,
      password: "StrongPass123!",
    });
    const token = registered.body.data.accessToken as string;
    const imported = await request(app)
      .post("/api/v1/data/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("symbol,quantity,averageCost\nKPITTECH,not-a-number,1200"), "portfolio.csv");
    expect(imported.status).toBe(400);

    const portfolio = await request(app).get("/api/v1/portfolio").set("Authorization", `Bearer ${token}`);
    expect(portfolio.body.data.holdings).toHaveLength(2);
  });

  it("rejects ambiguous duplicate CSV columns without changing holdings", async () => {
    const isolatedApp = createApp();
    const registered = await request(isolatedApp).post("/api/v1/auth/register").send({
      name: "CSV Duplicates", email: "csv-duplicates@example.test", password: "test-password-123",
    });

    const token = `Bearer ${registered.body.data.accessToken as string}`;
    const before = await request(isolatedApp).get("/api/v1/portfolio").set("Authorization", token);
    const imported = await request(isolatedApp).post("/api/v1/data/import/csv")
      .set("Authorization", token)
      .attach("file", Buffer.from("symbol,quantity,Quantity,averageCost\nKPITTECH,2,99,1200"), "portfolio.csv");
    expect(imported.status).toBe(400);
    const after = await request(isolatedApp).get("/api/v1/portfolio").set("Authorization", token);
    expect(after.body.data).toEqual(before.body.data);
  });

  it("validates holding symbols and preserves IDs when the same holding is saved twice", async () => {
    const isolatedApp = createApp();
    const registered = await request(isolatedApp).post("/api/v1/auth/register").send({
      name: "Holding User", email: "holding-repeat@example.test", password: "test-password-123",
    });
    const token = `Bearer ${registered.body.data.accessToken as string}`;
    const invalid = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", token)
      .send({ symbol: "  ", quantity: 1, averageCost: 1 });
    expect(invalid.status).toBe(400);
    const oversized = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", token)
      .send({ symbol: "ELECON", quantity: 1e100, averageCost: 2 });
    expect(oversized.status).toBe(400);
    const first = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", token)
      .send({ symbol: "ELECON", quantity: 2, averageCost: 20 });
    const second = await request(isolatedApp).post("/api/v1/portfolio/holdings").set("Authorization", token)
      .send({ symbol: "elecon", quantity: 3, averageCost: 30 });
    expect(second.body.data.id).toBe(first.body.data.id);
    const portfolio = await request(isolatedApp).get("/api/v1/portfolio").set("Authorization", token);
    expect(portfolio.body.data.holdings).toEqual([expect.objectContaining({ id: first.body.data.id, quantity: 3, averageCost: 30 })]);
  });
});
