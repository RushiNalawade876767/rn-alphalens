import React, { useRef, useState } from "react";
import type { FormEvent } from "react";
import { NavLink, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BarChart3, BriefcaseBusiness, ChevronDown, CircleGauge, Compass, Database,
  FileText, LayoutDashboard, Menu, Moon, Search, ShieldCheck,
  Sparkles, Star, Sun, TrendingUp,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useEffect } from "react";
import {
  api,
  governanceMetrics,
  setAccessToken,
  type Company,
  type DataStatus,
  type GovernanceAssessment,
  type GovernanceEvidenceInput,
  type Thesis,
  type ThesisInput,
  type Watchlist,
} from "./api";

const formatCr = (value: number) => `₹${value >= 1000 ? `${(value / 1000).toFixed(1)}K` : value.toFixed(0)} Cr`;
const formatChange = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;

function useCompanies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.companies().then((response) => {
      if (active) setCompanies(response.data);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Unable to load companies");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return { companies, loading, error };
}

async function addToFirstWatchlist(symbol: string): Promise<string> {
  const response = await api.watchlists();
  const list = response.data[0];
  if (!list) throw new Error("No watchlist is available.");
  await api.addWatchlistStock(list.id, symbol);
  return list.name;
}

function App() {
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    if (search.trim()) navigate(`/research/${search.trim().toUpperCase()}`);
  };

  return (
    <div className={`app ${theme}`} onChange={(event) => event.stopPropagation()}>
      <aside className={collapsed ? "sidebar collapsed" : "sidebar"}>
        <button className="brand" onClick={() => navigate("/")}>
          <span className="brand-mark"><BarChart3 size={19} /></span>
          {!collapsed && <span><strong>RN</strong> AlphaLens</span>}
        </button>
        <nav>
          <NavItem to="/" icon={<LayoutDashboard />} label="Dashboard" collapsed={collapsed} />
          <div className="nav-section">{!collapsed && "Discover"}</div>
          <NavItem to="/discover" icon={<Compass />} label="Hidden Gems" collapsed={collapsed} />
          <NavItem to="/screener" icon={<CircleGauge />} label="Custom Screener" collapsed={collapsed} />
          <div className="nav-section">{!collapsed && "Research"}</div>
          <NavItem to="/research/TATAELXSI" icon={<TrendingUp />} label="Stock Analysis" collapsed={collapsed} />
          <NavItem to="/valuation" icon={<BarChart3 />} label="Valuation" collapsed={collapsed} />
          <NavItem to="/copilot" icon={<Sparkles />} label="AI Copilot" collapsed={collapsed} />
          <div className="nav-section">{!collapsed && "Portfolio"}</div>
          <NavItem to="/portfolio" icon={<BriefcaseBusiness />} label="My Portfolio" collapsed={collapsed} />
          <NavItem to="/watchlist" icon={<Star />} label="Watchlist" collapsed={collapsed} />
          <NavItem to="/theses" icon={<FileText />} label="Investment Theses" collapsed={collapsed} />
          <div className="nav-section">{!collapsed && "System"}</div>
          <NavItem to="/data-sources" icon={<Database />} label="Data Sources" collapsed={collapsed} />
        </nav>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle navigation">
          <Menu size={18} /> {!collapsed && <span>Collapse</span>}
        </button>
      </aside>
      <main>
        <header className="topbar">
          <form className="global-search" onSubmit={submitSearch}>
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company or symbol" />
            <kbd>⌘ K</kbd>
          </form>
          <div className="top-actions">
            <button className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Toggle theme">
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="icon-button" onClick={() => navigate("/data-sources")} aria-label="Data source status"><Database size={18} /></button>
            <button className="profile" onClick={() => navigate("/login")}><span>RN</span><ChevronDown size={14} /></button>
          </div>
        </header>
        <div className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/discover" element={<Screeners />} />
            <Route path="/screener" element={<Screener />} />
            <Route path="/research/:symbol" element={<Research />} />
            <Route path="/valuation" element={<Valuation />} />
            <Route path="/copilot" element={<Copilot />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/watchlist" element={<Watchlist />} />
            <Route path="/theses" element={<InvestmentTheses />} />
            <Route path="/data-sources" element={<DataSources />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<EmptyPage />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

function NavItem({ to, icon, label, collapsed }: { to: string; icon: React.ReactNode; label: string; collapsed: boolean }) {
  return <NavLink to={to} className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} title={collapsed ? label : undefined}>
    {icon}<span>{label}</span>
  </NavLink>;
}

function PageHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1></div>{action}</div>;
}

function Dashboard() {
  const { companies, loading, error } = useCompanies();
  return <>
    <PageHeader eyebrow={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long" })} title="Research Attention" action={<span className="data-status"><span /> Demo data</span>} />
    <div className="market-strip">
      <Metric label="NIFTY 50" value="Unavailable" change="Live feed not configured" />
      <Metric label="SENSEX" value="Unavailable" change="Live feed not configured" />
      <Metric label="NIFTY MIDCAP 100" value="Unavailable" change="Live feed not configured" />
      <Metric label="INDIA VIX" value="Unavailable" change="Live feed not configured" />
    </div>
    <div className="section-heading"><div><h2>What deserves your research?</h2><p>Highest-conviction opportunities from the demo dataset</p></div><NavLink to="/screener">Open screener <span>→</span></NavLink></div>
    <div className="company-grid">
      {loading && <div className="empty-state">Loading companies…</div>}
      {error && <div className="empty-state" role="alert">Could not load companies: {error}</div>}
      {!loading && !error && companies.slice(0, 3).map((company) => <CompanyCard key={company.symbol} company={company} />)}
      {!loading && !error && companies.length === 0 && <div className="empty-state">No companies are available.</div>}
    </div>
    <div className="dashboard-grid">
      <section className="panel">
        <div className="panel-title"><div><h3>Market breadth</h3><p>Demo NIFTY 500 snapshot</p></div><span className="tag">Illustrative</span></div>
        <BreadthChart />
      </section>
      <section className="panel alerts">
        <div className="panel-title"><div><h3>Governance alerts</h3><p>Evidence-led risk monitoring</p></div><ShieldCheck size={18} /></div>
        <AlertItem title="Live governance monitoring unavailable" detail="No filing provider is configured. No current risk conclusion is available." level="neutral" />
      </section>
    </div>
  </>;
}

function Metric({ label, value, change }: { label: string; value: string; change: string }) {
  return <div className="market-metric"><span>{label}</span><strong>{value}</strong><em className="metric-unavailable">{change}</em></div>;
}

function CompanyCard({ company }: { company: Company }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const addCompany = async () => {
    setAdding(true);
    setNotice("");
    setError("");
    try {
      const listName = await addToFirstWatchlist(company.symbol);
      setNotice(`Added to ${listName}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add company to watchlist.");
    } finally {
      setAdding(false);
    }
  };
  return <article className="company-card">
    <div className="company-card-head">
      <div className="company-avatar">{company.symbol.slice(0, 2)}</div>
      <div><h3>{company.name}</h3><span>{company.symbol} · {company.sector}</span></div>
      <button aria-label={`Add ${company.symbol} to watchlist`} onClick={() => void addCompany()} disabled={adding}><Star size={16} /></button>
    </div>
    <div className="opportunity">
      <div><span>RN Opportunity</span><strong>{company.score}</strong></div>
      <div className="score-ring" style={{ "--score": `${company.score * 3.6}deg` } as React.CSSProperties}><span>{company.score >= 90 ? "Exceptional" : "Strong"}</span></div>
    </div>
    <div className="company-facts">
      <div><span>Market cap</span><strong>{formatCr(company.marketCap)}</strong></div>
      <div><span>ROCE</span><strong>{company.roce}%</strong></div>
      <div><span>Revenue CAGR</span><strong>{company.revenueCagr}%</strong></div>
    </div>
    <div className="why"><span>{company.label}</span><p>Strong return ratios, positive growth trend and attractive demo valuation context.</p></div>
    <div className="company-card-actions">
      <button className="row-action" onClick={() => navigate(`/research/${company.symbol}`)}>Open research</button>
      {notice && <span className="inline-success" role="status">{notice}</span>}
      {error && <span className="inline-error" role="alert">{error}{error.includes("(401)") ? <> · <NavLink to="/login">Log in</NavLink></> : null}</span>}
    </div>
  </article>;
}

function BreadthChart() {
  const data = [
    { name: "Mon", advances: 62, declines: 38 },
    { name: "Tue", advances: 68, declines: 32 },
    { name: "Wed", advances: 57, declines: 43 },
    { name: "Thu", advances: 73, declines: 27 },
  ];
  return <div className="chart"><ResponsiveContainer width="100%" height="100%">
    <AreaChart data={data}>
      <defs><linearGradient id="green" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#16C784" stopOpacity={0.28}/><stop offset="95%" stopColor="#16C784" stopOpacity={0}/></linearGradient></defs>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
      <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} axisLine={false} />
      <YAxis stroke="var(--muted)" tickLine={false} axisLine={false} />
      <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8 }} />
      <Area type="monotone" dataKey="advances" stroke="#16C784" fill="url(#green)" strokeWidth={2} />
    </AreaChart>
  </ResponsiveContainer></div>;
}

function AlertItem({ title, detail, level }: { title: string; detail: string; level: string }) {
  return <div className="alert-item"><span className={`alert-dot ${level}`} /><div><strong>{title}</strong><p>{detail}</p></div></div>;
}

function Screeners() {
  const [results, setResults] = useState<Array<{ company: Company; eligible: boolean; reasons: string[]; missingData: string[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.hiddenGems().then((response) => {
      if (active) setResults(response.data);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Unable to load hidden-gem assessment");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);
  const eligible = results.filter((result) => result.eligible).map((result) => result.company);
  const missing = [...new Set(results.flatMap((result) => result.missingData))];
  return <>
    <PageHeader eyebrow="Discovery" title="Hidden Gems" action={<NavLink className="primary-button" to="/screener">Create custom</NavLink>} />
    {loading && <div className="empty-state">Assessing demo companies…</div>}
    {error && <div className="empty-state" role="alert">Could not load hidden-gem assessment: {error}</div>}
    {!loading && !error && <>
      <p className="data-source-note">Illustrative demo assessment only, not verified investment research. Eligibility requires every core metric.</p>
      {eligible.length > 0 ? <CompanyTable companies={eligible} /> : <div className="empty-state">No demo companies meet all criteria with available data.</div>}
      {missing.length > 0 && <p className="data-source-note">Unavailable inputs: {missing.join(", ")}.</p>}
      {results.length > 0 && <section><div className="section-heading"><div><h2>Demo company universe</h2><p>These are not established hidden-gem candidates.</p></div></div><CompanyTable companies={results.map((result) => result.company)} /></section>}
    </>}
  </>;
}

function Screener() {
  const [minRoce, setMinRoce] = useState(20);
  const [maxDebt, setMaxDebt] = useState(0.5);
  const [rows, setRows] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasRun, setHasRun] = useState(false);
  const requestSequence = useRef(0);
  useEffect(() => () => { requestSequence.current += 1; }, []);
  const run = async (event: FormEvent) => {
    event.preventDefault();
    const requestId = ++requestSequence.current;
    setLoading(true);
    setHasRun(true);
    setError("");
    setRows([]);
    try {
      const response = await api.screenCompanies({ minRoce, maxDebtEquity: maxDebt });
      if (requestId !== requestSequence.current) return;
      setRows(response.data);
    } catch (caught) {
      if (requestId !== requestSequence.current) return;
      setError(caught instanceof Error ? caught.message : "Unable to run screener");
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  };
  const reset = () => {
    requestSequence.current += 1;
    setMinRoce(20);
    setMaxDebt(0.5);
    setRows([]);
    setHasRun(false);
    setLoading(false);
    setError("");
  };
  return <>
    <PageHeader eyebrow="Custom Screener" title="Screen the Indian market" action={<button className="secondary-button" onClick={reset}>Reset</button>} />
    <div className="screener-layout">
      <form className="filter-panel" onSubmit={run}>
        <h3>Filters</h3>
        <label>Minimum ROCE <strong>{minRoce}%</strong><input type="range" min="0" max="50" value={minRoce} onChange={(event) => setMinRoce(Number(event.target.value))} /></label>
        <label>Maximum Debt / Equity <strong>{maxDebt}</strong><input type="range" min="0" max="2" step="0.1" value={maxDebt} onChange={(event) => setMaxDebt(Number(event.target.value))} /></label>
        <button className="primary-button" type="submit" disabled={loading}>{loading ? "Running…" : "Run screen"}</button>
      </form>
      <div className="table-panel">
        <div className="table-toolbar"><strong>{loading ? "Running screen…" : error ? "Screen unavailable" : hasRun ? `${rows.length} matches` : "Run screen to see matches"}</strong><span>Demo data · results reflect last run</span></div>
        {error && <div className="empty-state" role="alert">Could not load results: {error}</div>}
        {!loading && !error && hasRun && <CompanyTable companies={rows} />}
      </div>
    </div>
  </>;
}

function CompanyTable({ companies }: { companies: Company[] }) {
  const navigate = useNavigate();
  return <div className="table-wrap"><table><thead><tr><th>Company</th><th>Market Cap</th><th>ROCE</th><th>ROE</th><th>Rev CAGR</th><th>D/E</th><th>P/E</th><th>Score</th><th>Upside</th></tr></thead><tbody>
    {companies.map((company) => <tr key={company.symbol} onClick={() => navigate(`/research/${company.symbol}`)}>
      <td><div className="table-company"><span>{company.symbol.slice(0, 2)}</span><div><strong>{company.name}</strong><small>{company.symbol}</small></div></div></td>
      <td>{formatCr(company.marketCap)}</td><td>{company.roce}%</td><td>{company.roe}%</td><td>{company.revenueCagr}%</td><td>{company.debtEquity}</td><td>{company.pe}</td><td><span className="score-pill">{company.score}</span></td><td className={company.fairValue > company.price ? "positive" : "negative"}>{formatChange((company.fairValue / company.price - 1) * 100)}</td>
    </tr>)}
  </tbody></table>{companies.length === 0 && <div className="empty-state">No companies match these filters.</div>}</div>;
}

function DataSources() {
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.dataStatus().then((response) => {
      if (active) setStatus(response.data);
    }).catch((caught: unknown) => {
      if (active) {
        setStatus(null);
        setError(caught instanceof Error ? caught.message : "Could not load data-source status.");
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  return <>
    <PageHeader eyebrow="System" title="Data Sources" />
    {loading && <div className="empty-state" role="status">Loading provider status…</div>}
    {error && <div className="auth-error data-status-error" role="alert">{error} <button className="row-action" onClick={() => setAttempt((current) => current + 1)}>Retry</button></div>}
    {status && <>
      <section className="panel data-source-summary">
        <div className="panel-title"><div><h3>Connection overview</h3><p>Provider connectivity, not a guarantee of data completeness or licensing.</p></div><span className={`tag ${status.liveProvidersConfigured ? "" : "risk-moderate"}`}>{status.liveProvidersConfigured ? "Live provider configured" : "Demo data only"}</span></div>
        <div className="data-source-note" role="status">{status.demoDatasetActive ? "Demo fixtures are active. They are illustrative only and must not be used as live market or investment data." : "Demo fixture mode is inactive."}</div>
        {!status.liveProvidersConfigured && <p className="data-source-note">No live provider is configured. Data refresh is unavailable until a licensed provider and credentials are configured on the API server.</p>}
      </section>
      <section className="panel data-source-list">
        <div className="panel-title"><div><h3>Configured sources</h3><p>Last successful update is reported only when supplied by the backend.</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>Provider</th><th>Status</th><th>Last successful update</th></tr></thead><tbody>{status.sources.map((source) => <tr key={source.name}><td>{source.name}</td><td>{source.status}</td><td>{source.lastSuccessfulUpdate ? new Date(source.lastSuccessfulUpdate).toLocaleString() : "Unavailable"}</td></tr>)}</tbody></table></div>
      </section>
    </>}
  </>;
}

function Research() {
  const { symbol = "TATAELXSI" } = useParams();
  const [tab, setTab] = useState("Overview");
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [addingToWatchlist, setAddingToWatchlist] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    setCompany(null);
    setLoading(true);
    setError("");
    api.company(symbol).then((response) => {
      if (active) setCompany(response.data);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Unable to load company");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [symbol]);
  if (loading) return <div className="empty-state">Loading {symbol.toUpperCase()}…</div>;
  if (error || !company) return <div className="empty-state" role="alert">Could not load {symbol.toUpperCase()}: {error || "Company not found"}</div>;
  const addCompanyToWatchlist = async () => {
    setAddingToWatchlist(true);
    setActionNotice("");
    setActionError("");
    try {
      const listName = await addToFirstWatchlist(company.symbol);
      setActionNotice(`${company.symbol} added to ${listName}.`);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Could not add company to watchlist.");
    } finally {
      setAddingToWatchlist(false);
    }
  };
  const tabs = ["Overview", "Financials", "Quarterly", "Cash Flow", "Shareholding", "Governance", "Valuation", "AI Research"];
  return <>
    <div className="research-header">
      <div className="research-name"><div className="company-avatar large">{company.symbol.slice(0, 2)}</div><div><div className="eyebrow">NSE · {company.sector}</div><h1>{company.name}</h1><p>{company.symbol} · ₹{company.price.toLocaleString("en-IN")} <span className={company.change >= 0 ? "positive" : "negative"}>{formatChange(company.change)}</span> · <span className="tag">{company.dataFreshness}</span></p></div></div>
      <div className="research-actions"><button className="secondary-button" onClick={() => void addCompanyToWatchlist()} disabled={addingToWatchlist}><Star size={16} /> {addingToWatchlist ? "Adding…" : "Watchlist"}</button><button className="secondary-button" onClick={() => navigate(`/theses?symbol=${encodeURIComponent(company.symbol)}`)}>Investment thesis</button><button className="primary-button" onClick={() => navigate(`/portfolio?symbol=${encodeURIComponent(company.symbol)}`)}><BriefcaseBusiness size={16} /> Add holding</button></div>
    </div>
    {actionNotice && <div className="auth-success research-action-message" role="status">{actionNotice}</div>}
    {actionError && <div className="auth-error research-action-message" role="alert">{actionError} · <NavLink to="/login">Log in</NavLink></div>}
    <div className="tabs">{tabs.map((item) => <button className={tab === item ? "active" : ""} onClick={() => setTab(item)} key={item}>{item}</button>)}</div>
    {tab === "Valuation" ? <Valuation company={company} />
      : tab === "AI Research" ? <Copilot company={company} />
        : tab === "Overview" || tab === "Financials" ? <ResearchOverview company={company} tab={tab} />
          : tab === "Governance" ? <GovernanceReview symbol={company.symbol} />
            : <ResearchDataUnavailable tab={tab} />}
  </>;
}

function GovernanceReview({ symbol }: { symbol: string }) {
  const [evidence, setEvidence] = useState<GovernanceEvidenceInput[]>([]);
  const [assessment, setAssessment] = useState<GovernanceAssessment | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    metric: governanceMetrics[0].value,
    value: "",
    source: "",
    date: new Date().toISOString().slice(0, 10),
    reportingPeriod: "",
    sourceUrl: "",
    evidenceDescription: "",
  });

  const addEvidence = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(form.value);
    if (!Number.isFinite(value)) {
      setError("Enter a finite numeric value for the selected metric.");
      return;
    }
    const item: GovernanceEvidenceInput = {
      metric: form.metric,
      value,
      source: form.source.trim(),
      date: form.date,
      reportingPeriod: form.reportingPeriod.trim(),
      ...(form.sourceUrl.trim() ? { sourceUrl: form.sourceUrl.trim() } : {}),
      ...(form.evidenceDescription.trim() ? { evidenceDescription: form.evidenceDescription.trim() } : {}),
    };
    setEvidence((current) => [...current, item]);
    setAssessment(null);
    setError("");
    setForm((current) => ({ ...current, value: "", source: "", sourceUrl: "", evidenceDescription: "" }));
  };

  const removeEvidence = (index: number) => {
    setEvidence((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setAssessment(null);
  };

  const assessEvidence = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.assessGovernance(evidence);
      setAssessment(response.data);
    } catch (caught) {
      setAssessment(null);
      setError(caught instanceof Error ? caught.message : "Could not assess governance evidence.");
    } finally {
      setLoading(false);
    }
  };

  const metricLabel = (metric: GovernanceEvidenceInput["metric"]) =>
    governanceMetrics.find((item) => item.value === metric)?.label ?? metric;

  return <div className="governance-review">
    <section className="panel">
      <div className="panel-title"><div><h3>Source-linked governance evidence · {symbol}</h3><p>Enter values from a filing or other primary document. Nothing is prefilled from demo fixtures.</p></div></div>
      <p className="governance-disclaimer">Sources and values are user-submitted and are not independently verified. This screening tool is not an audit or investment recommendation.</p>
      <form className="governance-form" onSubmit={addEvidence}>
          <label className="number-field"><span>Metric</span><select aria-label="Governance metric" value={form.metric} onChange={(event) => {
            const metric = governanceMetrics.find((item) => item.value === event.target.value)?.value;
            if (metric) setForm((current) => ({ ...current, metric }));
          }}>{governanceMetrics.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
          <label className="number-field"><span>Value</span><input aria-label="Evidence value" type="number" step="any" value={form.value} onChange={(event) => setForm((current) => ({ ...current, value: event.target.value }))} required /></label>
          <label className="number-field"><span>Source / filing</span><input aria-label="Evidence source" value={form.source} onChange={(event) => setForm((current) => ({ ...current, source: event.target.value }))} required maxLength={200} /></label>
          <label className="number-field"><span>Filing date</span><input aria-label="Evidence date" type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} required /></label>
          <label className="number-field"><span>Reporting period</span><input aria-label="Reporting period" value={form.reportingPeriod} onChange={(event) => setForm((current) => ({ ...current, reportingPeriod: event.target.value }))} required maxLength={100} placeholder="e.g. FY2026" /></label>
          <label className="number-field"><span>Source URL (optional)</span><input aria-label="Evidence source URL" type="url" value={form.sourceUrl} onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))} maxLength={2000} placeholder="https://" /></label>
          <label className="number-field governance-description"><span>Evidence note (optional)</span><input aria-label="Evidence note" value={form.evidenceDescription} onChange={(event) => setForm((current) => ({ ...current, evidenceDescription: event.target.value }))} maxLength={1000} /></label>
          <button className="secondary-button" type="submit">Add evidence</button>
      </form>
      {error && <div className="auth-error governance-message" role="alert">{error}</div>}
      {evidence.length > 0 ? <div className="table-wrap governance-evidence"><table><thead><tr><th>Metric</th><th>Value</th><th>Period</th><th>Source</th><th></th></tr></thead><tbody>{evidence.map((item, index) => <tr key={`${item.metric}-${item.date}-${index}`}><td>{metricLabel(item.metric)}</td><td>{item.value}</td><td>{item.reportingPeriod}</td><td>{item.source}{item.sourceUrl && <> · <a href={item.sourceUrl} target="_blank" rel="noreferrer">Open source</a></>}</td><td><button className="row-action" type="button" aria-label={`Remove ${metricLabel(item.metric)}`} onClick={() => removeEvidence(index)}>Remove</button></td></tr>)}</tbody></table></div> : <p className="empty-state">No evidence entered. Add a source-linked metric to assess it.</p>}
      <div className="governance-actions"><button className="primary-button" type="button" onClick={() => void assessEvidence()} disabled={loading || evidence.length === 0}>{loading ? "Assessing…" : "Assess evidence"}</button></div>
    </section>
    {assessment && <section className="panel governance-results" aria-live="polite">
      <div className="panel-title"><div><h3>Rule-based screening</h3><p>Heuristic risk points; not a probability or a substitute for reading the cited filings.</p></div></div>
      <div className="governance-summary"><div><span>Screening risk points</span><strong>{assessment.riskScore}/100</strong></div><div><span>Evidence coverage</span><strong>{assessment.confidencePercent}%</strong></div><div><span>Metrics covered</span><strong>{assessment.coveredMetrics.length}/11</strong></div></div>
      <p className="governance-missing"><strong>Not covered:</strong> {assessment.missingMetrics.map(metricLabel).join(", ") || "None of the tracked metrics are missing."}</p>
      {assessment.flags.length ? assessment.flags.map((flag, index) => <article className="governance-flag" key={`${flag.metric}-${flag.evidence.date}-${index}`}>
          <div className="governance-flag-heading"><h4>{metricLabel(flag.metric)}</h4><span className={`tag risk-${flag.severity.toLowerCase()}`}>{flag.severity}</span></div>
          <p><strong>Reported evidence (user-submitted; unverified):</strong> {flag.description} Value: {flag.evidence.value}; {flag.evidence.reportingPeriod}; {flag.evidence.source}{flag.evidence.sourceUrl && <> · <a href={flag.evidence.sourceUrl} target="_blank" rel="noreferrer">Open source</a></>}</p>
          <p><strong>Forward-looking judgment:</strong> {flag.potentialImpact}</p>
          <p><strong>Monitor:</strong> {flag.monitoringRequirement}</p>
          <p><strong>Thesis invalidation condition:</strong> {flag.thesisInvalidationCondition}</p>
      </article>) : <p className="empty-state">No rule thresholds were breached by the submitted evidence. Missing or unverified inputs are not evidence of low risk.</p>}
    </section>}
  </div>;
}

function ResearchDataUnavailable({ tab }: { tab: string }) {
  const dataType = {
    Quarterly: "quarterly financial statements",
    "Cash Flow": "verified cash-flow statements",
    Shareholding: "shareholding disclosures",
    Governance: "source-linked governance evidence",
  }[tab] ?? "verified company data";
  return <section className="panel empty-state" role="status">
    <h2>{tab} data is not connected</h2>
    <p>No {dataType} is available from a configured provider yet.</p>
    <p>Demo fixtures are not shown as verified research data.</p>
  </section>;
}

function ResearchOverview({ company, tab }: { company: Company; tab: string }) {
  const chartData = company.financialHistory ?? [];
  return <div className="research-layout">
    <div className="research-main">
      <section className="panel">
        <div className="panel-title"><div><h3>{tab === "Overview" ? "Financial trend" : tab}</h3><p>Indexed growth · demo fixture</p></div><span className="tag">FY23–FY25</span></div>
        <div className="chart large-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" /><XAxis dataKey="period" stroke="var(--muted)" tickLine={false} axisLine={false} /><YAxis stroke="var(--muted)" tickLine={false} axisLine={false} /><Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }} /><Area type="monotone" dataKey="revenue" stroke="#FF8A32" fill="#FF8A32" fillOpacity={0.12} strokeWidth={2} /><Area type="monotone" dataKey="pat" stroke="#16C784" fill="#16C784" fillOpacity={0.08} strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
      </section>
      <div className="metric-grid">
        <ResearchMetric label="Market Capitalization" value={formatCr(company.marketCap)} />
        <ResearchMetric label="ROCE" value={`${company.roce}%`} />
        <ResearchMetric label="ROE" value={`${company.roe}%`} />
        <ResearchMetric label="Debt / Equity" value={String(company.debtEquity)} />
        <ResearchMetric label="P/E" value={String(company.pe)} />
        <ResearchMetric label="Revenue CAGR" value={`${company.revenueCagr}%`} />
      </div>
      <section className="panel data-confidence">
        <div className="panel-title"><div><h3>Financial data confidence</h3><p>Separate from the opportunity score; not a measure of investment quality.</p></div><span className="tag">{company.dataConfidence ? "Low confidence" : "Unavailable"}</span></div>
        {company.dataConfidence ? <>
          <p className="data-source-note">{company.dataConfidence.reason}</p>
          <div className="table-wrap"><table><thead><tr><th>Metric</th><th>Value</th><th>Confidence</th><th>Why</th></tr></thead><tbody>{company.dataConfidence.metrics.map((metric) => <tr key={metric.metric}><td>{metric.metric}</td><td>{metric.value === null ? "Unavailable" : `${metric.value}${metric.unit}`}</td><td>Low</td><td>{metric.reason}</td></tr>)}</tbody></table></div>
        </> : <p className="data-source-note">Confidence metadata was not supplied. Do not treat the displayed values as verified.</p>}
      </section>
    </div>
    <aside className="research-aside">
      <section className="panel conclusion">
        <div className="panel-title"><div><h3>RN conclusion</h3><p>Demo quantitative view</p></div></div>
        <div className="conclusion-score"><strong>{company.score}</strong><span>{company.score >= 90 ? "Exceptional" : "Strong"}</span></div>
        <dl><div><dt>Business Quality</dt><dd>Strong</dd></div><div><dt>Financial Strength</dt><dd>{company.debtEquity < 0.2 ? "Strong" : "Moderate"}</dd></div><div><dt>Growth Quality</dt><dd>Strong</dd></div><div><dt>Valuation</dt><dd>{company.fairValue > company.price ? "Attractive" : "Watch"}</dd></div></dl>
      </section>
    </aside>
  </div>;
}

function ResearchMetric({ label, value }: { label: string; value: string }) {
  return <div className="research-metric"><span>{label}</span><strong>{value}</strong></div>;
}

function Valuation({ company }: { company?: Company }) {
  const [revenue, setRevenue] = useState(1000);
  const [growth, setGrowth] = useState(12);
  const [margin, setMargin] = useState(20);
  const [taxRate, setTaxRate] = useState(25);
  const [depreciation, setDepreciation] = useState(40);
  const [capex, setCapex] = useState(60);
  const [workingCapitalChange, setWorkingCapitalChange] = useState(30);
  const [wacc, setWacc] = useState(11);
  const [terminal, setTerminal] = useState(4);
  const [netDebt, setNetDebt] = useState(100);
  const [sharesOutstanding, setSharesOutstanding] = useState(10);
  const [result, setResult] = useState<{ enterpriseValue: number; intrinsicValuePerShare: number } | null>(null);
  const [scenarios, setScenarios] = useState<Array<{ name: string; valuation: { intrinsicValuePerShare: number } | null }>>([]);
  const [sensitivity, setSensitivity] = useState<Array<{ wacc: number; values: Array<{ terminalGrowth: number; intrinsicValuePerShare: number | null }> }>>([]);
  const [valuationError, setValuationError] = useState("");
  const [valuationLoading, setValuationLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setValuationLoading(true);
      setValuationError("");
      const input = {
        currentRevenue: revenue,
        revenueGrowth: growth / 100,
        ebitMargin: margin / 100,
        taxRate: taxRate / 100,
        depreciation,
        capex,
        changeInWorkingCapital: workingCapitalChange,
        wacc: wacc / 100,
        terminalGrowth: terminal / 100,
        netDebt,
        sharesOutstanding,
      };
      const waccValues = [-2, -1, 0, 1, 2].map((delta) => Math.min(1, Math.max(0.0001, (wacc + delta) / 100)));
      const terminalValues = [-2, -1, 0, 1, 2].map((delta) => Math.min(0.2, Math.max(-0.99, (terminal + delta) / 100)));
      try {
        const [dcf, scenarioResult, sensitivityResult] = await Promise.all([
          api.dcf(input),
          api.dcfScenarios(input),
          api.dcfSensitivity(input, waccValues, terminalValues),
        ]);
        if (!active) return;
        setResult(dcf.data);
        setScenarios(scenarioResult.data);
        setSensitivity(sensitivityResult.data);
      } catch (caught) {
        if (!active) return;
        setResult(null);
        setScenarios([]);
        setSensitivity([]);
        setValuationError(caught instanceof Error ? caught.message : "Could not calculate valuation");
      } finally {
        if (active) setValuationLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [revenue, growth, margin, taxRate, depreciation, capex, workingCapitalChange, wacc, terminal, netDebt, sharesOutstanding]);

  return <>
    {company ? null : <PageHeader eyebrow="Valuation" title="DCF Valuation Workbench" />}
    <div className="valuation-layout">
      <section className="panel">
        <div className="panel-title"><div><h3>Assumptions</h3><p>Five-year FCFF model · illustrative defaults; replace with verified company figures</p></div></div>
        <div className="form-grid">
          <NumberField label="Current revenue (₹ Cr)" value={revenue} onChange={setRevenue} />
          <NumberField label="Revenue growth (%)" value={growth} onChange={setGrowth} />
          <NumberField label="EBIT margin (%)" value={margin} onChange={setMargin} />
          <NumberField label="Tax rate (%)" value={taxRate} onChange={setTaxRate} />
          <NumberField label="Depreciation (₹ Cr)" value={depreciation} onChange={setDepreciation} />
          <NumberField label="Capital expenditure (₹ Cr)" value={capex} onChange={setCapex} />
          <NumberField label="Change in working capital (₹ Cr)" value={workingCapitalChange} onChange={setWorkingCapitalChange} />
          <NumberField label="WACC (%)" value={wacc} onChange={setWacc} />
          <NumberField label="Terminal growth (%)" value={terminal} onChange={setTerminal} />
          <NumberField label="Net debt (₹ Cr)" value={netDebt} onChange={setNetDebt} />
          <NumberField label="Shares outstanding (Cr)" value={sharesOutstanding} onChange={setSharesOutstanding} />
        </div>
      </section>
      <section className="panel valuation-output">
        <div className="panel-title"><div><h3>Intrinsic value</h3><p>Model output, not investment advice</p></div></div>
        {valuationError ? <div className="empty-state">{valuationError}</div> : valuationLoading ? <div className="empty-state">Calculating valuation…</div> : result ? <><strong>₹{result.intrinsicValuePerShare.toFixed(0)}</strong><span>per share</span><dl><div><dt>Enterprise value</dt><dd>₹{result.enterpriseValue.toFixed(0)} Cr</dd></div>{scenarios.map((scenario) => <div key={scenario.name}><dt>{scenario.name} case</dt><dd>{scenario.valuation ? `₹${scenario.valuation.intrinsicValuePerShare.toFixed(0)}` : "Invalid assumptions"}</dd></div>)}</dl></> : <div className="empty-state">Could not calculate with these assumptions.</div>}
      </section>
    </div>
    <section className="panel sensitivity-panel">
      <div className="panel-title"><div><h3>DCF sensitivity (₹/share)</h3><p>Rows: WACC · columns: terminal growth · unavailable combinations are blank</p></div></div>
      {sensitivity.length ? <div className="table-wrap"><table><thead><tr><th>WACC \ terminal growth</th>{sensitivity[0].values.map((cell) => <th key={cell.terminalGrowth}>{(cell.terminalGrowth * 100).toFixed(1)}%</th>)}</tr></thead><tbody>{sensitivity.map((row) => <tr key={row.wacc}><td>{(row.wacc * 100).toFixed(1)}%</td>{row.values.map((cell) => <td key={cell.terminalGrowth}>{cell.intrinsicValuePerShare === null ? "—" : cell.intrinsicValuePerShare.toFixed(0)}</td>)}</tr>)}</tbody></table></div> : <div className="empty-state">{valuationLoading ? "Building sensitivity table…" : "Sensitivity unavailable for these assumptions."}</div>}
    </section>
  </>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label className="number-field"><span>{label}</span><input type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function Copilot({ company }: { company?: Company }) {
  const [messages, setMessages] = useState([{ role: "assistant", text: company ? `I can research ${company.name} using verified sources when connected. This demo includes only labelled fixture data.` : "Ask for a company analysis, custom screen, valuation, or governance risk review." }]);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    const submittedPrompt = prompt;
    setError("");
    setPrompt("");
    setMessages((current) => [...current, { role: "user", text: submittedPrompt }]);
    setLoading(true);
    try {
      const response = await api.aiResearch(submittedPrompt, company?.symbol);
      setMessages((current) => [...current, { role: "assistant", text: response.data.answer }]);
    } catch (caught) {
      setPrompt(submittedPrompt);
      setError(caught instanceof Error ? caught.message : "The research provider is unavailable.");
    } finally {
      setLoading(false);
    }
  };
  return <>
    {company ? null : <PageHeader eyebrow="RN Research Copilot" title="AI financial research assistant" />}
    <div className="copilot-layout"><aside className="conversation-list"><strong>Conversations</strong><div className="conversation active"><Sparkles size={15} /> New research</div><small>Conversation history is not persisted yet.</small></aside><section className="chat"><div className="chat-messages">{messages.map((message, index) => <div className={`message ${message.role}`} key={index}><span>{message.role === "assistant" ? "RN" : "You"}</span><p>{message.text}</p></div>)}{error && <div className="auth-error" role="alert">{error}</div>}</div><form onSubmit={submit} className="chat-input"><input value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask about fundamentals, valuation or governance..." disabled={loading} /><button type="submit" disabled={loading} aria-label="Send message"><Sparkles size={17} /></button></form></section></div>
  </>;
}

function Portfolio() {
  type Holding = { id: string; symbol: string; quantity: number; averageCost: number; currentPrice: number | null; priceSource: "demo" | "unavailable" };
  const [searchParams] = useSearchParams();
  const requestedSymbol = searchParams.get("symbol")?.toUpperCase() ?? "";
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [invested, setInvested] = useState<number | null>(null);
  const [marketValue, setMarketValue] = useState<number | null>(null);
  const [unrealizedPnL, setUnrealizedPnL] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [showAdd, setShowAdd] = useState(Boolean(requestedSymbol));
  const [symbol, setSymbol] = useState(requestedSymbol);
  const [quantity, setQuantity] = useState("");
  const [averageCost, setAverageCost] = useState("");
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();
  const loadSequence = useRef(0);

  const loadPortfolio = async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");
    setLoadFailed(false);
    try {
      const response = await api.portfolio();
      if (requestId !== loadSequence.current) return;
      setHoldings(response.data.holdings);
      setInvested(response.data.invested);
      setMarketValue(response.data.marketValue);
      setUnrealizedPnL(response.data.unrealizedPnL);
    } catch (caught) {
      if (requestId !== loadSequence.current) return;
      setHoldings([]);
      setInvested(null);
      setMarketValue(null);
      setUnrealizedPnL(null);
      setError(caught instanceof Error ? caught.message : "Could not load portfolio");
      setLoadFailed(true);
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadPortfolio();
    return () => { loadSequence.current += 1; };
  }, []);

  useEffect(() => {
    if (!requestedSymbol) return;
    setSymbol(requestedSymbol);
    setShowAdd(true);
  }, [requestedSymbol]);

  const submitHolding = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoadFailed(false);
    setNotice("");
    try {
      await api.addHolding(symbol, Number(quantity), Number(averageCost));
      setNotice("Holding saved.");
      setSymbol("");
      setQuantity("");
      setAverageCost("");
      setShowAdd(false);
      await loadPortfolio();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save holding");
    }
  };

  const importCsv = async (file?: File) => {
    if (!file) return;
    setError("");
    setLoadFailed(false);
    setNotice("");
    try {
      const result = await api.importHoldingsCsv(file);
      setNotice(`${result.data.importedRows} holdings imported${result.data.persisted ? "" : " to this demo session"}.`);
      await loadPortfolio();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not import CSV");
    }
  };

  const removeHolding = async (id: string) => {
    setError("");
    setLoadFailed(false);
    try {
      await api.deleteHolding(id);
      await loadPortfolio();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove holding");
    }
  };

  return <>
    <PageHeader eyebrow="Portfolio" title="My Portfolio" action={<div className="portfolio-actions"><label className="secondary-button upload-button">Import CSV<input type="file" accept=".csv,text/csv" onChange={(event) => void importCsv(event.target.files?.[0])} /></label><button className="primary-button" onClick={() => setShowAdd(!showAdd)}>Add holding</button></div>} />
    <div className="portfolio-summary">
      <Metric label="Invested" value={invested === null ? "Unavailable" : `₹${invested.toLocaleString("en-IN")}`} change="" />
      <Metric label="Current value" value={marketValue === null ? "Unavailable" : `₹${marketValue.toLocaleString("en-IN")}`} change="" />
      <Metric label="Unrealized P&L" value={unrealizedPnL === null ? "Unavailable" : `${unrealizedPnL >= 0 ? "+" : ""}₹${unrealizedPnL.toLocaleString("en-IN")}`} change={unrealizedPnL !== null && invested ? `${(unrealizedPnL / invested * 100).toFixed(2)}%` : ""} />
    </div>
    {showAdd && <form className="panel add-holding-form" onSubmit={submitHolding}>
      <label className="number-field"><span>Symbol</span><input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase())} maxLength={20} required /></label>
      <NumberField label="Quantity" value={Number(quantity)} onChange={(value) => setQuantity(String(value))} />
      <NumberField label="Average cost (₹)" value={Number(averageCost)} onChange={(value) => setAverageCost(String(value))} />
      <button className="primary-button" type="submit">Save holding</button>
    </form>}
    {error && <div className="auth-error portfolio-message" role="alert">{error}{error.includes("token") || error.includes("Bearer") ? <> · <button onClick={() => navigate("/login")}>Log in</button></> : null}{loadFailed && <> · <button onClick={() => void loadPortfolio()}>Retry loading portfolio</button></>}</div>}
    {notice && <div className="auth-success portfolio-message">{notice}</div>}
    <section className="panel"><div className="panel-title"><div><h3>Holdings</h3><p>Quotes are demo fixtures, not live prices. Total value and P&amp;L are unavailable if any quote is missing; P&amp;L excludes costs and corporate actions.</p></div></div><div className="table-wrap"><table><thead><tr><th>Stock</th><th>Quantity</th><th>Avg. cost</th><th>Current</th><th>Invested</th><th>P&amp;L</th><th></th></tr></thead><tbody>{holdings.map((holding) => { const holdingInvested = holding.quantity * holding.averageCost; const pnl = holding.currentPrice === null ? null : holding.quantity * (holding.currentPrice - holding.averageCost); return <tr key={holding.id}><td><strong>{holding.symbol}</strong></td><td>{holding.quantity}</td><td>₹{holding.averageCost.toLocaleString("en-IN")}</td><td>{holding.currentPrice === null ? "Unavailable" : `₹${holding.currentPrice.toLocaleString("en-IN")} (demo)`}</td><td>₹{holdingInvested.toLocaleString("en-IN")}</td><td className={pnl === null ? undefined : pnl >= 0 ? "positive" : "negative"}>{pnl === null ? "Unavailable" : `${pnl >= 0 ? "+" : ""}₹${pnl.toLocaleString("en-IN")}`}</td><td><button className="row-action" aria-label={`Remove ${holding.symbol}`} onClick={() => void removeHolding(holding.id)}>Remove</button></td></tr>; })}</tbody></table>{loading && <div className="empty-state">Loading portfolio…</div>}{!loading && !error && holdings.length === 0 && <div className="empty-state">No holdings yet. Add one or import a CSV.</div>}</div></section>
  </>;
}

const thesisFields = [
  { key: "thesis", label: "Why the business is attractive" },
  { key: "undervalued", label: "Why it may be undervalued" },
  { key: "growthDrivers", label: "Expected growth drivers" },
  { key: "competitiveAdvantages", label: "Competitive advantages" },
  { key: "holdingPeriod", label: "Expected holding period" },
  { key: "valuationAssumptions", label: "Valuation assumptions" },
  { key: "majorRisks", label: "Major risks" },
  { key: "invalidationConditions", label: "Thesis invalidation conditions" },
] as const;

const blankThesis = (symbol = ""): ThesisInput => ({
  symbol, thesis: "", undervalued: "", growthDrivers: "", competitiveAdvantages: "",
  holdingPeriod: "", valuationAssumptions: "", majorRisks: "", invalidationConditions: "",
});

function InvestmentTheses() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState<ThesisInput>(() => blankThesis(searchParams.get("symbol")?.toUpperCase() ?? ""));
  const [items, setItems] = useState<Thesis[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [demo, setDemo] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);

  const load = async () => {
    const requestId = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const response = await api.theses();
      if (requestId !== sequence.current) return;
      setItems(response.data);
      setDemo(response.meta.demo);
    } catch (caught) {
      if (requestId === sequence.current) setError(caught instanceof Error ? caught.message : "Could not load investment theses.");
    } finally {
      if (requestId === sequence.current) setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    return () => { sequence.current += 1; };
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = editing ? await api.updateThesis(editing, form) : await api.createThesis(form);
      setItems((current) => editing ? current.map((item) => item.id === editing ? response.data : item) : [...current, response.data]);
      setDemo(response.meta.demo);
      setForm(blankThesis());
      setEditing(null);
      setNotice(response.meta.demo ? "Saved for this demo session only." : "Thesis saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save thesis.");
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id: string) => {
    if (!window.confirm("Delete this investment thesis?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.deleteThesis(id);
      setItems((current) => current.filter((item) => item.id !== id));
      if (editing === id) { setEditing(null); setForm(blankThesis()); }
      setNotice("Thesis deleted.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete thesis.");
    } finally {
      setSaving(false);
    }
  };
  const edit = (item: Thesis) => {
    const { symbol, thesis, undervalued, growthDrivers, competitiveAdvantages, holdingPeriod, valuationAssumptions, majorRisks, invalidationConditions } = item;
    setEditing(item.id);
    setForm({ symbol, thesis, undervalued, growthDrivers, competitiveAdvantages, holdingPeriod, valuationAssumptions, majorRisks, invalidationConditions });
    setNotice("");
  };

  return <>
    <PageHeader eyebrow="Investment journal" title="Investment Theses" />
    <p className="thesis-notice">Automatic contradiction alerts are unavailable until financial disclosures and announcements are connected. A thesis is never automatically invalidated.</p>
    {demo && <p className="thesis-notice">Demo storage: theses are lost when the API restarts.</p>}
    {error && <div className="auth-error portfolio-message" role="alert">{error} · <NavLink to="/login">Log in</NavLink> · <button type="button" onClick={() => void load()}>Retry loading</button></div>}
    {notice && <div className="auth-success portfolio-message" role="status">{notice}</div>}
    <form className="panel thesis-form" onSubmit={(event) => void save(event)}>
      <h3>{editing ? "Edit thesis" : "New thesis"}</h3>
      <label className="number-field"><span>Symbol</span><input value={form.symbol} onChange={(event) => setForm({ ...form, symbol: event.target.value.toUpperCase() })} maxLength={20} required /></label>
      <div className="form-grid">{thesisFields.map(({ key, label }) => <label className="number-field" key={key}><span>{label}</span><textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} maxLength={key === "holdingPeriod" ? 200 : 4000} required /></label>)}</div>
      <button className="primary-button" type="submit" disabled={saving || loading}>{saving ? "Saving…" : "Save thesis"}</button>
      {editing && <button className="secondary-button" type="button" disabled={saving} onClick={() => { setEditing(null); setForm(blankThesis()); }}>Cancel edit</button>}
    </form>
    <section className="thesis-list" aria-label="Saved investment theses">
      {loading && <p className="empty-state">Loading theses…</p>}
      {!loading && !error && items.length === 0 && <p className="empty-state">No investment theses saved yet.</p>}
      {items.map((item) => <article className="panel thesis-entry" key={item.id}>
        <div className="panel-title"><h3>{item.symbol}</h3><div><button className="row-action" type="button" disabled={saving} onClick={() => edit(item)}>Edit</button><button className="row-action" type="button" disabled={saving} onClick={() => void remove(item.id)}>Delete</button></div></div>
        <dl>{thesisFields.map(({ key, label }) => <div key={key}><dt>{label}</dt><dd>{item[key] || "Not recorded"}</dd></div>)}</dl>
      </article>)}
    </section>
  </>;
}

function Watchlist() {
  const { companies: companyCatalog, loading: companiesLoading, error: companiesError } = useCompanies();
  const [lists, setLists] = useState<Watchlist[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const loadLists = async () => {
    try {
      const response = await api.watchlists();
      const next = response.data;
      setLists(next);
      setSelected((current) => current || next[0]?.id || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load watchlists");
    }
  };
  useEffect(() => { void loadLists(); }, []);
  const active = lists.find((list) => list.id === selected);
  const stocks = active?.stocks ?? [];
  const createList = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const result = await api.createWatchlist(name);
      setLists((current) => [...current, result.data]);
      setSelected(result.data.id);
      setName("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create watchlist");
    }
  };
  const addStock = async (event: FormEvent) => {
    event.preventDefault();
    if (!active) return;
    try {
      await api.addWatchlistStock(active.id, symbol);
      setSymbol("");
      await loadLists();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add stock");
    }
  };
  const removeStock = async (stockId: string) => {
    if (!active) return;
    try {
      await api.removeWatchlistStock(active.id, stockId);
      await loadLists();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove stock");
    }
  };
  return <>
    <PageHeader eyebrow="Watchlist" title={active?.name ?? "My Watchlists"} />
    {(error || companiesError) && <div className="auth-error portfolio-message" role="alert">{error || companiesError}</div>}
    <div className="watchlist-tools">
      <select value={selected} onChange={(event) => setSelected(event.target.value)} aria-label="Select watchlist">
        {lists.map((list) => <option value={list.id} key={list.id}>{list.name}</option>)}
      </select>
      <form onSubmit={addStock}><input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase())} placeholder="Symbol" aria-label="Stock symbol" required /><button className="primary-button" type="submit">Add stock</button></form>
      <form onSubmit={createList}><input value={name} onChange={(event) => setName(event.target.value)} placeholder="New watchlist name" aria-label="New watchlist name" required /><button className="secondary-button" type="submit">Create list</button></form>
    </div>
    {stocks.length ? <div className="table-wrap watchlist-table"><table><thead><tr><th>Company</th><th>Symbol</th><th>Price (demo quote)</th><th>ROCE (demo)</th><th></th></tr></thead><tbody>{stocks.map((stock) => {
      const company = companyCatalog.find((item) => item.symbol === stock.symbol);
      return <tr key={stock.id} data-clickable={company ? "true" : "false"} onClick={company ? () => navigate(`/research/${company.symbol}`) : undefined}><td>{company?.name ?? "Company data unavailable"}</td><td>{stock.symbol}</td><td>{company ? `₹${company.price.toLocaleString("en-IN")}` : companiesLoading ? "Loading…" : "Unavailable"}</td><td>{company ? `${company.roce}%` : companiesLoading ? "Loading…" : "Unavailable"}</td><td><button className="row-action" onClick={(event) => { event.stopPropagation(); void removeStock(stock.id); }}>Remove</button></td></tr>;
    })}</tbody></table></div> : <div className="empty-state">{companiesLoading ? "Loading company data…" : "No stocks in this watchlist yet."}</div>}
  </>;
}

function Login() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    try {
      const result = mode === "login"
        ? await api.login(email, password)
        : await api.register(name, email, password);
      setAccessToken(result.data.accessToken);
      setSuccess(`Signed in as ${result.data.user.name}`);
      window.setTimeout(() => navigate("/portfolio"), 400);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed");
    }
  };

  return <div className="auth-page">
    <section className="auth-card">
      <div className="brand auth-brand"><span className="brand-mark"><BarChart3 size={19} /></span><span><strong>RN</strong> AlphaLens</span></div>
      <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p>{mode === "login" ? "Access your research workspace." : "Start building your personal equity research workspace."}</p>
      <div className="auth-tabs"><button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Log in</button><button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Register</button></div>
      <form onSubmit={submit}>
        {mode === "register" && <label className="number-field"><span>Name</span><input value={name} onChange={(event) => setName(event.target.value)} minLength={2} required /></label>}
        <label className="number-field"><span>Email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label className="number-field"><span>Password</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
        {error && <div className="auth-error">{error}</div>}
        {success && <div className="auth-success">{success}</div>}
        <button className="primary-button" type="submit">{mode === "login" ? "Log in" : "Create account"}</button>
      </form>
    </section>
  </div>;
}

function EmptyPage() {
  return <div className="empty-page"><FileText size={32} /><h1>Page not found</h1><NavLink to="/">Return to dashboard</NavLink></div>;
}

export default App;
