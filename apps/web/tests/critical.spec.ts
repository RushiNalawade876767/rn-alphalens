import { expect, test } from "@playwright/test";

const companyFixture = {
  symbol: "ELECON",
  name: "Elecon Engineering",
  sector: "Industrials",
  industry: "Industrial Machinery",
  marketCap: 6840,
  price: 612,
  change: 3.1,
  roce: 29.6,
  roe: 24.1,
  revenueCagr: 18.7,
  patCagr: 31.2,
  debtEquity: 0.12,
  pe: 29.8,
  score: 84,
  risk: "Moderate",
  fairValue: 690,
  dataFreshness: "Demo fixture",
  label: "Hidden Gem Candidate",
  dataConfidence: {
    overall: "LOW",
    reason: "Demo values are not independently sourced or verified; financial data coverage is incomplete.",
    metrics: [
      { metric: "ROCE", value: 29.6, unit: "%", confidence: "LOW", reason: "Demo fixture; source and reporting date are not verified." },
      { metric: "CFO/PAT", value: null, unit: "", confidence: "LOW", reason: "Cash-flow evidence is unavailable." },
    ],
  },
  financialHistory: [
    { period: "FY23", revenue: 100, pat: 12, roce: 21.6 },
    { period: "FY24", revenue: 114, pat: 15, roce: 25.6 },
    { period: "FY25", revenue: 129, pat: 19, roce: 29.6 },
  ],
};

test("opens dashboard and research navigation", async ({ page }) => {
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.route("**/api/v1/companies/ELECON", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: companyFixture, meta: { demo: true } }) });
  });
  await page.route("**/api/v1/valuation/dcf", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { enterpriseValue: 1600, equityValue: 1500, intrinsicValuePerShare: 150, projectedFcff: [10], terminalValue: 100 } }),
    });
  });
  await page.route("**/api/v1/valuation/scenarios", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: ["bear", "base", "bull"].map((name, index) => ({ name, valuation: { intrinsicValuePerShare: 130 + index * 20 } })) }),
    });
  });
  await page.route("**/api/v1/valuation/sensitivity", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: [{ wacc: 0.1, values: [{ terminalGrowth: 0.03, intrinsicValuePerShare: 150 }] }] }),
    });
  });
  await page.goto("/");
  await expect(page.getByText("Research Attention")).toBeVisible();
  await expect(page.getByText("What deserves your research?")).toBeVisible();
  await expect(page.getByText("₹6.8K Cr")).toBeVisible();
  await expect(page.getByText("25,960.20")).toHaveCount(0);
  await expect(page.getByText("Live feed not configured").first()).toBeVisible();
  await expect(page.getByText("Live governance monitoring unavailable")).toBeVisible();

  await page.goto("/research/ELECON");
  await expect(page.getByRole("heading", { name: "Elecon Engineering" })).toBeVisible();
  await expect(page.getByText("Demo fixture", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Financial data confidence" })).toBeVisible();
  await expect(page.getByRole("row", { name: /CFO\/PAT Unavailable Low/ })).toBeVisible();
  await expect(page.getByText("Low confidence")).toBeVisible();
  await page.getByRole("button", { name: "Valuation" }).click();
  await expect(page.getByText("Intrinsic value")).toBeVisible();
  await expect(page.locator(".valuation-output > strong")).toHaveText("₹150");
});

test("does not present annual demo figures as governance evidence", async ({ page }) => {
  await page.route("**/api/v1/companies/ELECON", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: companyFixture, meta: { demo: true } }) });
  });
  await page.goto("/research/ELECON");
  await page.getByRole("button", { name: "Governance" }).click();
  await expect(page.getByRole("heading", { name: "Source-linked governance evidence · ELECON" })).toBeVisible();
  await expect(page.getByText("No evidence entered. Add a source-linked metric to assess it.")).toBeVisible();
  await expect(page.getByText("Promoter shares are pledged.")).toHaveCount(0);
  await expect(page.getByText("Indexed growth · demo fixture")).toHaveCount(0);
});

test("does not imply confidence when research metadata is absent", async ({ page }) => {
  const { dataConfidence: _dataConfidence, ...companyWithoutConfidence } = companyFixture;
  await page.route("**/api/v1/companies/ELECON", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: companyWithoutConfidence, meta: { demo: true } }) });
  });
  await page.goto("/research/ELECON");
  await expect(page.getByText("Confidence metadata was not supplied. Do not treat the displayed values as verified.")).toBeVisible();
  await expect(page.getByText("Low confidence")).toHaveCount(0);
});

test("assesses user-entered cited governance evidence and labels its verification limits", async ({ page }) => {
  let submitted: { evidence: Array<{ metric: string; value: number; source: string; reportingPeriod: string; sourceUrl?: string }> } | null = null;
  await page.route("**/api/v1/companies/ELECON", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: companyFixture, meta: { demo: true } }) });
  });
  await page.route("**/api/v1/governance/assess", async (route) => {
    submitted = route.request().postDataJSON() as NonNullable<typeof submitted>;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          riskScore: 22,
          confidencePercent: 9,
          coveredMetrics: ["promoterPledgePercent"],
          missingMetrics: ["auditorResignation", "qualifiedAuditOpinion", "relatedPartyTransactionsPercent", "debtToEquity", "interestCoverage", "cfoToPat", "receivablesGrowthPercent", "equityDilutionPercent", "customerConcentrationPercent", "orderBookCancellationPercent"],
          flags: [{
            metric: "promoterPledgePercent",
            severity: "HIGH",
            classification: "UNVERIFIED_EVIDENCE",
            interpretationClassification: "FORWARD_LOOKING_JUDGMENT",
            description: "Promoter shares are pledged.",
            evidence: { metric: "promoterPledgePercent", value: 12, source: "Exchange shareholding filing", date: "2026-12-31", reportingPeriod: "Q3 FY27", sourceUrl: "https://example.test/filing" },
            potentialImpact: "Pledged shares can face forced-sale risk if collateral terms are breached.",
            monitoringRequirement: "Review each exchange shareholding filing and any pledge invocation disclosure.",
            thesisInvalidationCondition: "Material pledge increase, invocation, or evidence of promoter liquidity stress.",
          }],
        },
        meta: { model: "Evidence-based screening rules", thresholdsConfigurable: true },
      }),
    });
  });

  await page.goto("/research/ELECON");
  await page.getByRole("button", { name: "Governance" }).click();
  await page.getByLabel("Governance metric").selectOption("promoterPledgePercent");
  await page.getByLabel("Evidence value").fill("12");
  await page.getByLabel("Evidence source", { exact: true }).fill("Exchange shareholding filing");
  await page.getByLabel("Evidence date").fill("2026-12-31");
  await page.getByLabel("Reporting period").fill("Q3 FY27");
  await page.getByLabel("Evidence source URL").fill("https://example.test/filing");
  await page.getByRole("button", { name: "Add evidence" }).click();
  await page.getByRole("button", { name: "Assess evidence" }).click();

  await expect(page.getByText("Reported evidence (user-submitted; unverified):")).toBeVisible();
  await expect(page.getByText("Forward-looking judgment:")).toBeVisible();
  await expect(page.getByText("Evidence coverage")).toBeVisible();
  await expect(page.getByText("9%")).toBeVisible();
  await expect(page.getByRole("article").getByRole("link", { name: "Open source" })).toHaveAttribute("rel", "noreferrer");
  expect(submitted?.evidence[0]).toMatchObject({
    metric: "promoterPledgePercent",
    value: 12,
    source: "Exchange shareholding filing",
    reportingPeriod: "Q3 FY27",
    sourceUrl: "https://example.test/filing",
  });
});

test("runs custom screener and shows demo matches", async ({ page }) => {
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.route("**/api/v1/screeners/run", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.goto("/screener");
  await expect(page.getByRole("heading", { name: "Screen the Indian market" })).toBeVisible();
  await page.getByRole("button", { name: "Run screen" }).click();
  await expect(page.getByText("matches")).toBeVisible();
});

test("does not label companies with missing inputs as hidden-gem candidates", async ({ page }) => {
  await page.route("**/api/v1/screeners/hidden-gems", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({
      data: [{ company: companyFixture, symbol: "ELECON", eligible: false, reasons: [], missingData: ["Operating cash flow", "Operating margin"] }],
      meta: { demo: true, disclaimer: "Illustrative data only" },
    }) });
  });
  await page.goto("/discover");
  await expect(page.getByText("No demo companies meet all criteria with available data.")).toBeVisible();
  await expect(page.getByText("Unavailable inputs: Operating cash flow, Operating margin.")).toBeVisible();
  await expect(page.getByText("These are not established hidden-gem candidates.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Elecon Engineering/ })).toBeVisible();
});

test("creates, edits and deletes a thesis while disclosing unavailable alerts", async ({ page }) => {
  let saved: Record<string, string> | null = null;
  await page.route("**/api/v1/theses**", async (route) => {
    const method = route.request().method();
    if (method === "GET") {
      await route.fulfill({ json: { data: saved ? [saved] : [], meta: { demo: true } } });
    } else if (method === "POST" || method === "PUT") {
      saved = { ...route.request().postDataJSON(), id: "thesis-1", status: "ACTIVE" };
      await route.fulfill({ status: method === "POST" ? 201 : 200, json: { data: saved, meta: { demo: true } } });
    } else if (method === "DELETE") {
      saved = null;
      await route.fulfill({ status: 204 });
    } else {
      await route.abort();
    }
  });
  await page.goto("/theses?symbol=ELECON");
  await expect(page.getByText(/Automatic contradiction alerts are unavailable/)).toBeVisible();
  await expect(page.getByText("Demo storage: theses are lost when the API restarts.")).toBeVisible();
  await expect(page.getByLabel("Symbol")).toHaveValue("ELECON");
  for (const label of [
    "Why the business is attractive", "Why it may be undervalued", "Expected growth drivers",
    "Competitive advantages", "Expected holding period", "Valuation assumptions", "Major risks",
    "Thesis invalidation conditions",
  ]) await page.getByLabel(label).fill(`Notes for ${label}`);
  await page.getByRole("button", { name: "Save thesis" }).click();
  await expect(page.getByText("Saved for this demo session only.")).toBeVisible();
  const entry = page.getByRole("region", { name: "Saved investment theses" }).locator("article");
  await expect(entry.getByText("ELECON")).toBeVisible();
  await entry.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Major risks").fill("Updated execution risk");
  await page.getByRole("button", { name: "Save thesis" }).click();
  await expect(entry.getByText("Updated execution risk")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await entry.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No investment theses saved yet.")).toBeVisible();
});

test("resets screener filters and ignores a pending result", async ({ page }) => {
  let releaseResponse = () => {};
  const pendingResponse = new Promise<void>((resolve) => { releaseResponse = resolve; });
  let requestReceived = false;
  await page.route("**/api/v1/screeners/run", async (route) => {
    requestReceived = true;
    await pendingResponse;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.goto("/screener");
  await expect(page.getByText("Run screen to see matches")).toBeVisible();
  await page.getByRole("slider").nth(0).fill("35");
  await page.getByRole("slider").nth(1).fill("1");
  await page.getByRole("button", { name: "Run screen" }).click();
  await expect.poll(() => requestReceived).toBe(true);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("slider").nth(0)).toHaveValue("20");
  await expect(page.getByRole("slider").nth(1)).toHaveValue("0.5");
  const response = page.waitForResponse("**/api/v1/screeners/run");
  releaseResponse();
  await response;
  await expect(page.getByText("Run screen to see matches")).toBeVisible();
  await expect(page.getByRole("row", { name: /Elecon Engineering/ })).toHaveCount(0);
});

test("adds a dashboard company card to the user's first watchlist", async ({ page }) => {
  const watchlist = { id: "watchlist-1", name: "Core Research", stocks: [] as Array<{ id: string; symbol: string }> };
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.route("**/api/v1/watchlists**", async (route) => {
    if (route.request().method() === "POST") {
      const requestBody = route.request().postDataJSON() as { symbol: string };
      watchlist.stocks.push({ id: "stock-1", symbol: requestBody.symbol });
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: watchlist }) });
      return;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [watchlist] }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Add ELECON to watchlist" }).click();
  await expect(page.getByRole("status")).toContainText("Added to Core Research.");
  expect(watchlist.stocks).toEqual([{ id: "stock-1", symbol: "ELECON" }]);
});

test("research actions add a watchlist item and prefill portfolio symbol", async ({ page }) => {
  const watchlist = { id: "watchlist-1", name: "Core", stocks: [] as Array<{ id: string; symbol: string }> };
  await page.route("**/api/v1/companies/ELECON", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: companyFixture, meta: { demo: true } }) });
  });
  await page.route("**/api/v1/watchlists**", async (route) => {
    if (route.request().method() === "POST") {
      watchlist.stocks.push({ id: "stock-1", symbol: "ELECON" });
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: watchlist }) });
      return;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [watchlist] }) });
  });
  await page.route("**/api/v1/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { invested: 0, marketValue: 0, unrealizedPnL: 0, holdings: [] }, meta: { demo: true } }),
    });
  });
  await page.goto("/research/ELECON");
  await page.getByRole("button", { name: "Watchlist" }).click();
  await expect(page.getByRole("status")).toContainText("ELECON added to Core.");
  await page.getByRole("button", { name: "Add holding" }).click();
  await expect(page).toHaveURL(/\/portfolio\?symbol=ELECON$/);
  await expect(page.getByLabel("Symbol")).toHaveValue("ELECON");
});

test("shows data source configuration and unavailable freshness", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/data/status", async (route) => {
    attempts += 1;
    if (attempts <= 2) {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "STATUS_UNAVAILABLE", message: "Status service temporarily unavailable." } }) });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: {
        liveProvidersConfigured: false,
        demoDatasetActive: true,
        sources: [
          { name: "NSE", status: "NOT_CONFIGURED", lastSuccessfulUpdate: null },
          { name: "Licensed market provider", status: "NOT_CONFIGURED", lastSuccessfulUpdate: null },
        ],
      } }),
    });
  });
  await page.goto("/data-sources");
  await expect(page.getByRole("alert")).toContainText("Status service temporarily unavailable.");
  await page.getByRole("alert").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Data Sources" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("Demo fixtures are active. They are illustrative only and must not be used as live market or investment data.")).toBeVisible();
  await expect(page.getByText("Licensed market provider")).toBeVisible();
  await expect(page.getByText("Last successful update").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Data source status" })).toBeVisible();
});

test("shows company API failures instead of stale local fixture data", async ({ page }) => {
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "SERVICE_UNAVAILABLE", message: "Company service is unavailable" } }),
    });
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Company service is unavailable");
  await expect(page.getByText("Elecon Engineering")).toHaveCount(0);
});

test("logs in without persisting the access token in browser storage", async ({ page }) => {
  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { accessToken: "test-access-token", user: { name: "Test User", email: "test@example.com" } } }),
    });
  });
  await page.route("**/api/v1/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { invested: 0, marketValue: 0, unrealizedPnL: 0, holdings: [] }, meta: { demo: true } }),
    });
  });
  await page.goto("/login");
  await page.getByLabel("Email").fill("test@example.com");
  await page.getByLabel("Password").fill("test-password");
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(page).toHaveURL(/\/portfolio$/);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("imports a CSV holding and refreshes the portfolio from the API", async ({ page }) => {
  let holdings: Array<{ id: string; symbol: string; quantity: number; averageCost: number; currentPrice: number }> = [];
  await page.route("**/api/v1/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { invested: 1000, marketValue: 1000, unrealizedPnL: 0, holdings }, meta: { demo: true } }),
    });
  });
  await page.route("**/api/v1/data/import/csv", async (route) => {
    holdings = [{ id: "csv-holding", symbol: "ELECON", quantity: 2, averageCost: 500, currentPrice: 500 }];
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { filename: "positions.csv", importedRows: 1, symbols: ["ELECON"], persisted: false, demo: true } }),
    });
  });
  await page.goto("/portfolio");
  await page.locator('input[type="file"]').setInputFiles({
    name: "positions.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("symbol,quantity,averageCost\nELECON,2,500\n"),
  });
  await expect(page.getByText("1 holdings imported to this demo session.")).toBeVisible();
  await expect(page.getByText("ELECON")).toBeVisible();
});

test("adds a company to an API-backed watchlist", async ({ page }) => {
  const watchlist = { id: "watchlist-1", name: "Core", stocks: [] as Array<{ id: string; symbol: string }> };
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.route("**/api/v1/watchlists**", async (route) => {
    if (route.request().method() === "POST") {
      watchlist.stocks.push({ id: "stock-1", symbol: "ELECON" });
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: watchlist.stocks[0] }) });
      return;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [watchlist] }) });
  });
  await page.goto("/watchlist");
  await page.getByLabel("Stock symbol").fill("ELECON");
  await page.getByRole("button", { name: "Add stock" }).click();
  await expect(page.getByRole("row", { name: /Elecon Engineering ELECON/ })).toBeVisible();
});

test("keeps watchlist symbols visible when company details are unavailable", async ({ page }) => {
  const watchlist = { id: "watchlist-unknown", name: "Research", stocks: [{ id: "stock-unknown", symbol: "ZZZUNKNOWN" }] };
  await page.route("**/api/v1/companies", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [companyFixture], meta: { total: 1, demo: true } }) });
  });
  await page.route("**/api/v1/watchlists**", async (route) => {
    if (route.request().method() === "DELETE") {
      watchlist.stocks = [];
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: [watchlist] }) });
  });
  await page.goto("/watchlist");
  const row = page.getByRole("row", { name: /Company data unavailable ZZZUNKNOWN/ });
  await expect(row).toBeVisible();
  await expect(row.getByText("Unavailable").first()).toBeVisible();
  await row.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No stocks in this watchlist yet.")).toBeVisible();
});

test("adds a holding from the portfolio UI", async ({ page }) => {
  let holdings: Array<{ id: string; symbol: string; quantity: number; averageCost: number; currentPrice: number }> = [];
  await page.route("**/api/v1/portfolio", async (route) => {
    const invested = holdings.reduce((sum, item) => sum + item.quantity * item.averageCost, 0);
    const marketValue = holdings.reduce((sum, item) => sum + item.quantity * item.currentPrice, 0);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: { invested, marketValue, unrealizedPnL: marketValue - invested, holdings }, meta: { demo: true } }),
    });

  });
  await page.route("**/api/v1/portfolio/holdings", async (route) => {
    const input = route.request().postDataJSON() as { symbol: string; quantity: number; averageCost: number };
    holdings = [{
      id: "holding-1",
      symbol: input.symbol,
      quantity: input.quantity,
      averageCost: input.averageCost,
      currentPrice: input.averageCost,
    }];
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: holdings[0] }) });
  });

  await page.goto("/portfolio");
  await expect(page.getByText("No holdings yet. Add one or import a CSV.")).toBeVisible();
  await page.getByRole("button", { name: "Add holding" }).click();
  await page.getByLabel("Symbol").fill("ELECON");
  await page.getByLabel("Quantity").fill("5");
  await page.getByLabel("Average cost (₹)").fill("500");
  await page.getByRole("button", { name: "Save holding" }).click();
  await expect(page.getByText("Holding saved.")).toBeVisible();
  await expect(page.getByText("ELECON")).toBeVisible();
});

test("shows unavailable values for holdings without a quote", async ({ page }) => {
  await page.route("**/api/v1/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          invested: 2600,
          marketValue: null,
          unrealizedPnL: null,
          holdings: [
            { id: "known", symbol: "KPITTECH", quantity: 2, averageCost: 1000, currentPrice: 1476, priceSource: "demo" },
            { id: "unknown", symbol: "UNKNOWN", quantity: 3, averageCost: 200, currentPrice: null, priceSource: "unavailable" },
          ],
        },
        meta: { demo: false },
      }),
    });
  });
  await page.goto("/portfolio");
  await expect(page.getByText("₹1,476 (demo)")).toBeVisible();
  await expect(page.getByRole("row", { name: /UNKNOWN/ }).getByText("Unavailable")).toHaveCount(2);
  await expect(page.locator(".portfolio-summary").getByText("Unavailable")).toHaveCount(2);
  await expect(page.getByText(/Quotes are demo fixtures, not live prices/)).toBeVisible();
});

test("reports a database failure and retries loading the portfolio", async ({ page }) => {
  let attempts = 0;
  let databaseAvailable = false;
  await page.route("**/api/v1/portfolio", async (route) => {
    attempts += 1;
    if (!databaseAvailable) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "DATABASE_UNAVAILABLE", message: "Portfolio data is unavailable" } }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: { invested: 1000, marketValue: 1476, unrealizedPnL: 476, holdings: [
          { id: "holding-1", symbol: "KPITTECH", quantity: 1, averageCost: 1000, currentPrice: 1476, priceSource: "demo" },
        ] },
        meta: { demo: false },
      }),
    });
  });
  await page.goto("/portfolio");
  await expect(page.getByRole("alert")).toContainText("Portfolio data is unavailable");
  await expect(page.locator(".portfolio-summary").getByText("Unavailable")).toHaveCount(3);
  await expect(page.getByText("No holdings yet. Add one or import a CSV.")).toHaveCount(0);
  const failedAttempts = attempts;
  databaseAvailable = true;
  await page.getByRole("button", { name: "Retry loading portfolio" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /KPITTECH/ })).toBeVisible();
  expect(attempts).toBe(failedAttempts + 1);
});

test("ignores an older portfolio failure after a newer request succeeds", async ({ page }) => {
  let attempts = 0;
  let firstCompleted = false;
  await page.route("**/api/v1/portfolio", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "DATABASE_UNAVAILABLE", message: "Old database failure" } }),
      });
      firstCompleted = true;
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: { invested: 1000, marketValue: 1476, unrealizedPnL: 476, holdings: [
          { id: "holding-1", symbol: "KPITTECH", quantity: 1, averageCost: 1000, currentPrice: 1476, priceSource: "demo" },
        ] },
        meta: { demo: false },
      }),
    });
  });
  await page.goto("/portfolio");
  await expect(page.getByRole("row", { name: /KPITTECH/ })).toBeVisible();
  await expect.poll(() => firstCompleted).toBe(true);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /KPITTECH/ })).toBeVisible();
});

test("preserves the prompt and allows retry when the AI provider fails", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/ai/research", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "AI_PROVIDER_NOT_CONFIGURED", message: "No AI provider is configured." } }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { answer: "Demo research response.", provider: "test", citations: [] } }),
    });
  });
  await page.goto("/copilot");
  const prompt = page.getByPlaceholder("Ask about fundamentals, valuation or governance...");
  await prompt.fill("Analyze this company");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("alert")).toHaveText("No AI provider is configured.");
  await expect(prompt).toHaveValue("Analyze this company");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("Demo research response.")).toBeVisible();
  expect(attempts).toBe(2);
});
