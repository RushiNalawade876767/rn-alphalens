const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export type ApiError = {
  code: string;
  message: string;
};

export type Company = {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  marketCap: number;
  price: number;
  change: number;
  roce: number;
  roe: number;
  revenueCagr: number;
  patCagr: number;
  debtEquity: number;
  pe: number;
  score: number;
  risk: string;
  fairValue: number;
  dataFreshness: string;
  label: string;
  description?: string;
  dataConfidence?: {
    overall: "LOW";
    reason: string;
    metrics: Array<{ metric: string; value: number | null; unit: string; confidence: "LOW"; reason: string }>;
  };
  financialHistory?: Array<{ period: string; revenue: number; pat: number; roce: number }>;
  redFlags?: Array<{ title: string; severity: string; description: string; source: string; date: string }>;
};

export type Watchlist = {
  id: string;
  name: string;
  stocks: Array<{ id: string; symbol: string; notes?: string; targetPrice?: number }>;
};

export type ThesisInput = {
  symbol: string;
  thesis: string;
  undervalued: string;
  growthDrivers: string;
  competitiveAdvantages: string;
  holdingPeriod: string;
  valuationAssumptions: string;
  majorRisks: string;
  invalidationConditions: string;
};

export type Thesis = ThesisInput & { id: string; status: string };

export type DataStatus = {
  liveProvidersConfigured: boolean;
  demoDatasetActive: boolean;
  sources: Array<{ name: string; status: string; lastSuccessfulUpdate: string | null }>;
};

async function refreshAccessToken(): Promise<boolean> {
  const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) return false;
  const body = await response.json() as { data?: { accessToken?: string } };
  if (!body.data?.accessToken) return false;
  accessToken = body.data.accessToken;
  return true;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const send = (token: string | null) => fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
    credentials: "include",
  });
  let response = await send(accessToken);
  if (response.status === 401 && !path.startsWith("/api/v1/auth/")) {
    if (await refreshAccessToken()) response = await send(accessToken);
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error?.message ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export const api = {
  companies: () => request<{ data: Company[]; meta: { total: number; demo: boolean } }>("/api/v1/companies"),
  company: (symbol: string) => request<{ data: Company; meta: { demo: boolean } }>(`/api/v1/companies/${encodeURIComponent(symbol)}`),
  hiddenGems: () => request<{ data: Array<{ company: Company; eligible: boolean; reasons: string[]; missingData: string[] }>; meta: { demo: boolean; disclaimer: string } }>("/api/v1/screeners/hidden-gems"),
  screenCompanies: (filters: { minRoce?: number; maxDebtEquity?: number }) =>
    request<{ data: Company[]; meta: { total: number; demo: boolean } }>("/api/v1/screeners/run", {
      method: "POST",
      body: JSON.stringify(filters),
    }),
  login: (email: string, password: string) => request<{ data: { accessToken: string; user: { name: string; email: string } } }>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }),
  logout: async () => {
    const result = await request<{ data: { loggedOut: boolean } }>("/api/v1/auth/logout", { method: "POST" });
    setAccessToken(null);
    return result;
  },
  register: (name: string, email: string, password: string) => request<{ data: { accessToken: string; user: { name: string; email: string } } }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  }),
  aiResearch: (prompt: string, symbol?: string) => request<{ data: { answer: string; provider: string; citations: string[] } }>("/api/v1/ai/research", {
    method: "POST",
    body: JSON.stringify({ prompt, symbol }),
  }),
  dataStatus: () => request<{ data: DataStatus }>("/api/v1/data/status"),
  theses: () => request<{ data: Thesis[]; meta: { demo: boolean } }>("/api/v1/theses"),
  createThesis: (input: ThesisInput) => request<{ data: Thesis; meta: { demo: boolean } }>("/api/v1/theses", {
    method: "POST",
    body: JSON.stringify(input),
  }),
  updateThesis: (id: string, input: ThesisInput) => request<{ data: Thesis; meta: { demo: boolean } }>(`/api/v1/theses/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  }),
  deleteThesis: (id: string) => request<void>(`/api/v1/theses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  portfolio: () => request<{ data: { invested: number; marketValue: number | null; unrealizedPnL: number | null; holdings: Array<{ id: string; symbol: string; quantity: number; averageCost: number; currentPrice: number | null; priceSource: "demo" | "unavailable" }> }; meta: { demo: boolean } }>("/api/v1/portfolio"),
  addHolding: (symbol: string, quantity: number, averageCost: number) => request<{ data: { id: string; symbol: string; quantity: number; averageCost: number; currentPrice: number | null; priceSource: "demo" | "unavailable" } }>("/api/v1/portfolio/holdings", {
    method: "POST",
    body: JSON.stringify({ symbol, quantity, averageCost }),
  }),
  updateHolding: (id: string, updates: { quantity?: number; averageCost?: number }) => request(`/api/v1/portfolio/holdings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  }),
  deleteHolding: (id: string) => request<void>(`/api/v1/portfolio/holdings/${encodeURIComponent(id)}`, { method: "DELETE" }),
  importHoldingsCsv: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const send = (token: string | null) => fetch(`${API_BASE}/api/v1/data/import/csv`, {
      method: "POST",
      body: formData,
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    let response = await send(accessToken);
    if (response.status === 401 && await refreshAccessToken()) response = await send(accessToken);
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error?.message ?? `Request failed (${response.status})`);
    return body as { data: { filename: string; importedRows: number; symbols: string[]; persisted: boolean; demo?: boolean } };
  },
  watchlists: () => request<{ data: Watchlist[]; meta?: { demo: boolean } }>("/api/v1/watchlists"),
  createWatchlist: (name: string) => request<{ data: Watchlist }>("/api/v1/watchlists", {
    method: "POST",
    body: JSON.stringify({ name }),
  }),
  addWatchlistStock: (watchlistId: string, symbol: string, details?: { notes?: string; targetPrice?: number }) => request<{ data: Watchlist }>(`/api/v1/watchlists/${encodeURIComponent(watchlistId)}/stocks`, {
    method: "POST",
    body: JSON.stringify({ symbol, ...details }),
  }),
  removeWatchlistStock: (watchlistId: string, stockId: string) => request<void>(`/api/v1/watchlists/${encodeURIComponent(watchlistId)}/stocks/${encodeURIComponent(stockId)}`, {
    method: "DELETE",
  }),
  dcf: (input: DcfInput) => request<{ data: DcfResult }>("/api/v1/valuation/dcf", {
    method: "POST",
    body: JSON.stringify(input),
  }),
  dcfSensitivity: (input: DcfInput, waccValues: number[], terminalGrowthValues: number[]) =>
    request<{ data: Array<{ wacc: number; values: Array<{ terminalGrowth: number; intrinsicValuePerShare: number | null }> }> }>("/api/v1/valuation/sensitivity", {
      method: "POST",
      body: JSON.stringify({ input, waccValues, terminalGrowthValues }),
    }),
  dcfScenarios: (input: DcfInput) =>
    request<{ data: Array<{ name: string; valuation: DcfResult | null }> }>("/api/v1/valuation/scenarios", {
      method: "POST",
      body: JSON.stringify({ input }),
    }),
  assessGovernance: (evidence: GovernanceEvidenceInput[]) =>
    request<{ data: GovernanceAssessment; meta: { model: string; thresholdsConfigurable: boolean } }>("/api/v1/governance/assess", {
      method: "POST",
      body: JSON.stringify({ evidence }),
    }),
};

export type DcfInput = {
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
};

export type DcfResult = {
  enterpriseValue: number;
  equityValue: number;
  intrinsicValuePerShare: number;
  projectedFcff: number[];
  terminalValue: number;
};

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

export type GovernanceEvidenceInput = {
  metric: GovernanceMetric;
  value: number;
  source: string;
  date: string;
  reportingPeriod: string;
  sourceUrl?: string;
  evidenceDescription?: string;
};

export type GovernanceAssessment = {
  riskScore: number;
  confidencePercent: number;
  coveredMetrics: GovernanceMetric[];
  missingMetrics: GovernanceMetric[];
  flags: Array<{
    metric: GovernanceMetric;
    severity: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
    classification: "UNVERIFIED_EVIDENCE";
    interpretationClassification: "FORWARD_LOOKING_JUDGMENT";
    description: string;
    evidence: GovernanceEvidenceInput;
    potentialImpact: string;
    monitoringRequirement: string;
    thesisInvalidationCondition: string;
  }>;
};

export const governanceMetrics: Array<{ value: GovernanceMetric; label: string }> = [
  { value: "promoterPledgePercent", label: "Promoter pledge (%)" },
  { value: "auditorResignation", label: "Auditor resignation (0/1)" },
  { value: "qualifiedAuditOpinion", label: "Qualified audit opinion (0/1)" },
  { value: "relatedPartyTransactionsPercent", label: "Related-party transactions (% of revenue)" },
  { value: "debtToEquity", label: "Debt / equity (x)" },
  { value: "interestCoverage", label: "Interest coverage (x)" },
  { value: "cfoToPat", label: "Cash flow from operations / PAT (x)" },
  { value: "receivablesGrowthPercent", label: "Receivables growth (%)" },
  { value: "equityDilutionPercent", label: "Equity dilution (%)" },
  { value: "customerConcentrationPercent", label: "Customer concentration (%)" },
  { value: "orderBookCancellationPercent", label: "Order-book cancellations (%)" },
];
