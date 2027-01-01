export type GovernanceMetric =
  | "promoterPledgePercent"
  | "auditorResignation"
  | "qualifiedAuditOpinion"
  | "relatedPartyTransactionsPercent"
  | "debtToEquity"
  | "interestCoverage"
  | "cfoToPat"
  | "receivablesGrowthPercent"
  | "equityDilutionPercent"
  | "customerConcentrationPercent"
  | "orderBookCancellationPercent";

export type RiskSeverity = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface GovernanceEvidence {
  metric: GovernanceMetric;
  value: number;
  source: string;
  date: string;
  reportingPeriod: string;
  sourceUrl?: string;
  evidenceDescription?: string;
}

interface Rule {
  threshold: number;
  direction: "above" | "below";
  severity: RiskSeverity;
  description: string;
  potentialImpact: string;
  monitoringRequirement: string;
  thesisInvalidationCondition: string;
}

const rules: Record<GovernanceMetric, Rule> = {
  promoterPledgePercent: {
    threshold: 0,
    direction: "above",
    severity: "HIGH",
    description: "Promoter shares are pledged.",
    potentialImpact: "Pledged shares can face forced-sale risk if collateral terms are breached.",
    monitoringRequirement: "Review each exchange shareholding filing and any pledge invocation disclosure.",
    thesisInvalidationCondition: "Material pledge increase, invocation, or evidence of promoter liquidity stress.",
  },
  auditorResignation: {
    threshold: 0,
    direction: "above",
    severity: "CRITICAL",
    description: "Auditor resignation has been reported.",
    potentialImpact: "A sudden auditor exit can interrupt assurance and requires reading the disclosed reasons.",
    monitoringRequirement: "Review the resignation letter, board response, successor appointment, and filing timeline.",
    thesisInvalidationCondition: "Unresolved resignation reasons or a qualified successor audit opinion.",
  },
  qualifiedAuditOpinion: {
    threshold: 0,
    direction: "above",
    severity: "HIGH",
    description: "A qualified audit opinion has been recorded.",
    potentialImpact: "The qualification may affect the reliability of specific reported balances or disclosures.",
    monitoringRequirement: "Read the qualification scope and verify whether management resolved it in later filings.",
    thesisInvalidationCondition: "Material qualification remains unresolved or expands in scope.",
  },
  relatedPartyTransactionsPercent: {
    threshold: 20,
    direction: "above",
    severity: "MODERATE",
    description: "Related-party transactions exceed the configured revenue percentage threshold.",
    potentialImpact: "Large related-party flows may increase conflict-of-interest and pricing-transparency risk.",
    monitoringRequirement: "Compare transaction terms, counterparties, balances, and approvals with annual filings.",
    thesisInvalidationCondition: "Undisclosed counterparties, unexplained balances, or adverse auditor remarks.",
  },
  debtToEquity: {
    threshold: 1,
    direction: "above",
    severity: "MODERATE",
    description: "Debt/equity exceeds the configured threshold.",
    potentialImpact: "Leverage can reduce financial flexibility and increase refinancing sensitivity.",
    monitoringRequirement: "Track debt maturity, interest cost, cash generation, and covenant disclosures.",
    thesisInvalidationCondition: "Leverage rises while operating cash flow or interest coverage deteriorates.",
  },
  interestCoverage: {
    threshold: 1.5,
    direction: "below",
    severity: "HIGH",
    description: "Interest coverage is below the configured threshold.",
    potentialImpact: "Operating earnings may provide limited protection against interest obligations.",
    monitoringRequirement: "Recalculate on each reported period and monitor borrowing terms.",
    thesisInvalidationCondition: "Coverage remains below 1.0x or debt service becomes impaired.",
  },
  cfoToPat: {
    threshold: 0.5,
    direction: "below",
    severity: "MODERATE",
    description: "Operating cash flow is weak relative to positive reported profit.",
    potentialImpact: "Weak conversion can indicate working-capital absorption or lower earnings quality.",
    monitoringRequirement: "Inspect receivables, inventory, customer advances, and cash-flow statements over multiple years.",
    thesisInvalidationCondition: "Repeated weak conversion with rising receivables or borrowings.",
  },
  receivablesGrowthPercent: {
    threshold: 20,
    direction: "above",
    severity: "MODERATE",
    description: "Receivables growth exceeds the configured threshold.",
    potentialImpact: "Collections may lag reported sales growth and consume working capital.",
    monitoringRequirement: "Compare receivables growth with revenue growth and overdue-balance disclosures.",
    thesisInvalidationCondition: "Persistent divergence from sales growth or material overdue balances.",
  },
  equityDilutionPercent: {
    threshold: 10,
    direction: "above",
    severity: "MODERATE",
    description: "Equity dilution exceeds the configured threshold.",
    potentialImpact: "Dilution can reduce per-share ownership and future earnings participation.",
    monitoringRequirement: "Track diluted shares, issuance terms, use of proceeds, and employee options.",
    thesisInvalidationCondition: "Repeated dilution without credible returns on new capital.",
  },
  customerConcentrationPercent: {
    threshold: 30,
    direction: "above",
    severity: "MODERATE",
    description: "A customer concentration exposure exceeds the configured threshold.",
    potentialImpact: "Loss or renegotiation of a large customer relationship may materially affect revenue.",
    monitoringRequirement: "Review concentration disclosures, contract duration, renewal terms, and customer diversification.",
    thesisInvalidationCondition: "Large customer loss without replacement demand or margin resilience.",
  },
  orderBookCancellationPercent: {
    threshold: 10,
    direction: "above",
    severity: "HIGH",
    description: "Order-book cancellations exceed the configured threshold.",
    potentialImpact: "Order-book conversion and execution visibility may be weaker than headline backlog suggests.",
    monitoringRequirement: "Track cancellations, additions, execution schedules, customer mix, and working-capital needs.",
    thesisInvalidationCondition: "Cancellations accelerate or disclosed orders fail to convert into revenue.",
  },
};

const severityPoints: Record<RiskSeverity, number> = {
  LOW: 5,
  MODERATE: 12,
  HIGH: 22,
  CRITICAL: 35,
};

const monitoredMetrics = Object.keys(rules) as GovernanceMetric[];

export interface GovernanceRiskResult {
  riskScore: number;
  confidencePercent: number;
  coveredMetrics: GovernanceMetric[];
  missingMetrics: GovernanceMetric[];
  flags: Array<{
    metric: GovernanceMetric;
    severity: RiskSeverity;
    classification: "UNVERIFIED_EVIDENCE";
    interpretationClassification: "FORWARD_LOOKING_JUDGMENT";
    description: string;
    evidence: GovernanceEvidence;
    potentialImpact: string;
    monitoringRequirement: string;
    thesisInvalidationCondition: string;
  }>;
}

export function assessGovernanceRisk(
  evidence: GovernanceEvidence[],
  thresholdOverrides: Partial<Record<GovernanceMetric, number>> = {},
): GovernanceRiskResult {
  const configuredRules = {
    ...rules,
    ...Object.fromEntries(Object.entries(thresholdOverrides).map(([metric, threshold]) => {
      if (!Number.isFinite(threshold)) throw new RangeError(`Threshold for ${metric} must be finite.`);
      return [metric, { ...rules[metric as GovernanceMetric], threshold }];
    })),
  } as Record<GovernanceMetric, Rule>;

  const flags = evidence
    .filter((item) => Number.isFinite(item.value) && item.source.trim().length > 0 &&
      item.reportingPeriod.trim().length > 0 && !Number.isNaN(Date.parse(item.date)))
    .flatMap((item) => {
      const rule = configuredRules[item.metric];
      const breached = rule.direction === "above" ? item.value > rule.threshold : item.value < rule.threshold;
      if (!breached) return [];
      return [{
        metric: item.metric,
        severity: rule.severity,
        classification: "UNVERIFIED_EVIDENCE" as const,
        interpretationClassification: "FORWARD_LOOKING_JUDGMENT" as const,
        description: item.evidenceDescription ?? rule.description,
        evidence: item,
        potentialImpact: rule.potentialImpact,
        monitoringRequirement: rule.monitoringRequirement,
        thesisInvalidationCondition: rule.thesisInvalidationCondition,
      }];
    })
    .sort((left, right) => right.evidence.date.localeCompare(left.evidence.date));

  const coveredMetrics = [...new Set(evidence
    .filter((item) => Number.isFinite(item.value) && item.source.trim().length > 0 &&
      item.reportingPeriod.trim().length > 0 && !Number.isNaN(Date.parse(item.date)))
    .map((item) => item.metric))];
  const missingMetrics = monitoredMetrics.filter((metric) => !coveredMetrics.includes(metric));
  const metricPoints = new Map<GovernanceMetric, number>();
  for (const flag of flags) {
    metricPoints.set(flag.metric, Math.max(metricPoints.get(flag.metric) ?? 0, severityPoints[flag.severity]));
  }
  const riskScore = Math.min(100, [...metricPoints.values()].reduce((sum, points) => sum + points, 0));
  return {
    riskScore,
    confidencePercent: Math.round(coveredMetrics.length / monitoredMetrics.length * 100),
    coveredMetrics,
    missingMetrics,
    flags,
  };
}
