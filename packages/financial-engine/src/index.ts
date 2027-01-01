export function safeDivide(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : null;
}

export function cagr(startValue: number, endValue: number, years: number): number | null {
  if (!Number.isFinite(startValue) || !Number.isFinite(endValue) || !Number.isFinite(years)) return null;
  if (startValue <= 0 || endValue < 0 || years <= 0) return null;
  const result = Math.pow(endValue / startValue, 1 / years) - 1;
  return Number.isFinite(result) ? result : null;
}

export function ratio(numerator: number, denominator: number): number | null {
  return safeDivide(numerator, denominator);
}

export function roce(ebit: number, averageCapitalEmployed: number): number | null {
  return averageCapitalEmployed > 0 ? asPercent(safeDivide(ebit, averageCapitalEmployed)) : null;
}

export function roe(netProfit: number, averageEquity: number): number | null {
  return averageEquity > 0 ? asPercent(safeDivide(netProfit, averageEquity)) : null;
}

export function freeCashFlow(cfo: number, capex: number): number | null {
  if (!Number.isFinite(cfo) || !Number.isFinite(capex)) return null;
  const result = cfo - capex;
  return Number.isFinite(result) ? result : null;
}

export function peg(pe: number, epsGrowthPercent: number): number | null {
  if (!Number.isFinite(pe) || !Number.isFinite(epsGrowthPercent) || pe <= 0 || epsGrowthPercent <= 0) return null;
  return safeDivide(pe, epsGrowthPercent);
}

export interface DcfInput {
  currentRevenue: number;
  revenueGrowth: number;
  ebitMargin: number;
  taxRate: number;
  depreciation: number;
  capex: number;
  changeInWorkingCapital: number;
  wacc: number;
  terminalGrowth: number;
  netDebt: number;
  sharesOutstanding: number;
  projectionYears?: number;
}

export interface DcfResult {
  enterpriseValue: number;
  equityValue: number;
  intrinsicValuePerShare: number;
  projectedFcff: number[];
  terminalValue: number;
}

export function dcfValue(input: DcfInput): DcfResult | null {
  const numericInputs = [
    input.currentRevenue,
    input.revenueGrowth,
    input.ebitMargin,
    input.taxRate,
    input.depreciation,
    input.capex,
    input.changeInWorkingCapital,
    input.wacc,
    input.terminalGrowth,
    input.netDebt,
    input.sharesOutstanding,
  ];
  if (numericInputs.some((value) => !Number.isFinite(value))) return null;

  const years = input.projectionYears ?? 5;
  if (!Number.isInteger(years) || years < 1 || years > 50) return null;
  if (input.currentRevenue <= 0 || input.revenueGrowth <= -1) return null;
  if (input.ebitMargin < 0 || input.taxRate < 0 || input.taxRate > 1) return null;
  if (input.depreciation < 0 || input.capex < 0 || input.sharesOutstanding <= 0) return null;
  if (input.wacc <= 0 || input.terminalGrowth <= -1 || input.wacc <= input.terminalGrowth) return null;

  let revenue = input.currentRevenue;
  let presentValue = 0;
  const projectedFcff: number[] = [];

  for (let year = 1; year <= years; year += 1) {
    revenue *= 1 + input.revenueGrowth;
    const scale = revenue / input.currentRevenue;
    const ebit = revenue * input.ebitMargin;
    const fcff = ebit * (1 - input.taxRate) +
      input.depreciation * scale -
      input.capex * scale -
      input.changeInWorkingCapital * scale;
    if (!Number.isFinite(fcff)) return null;
    projectedFcff.push(fcff);
    presentValue += fcff / Math.pow(1 + input.wacc, year);
  }

  const finalFcff = projectedFcff[projectedFcff.length - 1];
  const terminalValue = finalFcff * (1 + input.terminalGrowth) / (input.wacc - input.terminalGrowth);
  const enterpriseValue = presentValue + terminalValue / Math.pow(1 + input.wacc, years);
  const equityValue = enterpriseValue - input.netDebt;
  const intrinsicValuePerShare = equityValue / input.sharesOutstanding;
  if (![terminalValue, enterpriseValue, equityValue, intrinsicValuePerShare].every(Number.isFinite)) return null;

  return { enterpriseValue, equityValue, intrinsicValuePerShare, projectedFcff, terminalValue };
}

export function dcfSensitivity(
  input: DcfInput,
  waccValues: number[],
  terminalGrowthValues: number[],
): Array<{ wacc: number; values: Array<{ terminalGrowth: number; intrinsicValuePerShare: number | null }> }> {
  return waccValues.map((wacc) => ({
    wacc,
    values: terminalGrowthValues.map((terminalGrowth) => ({
      terminalGrowth,
      intrinsicValuePerShare: dcfValue({ ...input, wacc, terminalGrowth })?.intrinsicValuePerShare ?? null,
    })),
  }));
}

export interface FundamentalInput {
  revenue?: number | null;
  grossProfit?: number | null;
  ebit?: number | null;
  netProfit?: number | null;
  averageEquity?: number | null;
  averageCapitalEmployed?: number | null;
  averageTotalAssets?: number | null;
  totalDebt?: number | null;
  netDebt?: number | null;
  cash?: number | null;
  interestExpense?: number | null;
  currentAssets?: number | null;
  inventory?: number | null;
  currentLiabilities?: number | null;
  cfo?: number | null;
  capex?: number | null;
  receivables?: number | null;
  priorReceivables?: number | null;
}

function present(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function positiveDenominatorRatio(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (!present(numerator) || !present(denominator) || denominator <= 0) return null;
  return safeDivide(numerator, denominator);
}

function asPercent(value: number | null): number | null {
  if (value === null) return null;
  const result = value * 100;
  return Number.isFinite(result) ? result : null;
}

export function calculateFundamentalMetrics(input: FundamentalInput) {
  const revenue = input.revenue;
  const workingCapital = present(input.currentAssets) && present(input.currentLiabilities)
    ? input.currentAssets - input.currentLiabilities
    : null;
  const profitability = {
    roe: present(input.netProfit) && present(input.averageEquity) ? roe(input.netProfit, input.averageEquity) : null,
    roce: present(input.ebit) && present(input.averageCapitalEmployed) ? roce(input.ebit, input.averageCapitalEmployed) : null,
    roa: present(input.netProfit) && present(input.averageTotalAssets)
      ? asPercent(positiveDenominatorRatio(input.netProfit, input.averageTotalAssets))
      : null,
    operatingMargin: present(input.ebit) ? asPercent(positiveDenominatorRatio(input.ebit, revenue)) : null,
    netProfitMargin: present(input.netProfit) ? asPercent(positiveDenominatorRatio(input.netProfit, revenue)) : null,
    grossMargin: present(input.grossProfit) ? asPercent(positiveDenominatorRatio(input.grossProfit, revenue)) : null,
  };

  const balanceSheet = {
    debtToEquity: positiveDenominatorRatio(input.totalDebt, input.averageEquity),
    netDebtToEquity: positiveDenominatorRatio(input.netDebt, input.averageEquity),
    interestCoverage: positiveDenominatorRatio(input.ebit, input.interestExpense),
    currentRatio: positiveDenominatorRatio(input.currentAssets, input.currentLiabilities),
    quickRatio: present(input.currentAssets) && present(input.inventory)
      ? positiveDenominatorRatio(input.currentAssets - input.inventory, input.currentLiabilities)
      : null,
    netWorkingCapital: present(workingCapital) ? workingCapital : null,
    cashToDebt: positiveDenominatorRatio(input.cash, input.totalDebt),
  };

  const fcf = present(input.cfo) && present(input.capex) ? freeCashFlow(input.cfo, input.capex) : null;
  const receivablesRatio = positiveDenominatorRatio(input.receivables, input.priorReceivables);
  const cashFlow = {
    cfo: present(input.cfo) ? input.cfo : null,
    freeCashFlow: fcf,
    cfoToPat: positiveDenominatorRatio(input.cfo, input.netProfit),
    fcfToPat: fcf === null ? null : positiveDenominatorRatio(fcf, input.netProfit),
    capexIntensity: present(input.capex) ? positiveDenominatorRatio(input.capex, revenue) : null,
    receivablesGrowth: receivablesRatio === null ? null : asPercent(receivablesRatio - 1),
  };

  const earningsIndicators: Array<{ name: string; score: number | null; evidence: number | null }> = [
    {
      name: "Cash conversion (CFO/PAT)",
      score: cashFlow.cfoToPat === null ? null : cashFlow.cfoToPat >= 1 ? 100 : cashFlow.cfoToPat >= 0.8 ? 75 : cashFlow.cfoToPat >= 0.5 ? 50 : 20,
      evidence: cashFlow.cfoToPat,
    },
    {
      name: "Free-cash-flow conversion (FCF/PAT)",
      score: cashFlow.fcfToPat === null ? null : cashFlow.fcfToPat >= 0.8 ? 100 : cashFlow.fcfToPat >= 0.5 ? 75 : cashFlow.fcfToPat >= 0 ? 50 : 10,
      evidence: cashFlow.fcfToPat,
    },
    {
      name: "Receivables discipline",
      score: cashFlow.receivablesGrowth === null ? null : cashFlow.receivablesGrowth <= 0 ? 100 : cashFlow.receivablesGrowth <= 10 ? 75 : cashFlow.receivablesGrowth <= 20 ? 45 : 15,
      evidence: cashFlow.receivablesGrowth,
    },
  ];
  const availableIndicators = earningsIndicators.filter((item): item is typeof item & { score: number } => item.score !== null);
  const earningsQuality = {
    score: availableIndicators.length
      ? Math.round(availableIndicators.reduce((sum, item) => sum + item.score, 0) / availableIndicators.length)
      : null,
    confidencePercent: Math.round(availableIndicators.length / earningsIndicators.length * 100),
    indicators: earningsIndicators,
    label: "Indicative only; limited to available cash-flow and receivables evidence",
  };

  return { profitability, balanceSheet, cashFlow, earningsQuality };
}

export const DEFAULT_SCORE_WEIGHTS = {
  businessQuality: 0.20,
  financialStrength: 0.15,
  growthQuality: 0.15,
  cashFlowQuality: 0.15,
  governance: 0.15,
  valuation: 0.10,
  competitiveAdvantage: 0.05,
  capitalAllocation: 0.05,
} as const;

export type ScoreCategory = keyof typeof DEFAULT_SCORE_WEIGHTS;
export type ScoreInput = Partial<Record<ScoreCategory, number | null>>;
export type ScoreWeights = Partial<Record<ScoreCategory, number>>;

export interface OpportunityScoreResult {
  score: number;
  confidencePercent: number;
  classification: string;
  contributions: Array<{ category: ScoreCategory; score: number | null; weight: number; weightedPoints: number }>;
  missingCategories: ScoreCategory[];
}

export function scoreOpportunity(input: ScoreInput, customWeights: ScoreWeights = {}): OpportunityScoreResult {
  const categories = Object.keys(DEFAULT_SCORE_WEIGHTS) as ScoreCategory[];
  const weights = Object.fromEntries(categories.map((category) => [
    category,
    customWeights[category] ?? DEFAULT_SCORE_WEIGHTS[category],
  ])) as Record<ScoreCategory, number>;
  const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(totalWeight) || totalWeight <= 0 || Object.values(weights).some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new RangeError("Scoring weights must be finite, non-negative, and have a positive total.");
  }

  const contributions = categories.map((category) => {
    const value = input[category];
    if (value === null || value === undefined) {
      return { category, score: null, weight: weights[category] / totalWeight, weightedPoints: 0 };
    }
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new RangeError(`Score for ${category} must be between 0 and 100.`);
    }
    const weight = weights[category] / totalWeight;
    return { category, score: value, weight, weightedPoints: value * weight };
  });
  const score = Math.round(contributions.reduce((sum, item) => sum + item.weightedPoints, 0));
  const availableWeight = contributions.reduce((sum, item) => sum + (item.score === null ? 0 : item.weight), 0);
  const missingCategories = contributions.filter((item) => item.score === null).map((item) => item.category);
  return {
    score,
    confidencePercent: Math.round(availableWeight * 100),
    classification: contributions.some((item) => item.score === null && item.weight > 0) ? "Insufficient Data" : scoreBand(score),
    contributions,
    missingCategories,
  };
}

export function opportunityScore(input: ScoreInput, customWeights: ScoreWeights = {}): number {
  return scoreOpportunity(input, customWeights).score;
}

export function scoreBand(score: number): string {
  if (!Number.isFinite(score) || score < 0 || score > 100) throw new RangeError("Score must be between 0 and 100.");
  if (score >= 90) return "Exceptional";
  if (score >= 80) return "Strong";
  if (score >= 70) return "Promising";
  if (score >= 60) return "Watchlist";
  if (score >= 40) return "Weak";
  return "High Risk";
}

export interface HiddenGemCandidate {
  symbol: string;
  marketCap: number | null;
  roce: number | null;
  roe: number | null;
  operatingCashFlow: number | null;
  operatingMargin: number | null;
  debtToEquity: number | null;
}

export interface HiddenGemCriteria {
  minMarketCap: number;
  maxMarketCap: number;
  minRoce: number;
  minRoe: number;
  minOperatingMargin: number;
  maxDebtToEquity: number;
}

export const DEFAULT_HIDDEN_GEM_CRITERIA: HiddenGemCriteria = {
  minMarketCap: 500,
  maxMarketCap: 20000,
  minRoce: 15,
  minRoe: 12,
  minOperatingMargin: 0,
  maxDebtToEquity: 0.5,
};

export function screenHiddenGems(
  candidates: HiddenGemCandidate[],
  criteria: HiddenGemCriteria = DEFAULT_HIDDEN_GEM_CRITERIA,
): Array<{ symbol: string; eligible: boolean; reasons: string[]; missingData: string[] }> {
  if (criteria.minMarketCap < 0 || criteria.maxMarketCap < criteria.minMarketCap) {
    throw new RangeError("Market capitalization range is invalid.");
  }
  return candidates.map((candidate) => {
    const reasons: string[] = [];
    const missingData: string[] = [];
    const check = (label: string, value: number | null, valid: (number: number) => boolean, failure: string) => {
      if (value === null || !Number.isFinite(value)) {
        missingData.push(label);
      } else if (!valid(value)) {
        reasons.push(failure);
      }
    };
    check("Market capitalization", candidate.marketCap, (value) => value >= criteria.minMarketCap && value <= criteria.maxMarketCap, "Market capitalization outside configured range");
    check("ROCE", candidate.roce, (value) => value > criteria.minRoce, `ROCE must be greater than ${criteria.minRoce}%`);
    check("ROE", candidate.roe, (value) => value > criteria.minRoe, `ROE must be greater than ${criteria.minRoe}%`);
    check("Operating cash flow", candidate.operatingCashFlow, (value) => value > 0, "Operating cash flow must be positive");
    check("Operating margin", candidate.operatingMargin, (value) => value > criteria.minOperatingMargin, `Operating margin must be greater than ${criteria.minOperatingMargin}%`);
    check("Debt/equity", candidate.debtToEquity, (value) => value >= 0 && value <= criteria.maxDebtToEquity, `Debt/equity must be non-negative and no more than ${criteria.maxDebtToEquity}`);
    return { symbol: candidate.symbol, eligible: reasons.length === 0 && missingData.length === 0, reasons, missingData };
  });
}

export { assessGovernanceRisk } from "./governance.js";
export type { GovernanceEvidence, GovernanceMetric, GovernanceRiskResult, RiskSeverity } from "./governance.js";
