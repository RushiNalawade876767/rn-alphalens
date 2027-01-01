import { describe, expect, it } from "vitest";
import {
  calculateFundamentalMetrics,
  assessGovernanceRisk,
  cagr,
  dcfSensitivity,
  dcfValue,
  freeCashFlow,
  opportunityScore,
  peg,
  roce,
  roe,
  scoreBand,
  scoreOpportunity,
  screenHiddenGems,
} from "./index.js";

describe("financial engine", () => {
  it("calculates CAGR correctly", () => {
    expect(cagr(100, 133.1, 3)).toBeCloseTo(0.1, 5);
  });

  it("rejects invalid CAGR inputs", () => {
    expect(cagr(0, 100, 5)).toBeNull();
    expect(cagr(100, 200, 0)).toBeNull();
    expect(cagr(-1, 200, 2)).toBeNull();
    expect(cagr(100, -1, 2)).toBeNull();
    expect(cagr(100, 0, 2)).toBe(-1);
    expect(cagr(Number.NaN, 2, 1)).toBeNull();
  });

  it("calculates profitability ratios", () => {
    expect(roce(18, 100)).toBe(18);
    expect(roe(12, 80)).toBe(15);
  });

  it("does not report profitability for non-positive capital or overflowing ratios", () => {
    expect(roe(-10, -50)).toBeNull();
    expect(roce(-10, -50)).toBeNull();
    expect(roe(Number.MAX_VALUE, 1)).toBeNull();
    expect(peg(Number.MAX_VALUE, Number.MIN_VALUE)).toBeNull();
    const metrics = calculateFundamentalMetrics({
      revenue: Number.MIN_VALUE, ebit: 1, currentAssets: Number.MAX_VALUE,
      currentLiabilities: -Number.MAX_VALUE, receivables: Number.MAX_VALUE, priorReceivables: 1,
    });
    expect(metrics.profitability.operatingMargin).toBeNull();
    expect(metrics.balanceSheet.netWorkingCapital).toBeNull();
    expect(metrics.cashFlow.receivablesGrowth).toBeNull();
  });

  it("calculates free cash flow and PEG", () => {
    expect(freeCashFlow(100, 35)).toBe(65);
    expect(freeCashFlow(Number.NaN, 1)).toBeNull();
    expect(peg(20, 10)).toBe(2);
    expect(peg(20, -5)).toBeNull();
    expect(peg(-20, 10)).toBeNull();
  });

  it("calculates DCF intrinsic value", () => {
    const result = dcfValue({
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
    expect(result).not.toBeNull();
    expect(result?.intrinsicValuePerShare).toBeGreaterThan(0);
    expect(result?.projectedFcff).toHaveLength(5);
    expect(result?.projectedFcff[1]).toBeGreaterThan(result?.projectedFcff[0] ?? 0);
  });

  it("rejects invalid DCF assumptions", () => {
    expect(dcfValue({
      currentRevenue: 1000,
      revenueGrowth: 0.12,
      ebitMargin: 0.20,
      taxRate: 0.25,
      depreciation: 40,
      capex: 60,
      changeInWorkingCapital: 30,
      wacc: 0.04,
      terminalGrowth: 0.05,
      netDebt: 100,
      sharesOutstanding: 10,
    })).toBeNull();
    expect(dcfValue({
      currentRevenue: 1000,
      revenueGrowth: 0.12,
      ebitMargin: 0.2,
      taxRate: 0.25,
      depreciation: 40,
      capex: 60,
      changeInWorkingCapital: 30,
      wacc: 0.11,
      terminalGrowth: 0.04,
      netDebt: 100,
      sharesOutstanding: 0,
    })).toBeNull();
    expect(dcfValue({
      currentRevenue: 1000,
      revenueGrowth: 0.12,
      ebitMargin: 0.2,
      taxRate: 0.25,
      depreciation: 40,
      capex: 60,
      changeInWorkingCapital: 30,
      wacc: 0.11,
      terminalGrowth: 0.04,
      netDebt: 100,
      sharesOutstanding: 10,
      projectionYears: 0,
    })).toBeNull();
  });

  it("calculates financial ratios and preserves missing values", () => {
    const metrics = calculateFundamentalMetrics({
      revenue: 1000,
      grossProfit: 400,
      ebit: 200,
      netProfit: 100,
      averageEquity: 500,
      averageCapitalEmployed: 800,
      averageTotalAssets: 1200,
      totalDebt: 100,
      netDebt: 50,
      cash: 50,
      interestExpense: 20,
      currentAssets: 300,
      inventory: 80,
      currentLiabilities: 150,
      cfo: 120,
      capex: 30,
      receivables: 110,
      priorReceivables: 100,
    });
    expect(metrics.profitability).toMatchObject({
      roe: 20,
      roce: 25,
      roa: 8.333333333333332,
      operatingMargin: 20,
      netProfitMargin: 10,
      grossMargin: 40,
    });
    expect(metrics.balanceSheet).toMatchObject({
      debtToEquity: 0.2,
      netDebtToEquity: 0.1,
      interestCoverage: 10,
      currentRatio: 2,
      quickRatio: 220 / 150,
      netWorkingCapital: 150,
    });
    expect(metrics.cashFlow).toMatchObject({
      freeCashFlow: 90,
      cfoToPat: 1.2,
      fcfToPat: 0.9,
    });
    expect(metrics.cashFlow.receivablesGrowth).toBeCloseTo(10, 10);
    expect(calculateFundamentalMetrics({ revenue: 100, netProfit: 50 }).profitability.roe).toBeNull();
  });

  it("marks score completeness and does not award missing categories", () => {
    const full = scoreOpportunity({
      businessQuality: 100,
      financialStrength: 100,
      growthQuality: 100,
      cashFlowQuality: 100,
      governance: 100,
      valuation: 100,
      competitiveAdvantage: 100,
      capitalAllocation: 100,
    });
    const incomplete = scoreOpportunity({
      businessQuality: 100,
      financialStrength: 100,
      growthQuality: 100,
      cashFlowQuality: 100,
    });
    expect(full.score).toBe(100);
    expect(full.confidencePercent).toBe(100);
    expect(incomplete.score).toBeLessThan(full.score);
    expect(incomplete.confidencePercent).toBe(65);
    expect(incomplete.classification).toBe("Insufficient Data");
    expect(scoreOpportunity({}).classification).toBe("Insufficient Data");
    expect(incomplete.missingCategories).toContain("governance");
  });

  it("applies configurable scoring weights and validates score ranges", () => {
    expect(opportunityScore(
      { businessQuality: 100, financialStrength: 0 },
      {
        businessQuality: 0.2,
        financialStrength: 0.8,
        growthQuality: 0,
        cashFlowQuality: 0,
        governance: 0,
        valuation: 0,
        competitiveAdvantage: 0,
        capitalAllocation: 0,
      },
    )).toBe(20);
    expect(() => scoreBand(Number.NaN)).toThrow(RangeError);
    expect(() => scoreOpportunity({ businessQuality: 101 })).toThrow(RangeError);
  });

  it("scores and classifies opportunity quality", () => {
    const score = opportunityScore({
      businessQuality: 90,
      financialStrength: 85,
      growthQuality: 80,
      cashFlowQuality: 82,
      governance: 78,
      valuation: 72,
      competitiveAdvantage: 88,
      capitalAllocation: 84,
    });
    expect(score).toBeGreaterThanOrEqual(80);
    expect(scoreBand(score)).toBe("Strong");
  });

  it("creates a DCF sensitivity table and rejects invalid combinations", () => {
    const base = {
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
    };
    const table = dcfSensitivity(base, [0.1, 0.12], [0.02, 0.14]);
    expect(table).toHaveLength(2);
    expect(table[0].values[0].intrinsicValuePerShare).toBeGreaterThan(table[1].values[0].intrinsicValuePerShare ?? 0);
    expect(table[1].values[1].intrinsicValuePerShare).toBeNull();
  });

  it("screens only candidates with passing and complete core metrics", () => {
    const result = screenHiddenGems([
      { symbol: "PASS", marketCap: 1000, roce: 20, roe: 15, operatingCashFlow: 10, operatingMargin: 12, debtToEquity: 0.2 },
      { symbol: "MISSING", marketCap: 1000, roce: null, roe: 15, operatingCashFlow: 10, operatingMargin: 12, debtToEquity: 0.2 },
      { symbol: "FAIL", marketCap: 1000, roce: 10, roe: 15, operatingCashFlow: 10, operatingMargin: 12, debtToEquity: 0.2 },
    ]);
    expect(result[0].eligible).toBe(true);
    expect(result[1].eligible).toBe(false);
    expect(result[1].missingData).toContain("ROCE");
    expect(result[2].reasons).toContain("ROCE must be greater than 15%");
  });

  it("does not treat negative debt-to-equity as a healthy balance sheet", () => {
    const [result] = screenHiddenGems([
      { symbol: "NEGATIVE", marketCap: 1000, roce: 20, roe: 15, operatingCashFlow: 10, operatingMargin: 12, debtToEquity: -2 },
    ]);
    expect(result.eligible).toBe(false);
  });

  it("labels governance evidence as unverified and separates interpretations", () => {
    const result = assessGovernanceRisk([
      {
        metric: "promoterPledgePercent",
        value: 12,
        source: "Exchange shareholding filing",
        date: "2026-12-31",
        reportingPeriod: "Q3 FY27",
        sourceUrl: "https://example.test/disclosure",
      },
      {
        metric: "interestCoverage",
        value: 1.2,
        source: "Annual report",
        date: "2026-03-31",
        reportingPeriod: "FY26",
      },
      {
        metric: "debtToEquity",
        value: 0.2,
        source: "",
        date: "2026-03-31",
        reportingPeriod: "FY26",
      },
    ]);
    expect(result.flags).toHaveLength(2);
    expect(result.flags[0].classification).toBe("UNVERIFIED_EVIDENCE");
    expect(result.flags[0].interpretationClassification).toBe("FORWARD_LOOKING_JUDGMENT");
    expect(result.flags[0].evidence.source).toBe("Exchange shareholding filing");
    expect(result.riskScore).toBe(44);
    expect(result.confidencePercent).toBe(18);
    expect(result.missingMetrics).toContain("debtToEquity");
  });
});
