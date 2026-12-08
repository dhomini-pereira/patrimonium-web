import { useEffect, useLayoutEffect, useMemo, useRef, useState, createContext, useContext } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  Activity, ArrowDownLeft, ArrowLeftRight, BarChart3, CalendarDays,
  CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign,
  CreditCard, FileBarChart2, Flag, HeartPulse, Home, Landmark, LogOut, Menu, Moon,
  Pause, Pencil, Play, Plus, Repeat2, Search, Settings, Share2, Shield, Sun, Trash2, Wallet, X,
  type LucideIcon,
} from 'lucide-react';
import {
  ApiError, api, clearTokens, getAccessToken, login as apiLogin, register as apiRegister, restoreSession,
  setTokens, updateAccessToken, type Asset, type CalendarEvent, type CreditCardRecord,
  type Debt, type FinancialHealth, type Goal, type Investment,
  type Invoice, type LedgerEntry, type MarketQuote, type MonthlyEntry, type Overview,
  type Recurring, type Subscription, type Transaction, type Wealth,
} from './services/api';
import './App.css';

type ThemeMode = 'light' | 'dark' | 'automatic';
interface AuthContextValue {
  user: { id: string; name: string; email: string } | null;
  familyId: string | null;
  ready: boolean;
  restoreError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  affiliateFamily: (code: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthContext is not available');
  return context;
}

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthContextValue['user']>(null);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const restore = getAccessToken() ? api.me() : restoreSession();
    void restore.then((result) => {
      if (result && active) {
        setUser(result.user);
        setFamilyId(result.familyId);
      }
    }).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) clearTokens();
      else if (active) setRestoreError('Não foi possível restaurar sua sessão. Verifique a conexão e tente novamente.');
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    familyId,
    ready,
    restoreError,
    signIn: async (email, password) => {
      const session = await apiLogin(email, password);
      setTokens(session);
      setUser(session.user);
      setFamilyId(session.familyId);
      setRestoreError(null);
    },
    signUp: async (name, email, password) => {
      const session = await apiRegister(name, email, password);
      setTokens(session);
      setUser(session.user);
      setFamilyId(session.familyId);
      setRestoreError(null);
    },
    affiliateFamily: async (code) => {
      const membership = await api.affiliateWithFamily(code);
      updateAccessToken(membership.accessToken);
      setFamilyId(membership.familyId);
    },
    signOut: () => {
      void api.logout().catch(() => undefined).finally(() => {
        clearTokens();
        setUser(null);
        setFamilyId(null);
        queryClient.clear();
      });
    },
  }), [user, familyId, ready, restoreError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const navGroups: { name: string; links: { label: string; to: string; icon: LucideIcon }[] }[] = [
  { name: 'Principal', links: [
    { label: 'Início', to: '/inicio', icon: Home },
    { label: 'Transações', to: '/transacoes', icon: ArrowLeftRight },
    { label: 'Meu Saldo', to: '/meu-saldo', icon: Wallet },
  ] },
  { name: 'Organização financeira', links: [
    { label: 'Planejamento', to: '/planejamento', icon: BarChart3 },
    { label: 'Calendário', to: '/calendario', icon: CalendarDays },
    { label: 'Parcelamentos', to: '/parcelamentos', icon: Repeat2 },
    { label: 'Cartões', to: '/cartoes', icon: CreditCard },
    { label: 'Assinaturas', to: '/assinaturas', icon: CircleDollarSign },
    { label: 'Recorrências', to: '/recorrencias', icon: Repeat2 },
  ] },
  { name: 'Objetivos e patrimônio', links: [
    { label: 'Metas', to: '/metas', icon: Flag },
    { label: 'Patrimônio', to: '/patrimonio', icon: Landmark },
  ] },
  { name: 'Análises e gestão', links: [
    { label: 'Saúde financeira', to: '/saude-financeira', icon: HeartPulse },
    { label: 'Análises', to: '/analises', icon: Activity },
    { label: 'Relatórios', to: '/relatorios', icon: FileBarChart2 },
  ] },
];
const mobileMoreLinks = [
  ...navGroups.flatMap((group) => group.links)
    .filter(({ to }) => !['/inicio', '/transacoes', '/cartoes'].includes(to)),
  { label: 'Configurações', to: '/configuracoes', icon: Settings },
];

function ProtectedRoute() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="page-loading"><span className="spinner" />Verificando sessão…</div>;
  return user ? <Outlet /> : <Navigate to="/entrar" replace />;
}

function MobileMoreSheet({
  user,
  onClose,
  onSignOut,
}: {
  user: AuthContextValue['user'];
  onClose: () => void;
  onSignOut: () => void;
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return <>
    <button className="mobile-more-backdrop" aria-label="Fechar menu Mais" onClick={onClose} />
    <section className="mobile-more-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-more-heading">
      <header><div><h2 id="mobile-more-heading">Mais módulos</h2><p>Acesse as demais áreas do Patrimonium.</p></div><button className="icon-button" aria-label="Fechar menu" onClick={onClose}><X size={20} /></button></header>
      <nav className="mobile-more-grid" aria-label="Outros módulos">
        {mobileMoreLinks.map(({ label, to, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={onClose} className={({ isActive }) => `mobile-more-link ${isActive ? 'active' : ''}`}>
            <span><Icon size={19} /></span><b>{label}</b><ChevronRight size={15} />
          </NavLink>
        ))}
      </nav>
      <div className="mobile-more-account">
        <div><strong>{user?.name}</strong><small>{user?.email}</small></div>
        <button className="button button-secondary" onClick={() => { onClose(); onSignOut(); }}><LogOut size={16} />Sair</button>
      </div>
    </section>
  </>;
}

function AppLayout() {
  const { user, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => (localStorage.getItem('patrimonium-theme') as ThemeMode) || 'automatic');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const root = document.documentElement;
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = theme === 'dark' || (theme === 'automatic' && preference.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
    };
    applyTheme();
    localStorage.setItem('patrimonium-theme', theme);
    if (theme === 'automatic') preference.addEventListener('change', applyTheme);
    return () => preference.removeEventListener('change', applyTheme);
  }, [theme]);

  const activeMoreRoute = !['/inicio', '/transacoes', '/cartoes'].includes(location.pathname);
  const currentLabel = navGroups.flatMap((group) => group.links).find((link) => link.to === location.pathname)?.label ?? 'Início';
  const openNewTransaction = () => {
    setMoreOpen(false);
    if (location.pathname === '/transacoes') {
      window.dispatchEvent(new Event('patrimonium:new-transaction'));
    } else {
      navigate('/transacoes', { state: { openNewTransaction: true } });
    }
  };
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark"><Shield size={22} /><span /></div>
          <div className="brand-copy"><strong>Patrimonium</strong><small>Núcleo Familiar</small></div>
          <button className="icon-button collapse-button" aria-label="Recolher menu" onClick={() => setCollapsed((value) => !value)}><ChevronLeft size={18} /></button>
        </div>
        <nav className="side-nav" aria-label="Navegação principal">
          {navGroups.map((group) => (
            <section className="nav-group" key={group.name}>
              <h2>{group.name}</h2>
              {group.links.map(({ label, to, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title={label}>
                  <Icon size={18} /><span>{label}</span>
                </NavLink>
              ))}
            </section>
          ))}
          <section className="nav-group">
            <h2>Preferências</h2>
            <NavLink to="/configuracoes" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Settings size={18} /><span>Configurações</span></NavLink>
          </section>
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{(user?.name ?? 'P').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</div>
          <div className="user-copy"><strong>{user?.name}</strong><small>{user?.email}</small></div>
          <button className="icon-button logout-button" aria-label="Sair da conta" title="Sair da conta" onClick={signOut}><LogOut size={18} /></button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Patrimonium</span><ChevronRight size={14} /><strong>{currentLabel}</strong></div>
          <div className="topbar-actions">
            <RealtimeSync />
            <label className="theme-select">
              <span className="sr-only">Tema</span>
              {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
              <select aria-label="Tema da aplicação" value={theme} onChange={(event) => setTheme(event.target.value as ThemeMode)}>
                <option value="automatic">Automático</option><option value="light">Claro</option><option value="dark">Escuro</option>
              </select><ChevronDown size={14} />
            </label>
            <button className="button button-primary topbar-create" aria-label="Novo lançamento" onClick={openNewTransaction}><Plus size={17} />Novo lançamento</button>
          </div>
        </header>
        <main className="main-content"><Outlet /></main>
      </div>
      {moreOpen && <MobileMoreSheet user={user} onClose={() => setMoreOpen(false)} onSignOut={signOut} />}
      <nav className="mobile-bottom-nav" aria-label="Navegação mobile">
        <NavLink to="/inicio" end className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}><Home size={20} /><span>Início</span></NavLink>
        <NavLink to="/transacoes" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}><ArrowLeftRight size={20} /><span>Lançamentos</span></NavLink>
        <button className="mobile-nav-add" aria-label="Adicionar lançamento" onClick={openNewTransaction}><Plus size={25} /><span>Adicionar</span></button>
        <NavLink to="/cartoes" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}><CreditCard size={20} /><span>Cartões</span></NavLink>
        <button className={`mobile-nav-item ${activeMoreRoute ? 'active' : ''}`} aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}><Menu size={20} /><span>Mais</span></button>
      </nav>
    </div>
  );
}

function PageTitle({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

function StatePanel({ loading, error, empty, retry }: { loading: boolean; error?: Error | null; empty?: boolean; retry?: () => void }) {
  if (loading) return <div className="state-panel"><span className="spinner" /><span>Carregando dados…</span></div>;
  if (error) return <div className="state-panel state-error"><strong>Não foi possível carregar os dados</strong><span>{error.message}</span>{retry && <button className="button button-secondary" onClick={retry}>Tentar novamente</button>}</div>;
  if (empty) return <div className="state-panel"><div className="empty-icon"><FileBarChart2 size={22} /></div><strong>Nenhum registro encontrado</strong><span>Quando houver dados disponíveis, eles aparecerão aqui.</span></div>;
  return null;
}

function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

function Money({ value, signed = false, className = '' }: { value?: string | number | null; signed?: boolean; className?: string }) {
  const numeric = typeof value === 'string' ? Number(value) : value ?? 0;
  const formatted = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(numeric);
  return <span className={`money ${className}`}>{signed && numeric > 0 ? '+' : ''}{formatted}</span>;
}

function normalizeMoneyInput(value: string): string {
  const normalized = value.trim().replace(/^R\$\s*/i, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Informe um valor válido em reais.');
  return normalized;
}

function formatCurrencyInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';

  const padded = digits.padStart(3, '0');
  const whole = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${whole},${padded.slice(-2)}`;
}

function CurrencyInput({
  value,
  onChange,
  required = false,
  placeholder = '0,00',
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nextCaret = useRef<number | null>(null);
  const formattedValue = formatCurrencyInput(value);

  useLayoutEffect(() => {
    if (nextCaret.current === null || !inputRef.current) return;
    inputRef.current.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  }, [formattedValue]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const rawValue = event.target.value;
    const nextValue = formatCurrencyInput(rawValue);
    nextCaret.current = nextValue.length;
    onChange(nextValue);
  }

  return <div className="currency-input">
    <span aria-hidden="true">R$</span>
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      placeholder={placeholder}
      value={formattedValue}
      onChange={handleChange}
    />
  </div>;
}

function DashboardPage() {
  const navigate = useNavigate();
  const summary = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  const transactions = useQuery({ queryKey: ['transactions'], queryFn: () => api.transactions() });
  const wealth = useQuery({ queryKey: ['wealth'], queryFn: api.wealth });
  const quotes = useQuery({ queryKey: ['marketQuotes'], queryFn: api.marketQuotes });
  const income = Number(summary.data?.confirmedIncome ?? 0);
  const expenses = Number(summary.data?.confirmedExpenses ?? 0);
  const chartScale = Math.max(income, expenses, 1);
  return (
    <div className="page">
      <PageTitle title="Visão geral" description="Seu patrimônio, sob controle." action={<button className="button button-primary" onClick={() => navigate('/transacoes', { state: { openNewTransaction: true } })}><Plus size={17} />Nova transação</button>} />
      {summary.isError ? <StatePanel loading={false} error={summary.error} retry={() => void summary.refetch()} /> : (
        <div className="dashboard-grid">
          <Panel className="balance-panel">
            <div className="balance-heading"><span className="gold-icon"><Wallet size={20} /></span><span>Meu Saldo</span><span className="current-pill">Confirmado</span></div>
            {summary.isLoading ? <div className="skeleton balance-skeleton" /> : <strong className="balance-amount"><Money value={summary.data?.confirmedBalance} /></strong>}
            <div className="balance-footer"><span>Receitas <b><Money value={summary.data?.confirmedIncome} /></b></span><span>Despesas <b><Money value={summary.data?.confirmedExpenses} /></b></span></div>
          </Panel>
          <MetricCard title="Compromissos planejados" value={summary.data?.plannedCommitments} icon={CalendarDays} tone="gold" loading={summary.isLoading} />
          <MetricCard title="Patrimônio líquido" value={wealth.data?.netWorth} icon={Landmark} tone="blue" loading={wealth.isLoading} />
          <Panel className="recent-panel">
            <div className="panel-heading"><div><h2>Movimentações recentes</h2><p>Receitas, despesas e compromissos</p></div><button className="text-button" onClick={() => navigate('/transacoes')}>Ver todas <ChevronRight size={15} /></button></div>
            {transactions.isLoading || transactions.isError || !transactions.data?.length ? <StatePanel loading={transactions.isLoading} error={transactions.error} empty={!transactions.isLoading && !transactions.isError} retry={() => void transactions.refetch()} /> : (
              <TransactionsTable rows={transactions.data.slice(0, 6)} />
            )}
          </Panel>
          <Panel className="quick-panel">
            <div className="panel-heading"><div><h2>Acesso rápido</h2><p>Seus principais módulos</p></div></div>
            <div className="quick-links">
              {[
                ['Cartões', '/cartoes', CreditCard], ['Metas', '/metas', Flag], ['Calendário', '/calendario', CalendarDays], ['Análises', '/analises', BarChart3],
              ].map(([label, path, Icon]) => {
                const LinkIcon = Icon as LucideIcon;
                return <button key={String(path)} className="quick-link" onClick={() => navigate(String(path))}><span><LinkIcon size={18} /></span><b>{String(label)}</b><ChevronRight size={15} /></button>;
              })}
            </div>
          </Panel>
        </div>
      )}
      {!summary.isError && <Panel className="chart-panel">
        <div className="panel-heading"><div><h2>Fluxo confirmado</h2><p>Comparativo de receitas e despesas confirmadas</p></div><span className="status-badge confirmed">Dados atuais</span></div>
        {summary.isLoading ? <StatePanel loading /> : <div className="flow-chart">
          <div className="flow-row"><span>Receitas</span><div className="flow-track"><i className="flow-income" style={{ width: `${income / chartScale * 100}%` }} /></div><strong><Money value={summary.data?.confirmedIncome} /></strong></div>
          <div className="flow-row"><span>Despesas</span><div className="flow-track"><i className="flow-expense" style={{ width: `${expenses / chartScale * 100}%` }} /></div><strong><Money value={summary.data?.confirmedExpenses} /></strong></div>
        </div>}
      </Panel>}
      <Panel className="quotes-panel">
        <div className="panel-heading"><div><h2>Cotações</h2><p>Valores de referência em reais</p></div><span className="status-badge confirmed">Atualização automática</span></div>
        {quotes.isLoading || quotes.isError || !quotes.data?.length ? <StatePanel loading={quotes.isLoading} error={quotes.error} empty={!quotes.isLoading && !quotes.isError} retry={() => void quotes.refetch()} /> : (
          <div className="quote-grid">{quotes.data.map((quote) => <QuoteCard key={quote.symbol} quote={quote} />)}</div>
        )}
      </Panel>
    </div>
  );
}

function QuoteCard({ quote }: { quote: MarketQuote }) {
  const price = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 }).format(quote.price);
  const change = quote.changePercent24h;
  return <article className="quote-card">
    <span className="quote-symbol">{quote.symbol}</span>
    <div><strong>{quote.name}</strong><small>{quote.updatedAt ? `Atualizado ${formatDateTime(quote.updatedAt)}` : 'Cotação disponível'}</small></div>
    <b>{price}</b>
    {change !== null && <span className={`quote-change ${change >= 0 ? 'positive' : 'negative'}`}>{change >= 0 ? '+' : ''}{change.toFixed(2).replace('.', ',')}%</span>}
  </article>;
}

function MetricCard({ title, value, icon: Icon, tone, loading }: { title: string; value?: string | number; icon: LucideIcon; tone: 'gold' | 'blue'; loading?: boolean }) {
  return <Panel className="metric-panel"><div className={`metric-icon ${tone}`}><Icon size={19} /></div><span className="metric-label">{title}</span>{loading ? <div className="skeleton metric-skeleton" /> : <strong><Money value={value} /></strong>}<small>Indicador atualizado</small></Panel>;
}

function TransactionsTable({ rows }: { rows: Array<Transaction | MonthlyEntry> }) {
  return <div className="table-scroll transactions-table"><table><thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th>Situação</th><th className="align-right">Valor</th></tr></thead><tbody>
    {rows.map((row) => {
      const statusLabel = row.status === 'planned' ? 'Planejado'
        : row.status === 'confirmed' ? 'Confirmado'
          : row.status === 'cancelled' ? 'Cancelado'
            : row.status === 'paid' ? 'Pago' : 'Previsto';
      return <tr key={row.id}><td data-label="Descrição"><span className={`transaction-type ${row.kind}`}><ArrowDownLeft size={15} /></span><strong>{row.description}</strong></td><td data-label="Categoria">{row.category_name ?? '—'}</td><td data-label="Data">{formatDate(row.occurred_on)}</td><td data-label="Situação"><span className={`status-badge ${row.status}`}>{statusLabel}</span></td><td data-label="Valor" className={`align-right ${row.kind}`}><Money value={row.amount} signed /></td></tr>;
    })}
  </tbody></table></div>;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(date);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function dateKeyInSaoPaulo(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: 'year' | 'month' | 'day') => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function monthKeyInSaoPaulo(date = new Date()) {
  return dateKeyInSaoPaulo(date).slice(0, 7);
}

function formatMonth(month: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${month}-01T12:00:00Z`));
}

async function shareOrCopyText(message: string, title?: string): Promise<'shared' | 'copied' | 'whatsapp'> {
  if (navigator.share) {
    await navigator.share({ ...(title ? { title } : {}), text: message });
    return 'shared';
  }
  if (window.isSecureContext && navigator.clipboard) {
    await navigator.clipboard.writeText(message);
    return 'copied';
  }
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  const shareWindow = window.open(whatsappUrl, '_blank');
  if (shareWindow) shareWindow.opener = null;
  else window.location.assign(whatsappUrl);
  return 'whatsapp';
}

function shiftMonth(month: string, offset: number) {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + offset, 1, 12));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function TransactionsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const openFromNavigation = typeof location.state === 'object' && location.state !== null &&
    'openNewTransaction' in location.state && location.state.openNewTransaction === true;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [month, setMonth] = useState(monthKeyInSaoPaulo);
  const [modal, setModal] = useState(openFromNavigation);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [sharingId, setSharingId] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const [editingTransaction, setEditingTransaction] = useState<MonthlyEntry | null>(null);
  const [deletingId, setDeletingId] = useState('');
  const [form, setForm] = useState(createTransactionForm);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['transactions', month],
    queryFn: () => api.transactions(month),
  });
  useEffect(() => {
    const open = () => {
      setEditingTransaction(null);
      setForm(createTransactionForm());
      setModal(true);
    };
    window.addEventListener('patrimonium:new-transaction', open);
    return () => window.removeEventListener('patrimonium:new-transaction', open);
  }, []);
  useEffect(() => {
    if (openFromNavigation) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, navigate, openFromNavigation]);
  const allRows = query.data ?? [];
  const rows = allRows.filter((row) => {
    const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
    const matchSearch = !normalizedSearch ||
      [row.description, row.category_name ?? '', row.card_name ?? '']
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(normalizedSearch));
    const isCard = ['card_installment', 'card_purchase', 'invoice_payment'].includes(row.entry_type);
    const matchType = filter === 'all' ||
      (filter === 'card' ? isCard : row.kind === filter);
    return matchSearch && matchType;
  });
  const income = allRows.filter((row) => row.kind === 'income' && row.status === 'confirmed')
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const expenses = allRows.filter((row) => row.kind === 'expense' &&
    ['confirmed', 'paid', 'anticipated'].includes(row.status))
    .reduce((sum, row) => sum + Number(row.amount), 0);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setFormError('');
    try {
      const normalized = normalizeMoneyInput(form.amount);
      if (editingTransaction) {
        await api.updateTransaction(editingTransaction.id, {
          description: form.description,
          amount: normalized,
          kind: form.kind as 'income' | 'expense',
          status: form.status as 'planned' | 'confirmed',
          occurredOn: form.occurredOn,
        });
      } else if (form.mode === 'installment') {
        const count = Number(form.count);
        if (!Number.isInteger(count) || count < 2 || count > 360) throw new Error('Informe entre 2 e 360 parcelas.');
        await api.createInstallmentPlan({
          name: form.description,
          amount: normalized,
          kind: form.kind as 'income' | 'expense',
          count,
          firstDueOn: form.occurredOn,
        });
      } else if (form.mode === 'recurrence') {
        await api.createRecurring({
          name: form.description,
          amount: normalized,
          kind: form.kind as 'income' | 'expense',
          businessDayNumber: Number(form.businessDayNumber),
          startsOn: form.occurredOn,
        });
      } else {
        await api.createTransaction({
          description: form.description,
          amount: normalized,
          kind: form.kind as 'income' | 'expense',
          status: form.status as 'planned' | 'confirmed',
          occurredOn: form.occurredOn,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
        queryClient.invalidateQueries({ queryKey: ['balance'] }),
        queryClient.invalidateQueries({ queryKey: ['recurring'] }),
      ]);
      setModal(false); setEditingTransaction(null); setForm(createTransactionForm());
    } catch (error) { setFormError(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  }
  function editTransaction(row: MonthlyEntry) {
    setEditingTransaction(row);
    setForm({
      ...createTransactionForm(),
      mode: 'single',
      description: row.description,
      amount: row.amount,
      kind: row.kind,
      status: row.status as 'planned' | 'confirmed',
      occurredOn: row.occurred_on.slice(0, 10),
    });
    setFormError('');
    setModal(true);
  }
  async function deleteTransaction(row: MonthlyEntry) {
    if (!window.confirm(`Excluir o lançamento “${row.description}”? ${row.status === 'confirmed' ? 'O saldo confirmado será estornado.' : ''}`)) return;
    setDeletingId(row.id); setFormError('');
    try {
      await api.deleteTransaction(row.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
        queryClient.invalidateQueries({ queryKey: ['balance'] }),
      ]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível excluir o lançamento.');
    } finally { setDeletingId(''); }
  }
  async function confirmPlanned(row: MonthlyEntry) {
    setConfirmingId(row.id); setFormError('');
    try {
      if (row.entry_type === 'recurrence' && row.recurrence_id) {
        await api.confirmRecurrence(row.recurrence_id, row.occurred_on);
      } else {
        await api.confirmTransaction(row.id);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
        queryClient.invalidateQueries({ queryKey: ['balance'] }),
      ]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível confirmar o lançamento.');
    } finally { setConfirmingId(''); }
  }
  async function shareInstallments(row: MonthlyEntry) {
    if (!row.installment_group_id) return;
    setSharingId(row.id); setFormError('');
    try {
      const sourceType = row.source_type === 'card' ? 'card' : row.source_type === 'asset_installment' ? 'asset' : 'custom';
      const schedule = await api.installmentSchedule(sourceType, row.installment_group_id);
      const message = [
        `${schedule.name}:`,
        '',
        ...schedule.installments.map((installment) =>
          `Parcela ${installment.installment_number}/${installment.installments_count} (${formatDate(installment.due_on)}) - ${installment.status === 'paid' ? 'Pago' : 'Pendente'}`),
      ].join('\n');
      const method = await shareOrCopyText(message);
      if (method === 'copied') setFormError('Resumo copiado. Cole-o na conversa do WhatsApp.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setFormError(error instanceof Error ? error.message : 'Não foi possível compartilhar o parcelamento.');
    } finally { setSharingId(''); }
  }

  const monthDate = new Date(`${month}-01T12:00:00Z`);
  const monthLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' }).format(monthDate);
  const confirmedCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  return (
    <div className="page">
      <PageTitle title="Lançamentos" description="Receitas, despesas, parcelas e previsões do núcleo familiar." action={<button className="button button-primary" onClick={() => { setEditingTransaction(null); setForm(createTransactionForm()); setModal(true); }}><Plus size={17} />Novo lançamento</button>} />
      <Panel className="table-panel">
        <div className="period-toolbar">
          <button className="icon-button" aria-label="Mês anterior" onClick={() => setMonth((value) => shiftMonth(value, -1))}><ChevronLeft size={18} /></button>
          <strong>{monthLabel}</strong>
          <button className="icon-button" aria-label="Próximo mês" onClick={() => setMonth((value) => shiftMonth(value, 1))}><ChevronRight size={18} /></button>
          <span className="period-count">{allRows.length} lançamentos e previsões</span>
        </div>
        <div className="transaction-totals">
          <div><small>Receitas confirmadas</small><strong className="income">{confirmedCurrency(income)}</strong></div>
          <div><small>Despesas confirmadas</small><strong className="expense">{confirmedCurrency(expenses)}</strong></div>
        </div>
        <div className="filter-toolbar">
          <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por descrição..." /></label>
          <select aria-label="Filtrar tipo" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">Todos os movimentos</option><option value="income">Receitas</option><option value="expense">Despesas</option><option value="card">Cartão</option></select>
          <button className="button button-secondary" onClick={() => void query.refetch()}>Atualizar</button>
        </div>
        {formError && <p className="form-error inline-error" role="alert">{formError}</p>}
        {query.isLoading || query.isError || rows.length === 0 ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
          <div className="table-scroll transactions-table"><table><thead><tr><th>Lançamento</th><th>Tipo</th><th>Data</th><th>Situação</th><th className="align-right">Valor</th><th>Ações</th></tr></thead><tbody>
            {rows.map((row) => {
              const isPending = row.status === 'planned';
              const cardEntry = ['card_installment', 'card_purchase', 'invoice_payment'].includes(row.entry_type);
              const userInstallment = row.source_type === 'asset_installment' || row.source_type === 'installment_plan';
              const canConfirm = isPending && (row.entry_type === 'recurrence' || userInstallment);
              const canShare = Boolean(row.installment_group_id && row.installment_number);
              const canManage = row.entry_type === 'transaction' && row.source_type === 'manual';
              const status = row.entry_type === 'subscription' ? 'Previsto'
                : row.entry_type === 'recurrence' ? 'Previsão'
                  : row.status === 'anticipated' ? 'Antecipado'
                    : cardEntry ? (row.status === 'paid' || row.status === 'confirmed' ? 'Pago' : 'Na fatura')
                      : row.status === 'planned' ? 'Pendente'
                        : row.kind === 'income' ? 'Confirmado' : 'Pago';
              const detail = row.entry_type === 'subscription' ? 'Assinatura'
                : row.entry_type === 'recurrence' ? `${row.kind === 'income' ? 'Receita' : 'Despesa'} recorrente`
                  : row.installment_number && row.installments_count ? `Parcela ${row.installment_number}/${row.installments_count}${row.card_name ? ` · ${row.card_name}` : ''}`
                    : row.entry_type === 'invoice_payment' ? 'Pagamento de fatura'
                      : row.card_name ? `Cartão · ${row.card_name}`
                        : row.category_name ?? (row.kind === 'income' ? 'Receita' : 'Despesa');
              return <tr key={`${row.entry_type}:${row.id}`}>
                <td data-label="Lançamento"><span className={`transaction-type ${row.kind}`}><ArrowDownLeft size={15} /></span><strong>{row.description}<small className="transaction-subtitle">{detail}</small></strong></td>
                <td data-label="Tipo">{row.kind === 'income' ? 'Receita' : 'Despesa'}</td>
                <td data-label="Data">{formatDate(row.occurred_on)}{row.due_on && row.due_on !== row.occurred_on ? <small className="transaction-subtitle">Venc. {formatDate(row.due_on)}</small> : null}</td>
                <td data-label="Situação"><span className={`status-badge ${isPending ? 'planned' : 'confirmed'}`}>{status}</span></td>
                <td data-label="Valor" className={`align-right ${isPending ? '' : row.kind}`}><Money value={row.amount} signed /></td>
                <td data-label="Ações"><div className="row-actions">
                  {canConfirm && <button className="text-button" disabled={confirmingId === row.id} onClick={() => void confirmPlanned(row)} title={row.kind === 'income' ? 'Confirmar recebimento' : 'Confirmar pagamento'}>{confirmingId === row.id ? 'Salvando…' : <><Check size={14} />{row.kind === 'income' ? 'Recebi' : 'Paguei'}</>}</button>}
                  {canShare && <button className="icon-button" aria-label="Compartilhar parcelas" title={sharingId === row.id ? 'Preparando…' : 'Compartilhar parcelas'} disabled={sharingId === row.id} onClick={() => void shareInstallments(row)}><Share2 size={16} /></button>}
                  {canManage && <button className="icon-button" aria-label={`Editar ${row.description}`} title="Editar lançamento" onClick={() => editTransaction(row)}><Pencil size={15} /></button>}
                  {canManage && <button className="icon-button danger-action" aria-label={`Excluir ${row.description}`} title="Excluir lançamento" disabled={deletingId === row.id} onClick={() => void deleteTransaction(row)}>{deletingId === row.id ? '…' : <Trash2 size={15} />}</button>}
                </div></td>
              </tr>;
            })}
          </tbody></table></div>
        )}
      </Panel>
      {modal && <Modal title={editingTransaction ? 'Editar lançamento' : 'Novo lançamento'} onClose={() => { setModal(false); setEditingTransaction(null); }}><form className="form-grid" onSubmit={(event) => void submit(event)}>
        {!editingTransaction && <label className="form-field full"><span>Tipo de lançamento</span><select value={form.mode} onChange={(event) => setForm({ ...form, mode: event.target.value as typeof form.mode })}><option value="single">Lançamento avulso</option><option value="installment">Série de parcelas</option><option value="recurrence">Recorrência por dia útil</option></select></label>}
        <label className="form-field full"><span>Descrição</span><input required maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <label className="form-field"><span>Tipo</span><select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
        {form.mode === 'single' && <label className="form-field"><span>Situação</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="confirmed">Confirmado</option><option value="planned">Planejado</option></select></label>}
        <label className="form-field"><span>Valor</span><CurrencyInput required value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></label>
        <label className="form-field"><span>{form.mode === 'installment' ? 'Data da primeira parcela' : form.mode === 'recurrence' ? 'Data inicial' : 'Data'}</span><input required type="date" value={form.occurredOn} onChange={(event) => setForm({ ...form, occurredOn: event.target.value })} /></label>
        {form.mode === 'installment' && <label className="form-field"><span>Quantidade de parcelas (2–360)</span><input required type="number" min="2" max="360" value={form.count} onChange={(event) => setForm({ ...form, count: event.target.value })} /></label>}
        {form.mode === 'recurrence' && <label className="form-field"><span>Dia útil mensal</span><select value={form.businessDayNumber} onChange={(event) => setForm({ ...form, businessDayNumber: event.target.value })}><option value="1">1º dia útil</option><option value="2">2º dia útil</option><option value="3">3º dia útil</option><option value="4">4º dia útil</option><option value="5">5º dia útil</option></select></label>}
        {form.mode === 'recurrence' && <p className="form-hint full">Conta de segunda a sexta e desconsidera feriados nacionais, estaduais e municipais do Rio de Janeiro. A previsão só altera o saldo quando confirmada.</p>}
        <div className="full">{formError && <p className="form-error">{formError}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : editingTransaction ? 'Salvar alterações' : 'Salvar lançamento'}</button></div>
      </form></Modal>}
    </div>
  );
}

function createTransactionForm() {
  return { mode: 'single' as 'single' | 'installment' | 'recurrence', description: '', amount: '', kind: 'expense', status: 'confirmed', occurredOn: dateKeyInSaoPaulo(), count: '2', businessDayNumber: '5' };
}

function CreditCardsPage() {
  const queryClient = useQueryClient();
  const cards = useQuery({ queryKey: ['cards'], queryFn: api.cards });
  const [selectedId, setSelectedId] = useState('');
  const activeCardId = cards.data?.some((card) => card.id === selectedId)
    ? selectedId
    : cards.data?.[0]?.id ?? '';
  const [modal, setModal] = useState(false);
  const [purchaseModal, setPurchaseModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', creditLimit: '', closingDay: '', dueDay: '' });
  const [purchaseForm, setPurchaseForm] = useState({
    description: '',
    amount: '',
    purchaseDate: dateKeyInSaoPaulo(),
    installments: '1',
  });
  const invoices = useQuery({
    queryKey: ['invoices', activeCardId],
    queryFn: () => api.invoices(activeCardId),
    enabled: Boolean(activeCardId),
  });
  async function createCard(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setError('');
    try {
      const normalized = normalizeMoneyInput(form.creditLimit);
      const card = await api.createCard({
        name: form.name,
        creditLimit: normalized,
        closingDay: Number(form.closingDay),
        dueDay: Number(form.dueDay),
      });
      await queryClient.invalidateQueries({ queryKey: ['cards'] });
      setSelectedId(card.id);
      setModal(false);
      setForm({ name: '', creditLimit: '', closingDay: '', dueDay: '' });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível salvar o cartão.');
    } finally { setSaving(false); }
  }
  async function payInvoice(invoiceId: string) {
    setPaying(invoiceId); setError('');
    try {
      await api.payInvoice(invoiceId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['invoices', activeCardId] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
        queryClient.invalidateQueries({ queryKey: ['balance'] }),
      ]);
    } catch (payError) {
      setError(payError instanceof Error ? payError.message : 'Não foi possível pagar a fatura.');
    } finally { setPaying(null); }
  }
  async function createPurchase(event: React.FormEvent) {
    event.preventDefault();
    if (!activeCardId) return;
    setSaving(true); setError('');
    try {
      await api.createCardPurchase(activeCardId, {
        description: purchaseForm.description.trim(),
        amount: normalizeMoneyInput(purchaseForm.amount),
        purchaseDate: purchaseForm.purchaseDate,
        installments: Number(purchaseForm.installments),
      });
      setPurchaseModal(false);
      setPurchaseForm({ description: '', amount: '', purchaseDate: dateKeyInSaoPaulo(), installments: '1' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cards'] }),
        queryClient.invalidateQueries({ queryKey: ['invoices', activeCardId] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
      ]);
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : 'Não foi possível registrar a compra.');
    } finally { setSaving(false); }
  }
  const selectedCard = cards.data?.find((card) => card.id === activeCardId);
  return <div className="page">
    <PageTitle title="Cartões e faturas" description="Acompanhe limites, vencimentos e faturas dos cartões." action={<div className="page-actions"><button className="button button-secondary" disabled={!activeCardId} onClick={() => setPurchaseModal(true)}><Plus size={17} />Lançar compra</button><button className="button button-primary" onClick={() => setModal(true)}><Plus size={17} />Novo cartão</button></div>} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <Panel className="table-panel">
      <div className="panel-heading"><div><h2>Seus cartões</h2><p>Limites e datas de faturamento</p></div></div>
      {cards.isLoading || cards.isError || !cards.data?.length ? <StatePanel loading={cards.isLoading} error={cards.error} empty={!cards.isLoading && !cards.isError} retry={() => void cards.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Cartão</th><th>Limite</th><th>Utilizado</th><th>Fechamento</th><th>Vencimento</th></tr></thead><tbody>
          {cards.data.map((card) => <tr key={card.id} className={activeCardId === card.id ? 'selected-row' : ''} onClick={() => setSelectedId(card.id)}><td><span className="transaction-type"><CreditCard size={15} /></span><strong>{card.name}</strong></td><td><Money value={card.credit_limit} /></td><td><Money value={card.used_amount} /></td><td>Dia {card.closing_day}</td><td>Dia {card.due_day}</td></tr>)}
        </tbody></table></div>
      )}
    </Panel>
    <Panel className="table-panel">
      <div className="panel-heading"><div><h2>Faturas</h2><p>{selectedCard ? `Faturas de ${selectedCard.name}` : 'Selecione um cartão para consultar as faturas.'}</p></div>{cards.data && cards.data.length > 1 && <select aria-label="Selecionar cartão" value={activeCardId} onChange={(event) => setSelectedId(event.target.value)}>{cards.data.map((card) => <option key={card.id} value={card.id}>{card.name}</option>)}</select>}</div>
      {!activeCardId ? <StatePanel loading={false} empty /> : invoices.isLoading || invoices.isError || !invoices.data?.length ? <StatePanel loading={invoices.isLoading} error={invoices.error} empty={!invoices.isLoading && !invoices.isError} retry={() => void invoices.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Referência</th><th>Vencimento</th><th>Status</th><th>Total</th><th>Pago</th><th>Ação</th></tr></thead><tbody>
          {invoices.data.map((invoice) => <tr key={invoice.id}><td>{formatDate(invoice.reference_month)}</td><td>{formatDate(invoice.due_date)}</td><td><span className={`status-badge ${invoice.status}`}>{invoice.status}</span></td><td><Money value={invoice.total_amount} /></td><td><Money value={invoice.paid_amount} /></td><td>{invoice.status === 'paid' ? '—' : <button className="button button-secondary" disabled={paying === invoice.id} onClick={() => void payInvoice(invoice.id)}>{paying === invoice.id ? 'Processando…' : 'Pagar fatura'}</button>}</td></tr>)}
        </tbody></table></div>
      )}
    </Panel>
    {modal && <Modal title="Novo cartão" onClose={() => setModal(false)}><form className="form-grid" onSubmit={(event) => void createCard(event)}>
      <label className="form-field full"><span>Nome do cartão</span><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field"><span>Limite</span><CurrencyInput required value={form.creditLimit} onChange={(creditLimit) => setForm({ ...form, creditLimit })} /></label>
      <label className="form-field"><span>Dia do fechamento</span><input required type="number" min="1" max="31" value={form.closingDay} onChange={(event) => setForm({ ...form, closingDay: event.target.value })} /></label>
      <label className="form-field"><span>Dia do vencimento</span><input required type="number" min="1" max="31" value={form.dueDay} onChange={(event) => setForm({ ...form, dueDay: event.target.value })} /></label>
      <div className="full">{error && <p className="form-error">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar cartão'}</button></div>
    </form></Modal>}
    {purchaseModal && <Modal title={`Lançar compra${selectedCard ? ` · ${selectedCard.name}` : ''}`} onClose={() => setPurchaseModal(false)}><form className="form-grid" onSubmit={(event) => void createPurchase(event)}>
      <label className="form-field full"><span>Descrição</span><input required maxLength={500} value={purchaseForm.description} onChange={(event) => setPurchaseForm({ ...purchaseForm, description: event.target.value })} /></label>
      <label className="form-field"><span>Valor total</span><CurrencyInput required value={purchaseForm.amount} onChange={(amount) => setPurchaseForm({ ...purchaseForm, amount })} /></label>
      <label className="form-field"><span>Data da compra</span><input required type="date" value={purchaseForm.purchaseDate} onChange={(event) => setPurchaseForm({ ...purchaseForm, purchaseDate: event.target.value })} /></label>
      <label className="form-field"><span>Parcelas</span><input required type="number" min="1" max="48" value={purchaseForm.installments} onChange={(event) => setPurchaseForm({ ...purchaseForm, installments: event.target.value })} /></label>
      <div className="full">{error && <p className="form-error">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Registrar compra'}</button></div>
    </form></Modal>}
  </div>;
}

function WealthPage() {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<'assets' | 'investments' | 'debts'>('assets');
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'Imóveis',
    institution: '',
    currentValue: '',
    acquisitionDate: '',
    installmentPlan: false,
    installmentAmount: '',
    installmentCount: '2',
    firstDueOn: dateKeyInSaoPaulo(),
    monthlyPayment: '',
    currentBalance: '',
    dueDay: '',
  });
  const summary = useQuery({ queryKey: ['wealth'], queryFn: api.wealth });
  const assets = useQuery({ queryKey: ['assets'], queryFn: api.assets });
  const investments = useQuery({ queryKey: ['investments'], queryFn: api.investments });
  const debts = useQuery({ queryKey: ['debts'], queryFn: api.debts });
  const rows = section === 'assets'
    ? (assets.data ?? []).map((row) => ({ id: row.id, name: row.name, category: row.category, value: row.current_value }))
    : section === 'investments'
      ? (investments.data ?? []).map((row) => ({ id: row.id, name: row.name, category: [row.kind, row.institution].filter(Boolean).join(' · '), value: row.current_value }))
      : (debts.data ?? []).filter((row) => row.status === 'active').map((row) => ({ id: row.id, name: row.name, category: row.kind, value: row.current_balance }));
  const selectedQuery = section === 'assets' ? assets : section === 'investments' ? investments : debts;

  async function createRecord(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setFormError('');
    try {
      const currentValue = normalizeMoneyInput(form.currentValue);
      if (section === 'assets') {
        await api.createAsset({
          name: form.name.trim(),
          category: form.category,
          currentValue,
          ...(form.acquisitionDate ? { acquisitionDate: form.acquisitionDate } : {}),
          ...(form.installmentPlan ? {
            installmentPlan: {
              amount: normalizeMoneyInput(form.installmentAmount),
              count: Number(form.installmentCount),
              firstDueOn: form.firstDueOn,
            },
          } : {}),
        });
      } else if (section === 'investments') {
        await api.createInvestment({
          name: form.name.trim(),
          kind: form.category,
          ...(form.institution.trim() ? { institution: form.institution.trim() } : {}),
          currentValue,
          contributionTotal: currentValue,
          ...(form.acquisitionDate ? { startedOn: form.acquisitionDate } : {}),
        });
      } else {
        await api.createDebt({
          name: form.name.trim(),
          kind: form.category,
          principalAmount: currentValue,
          currentBalance: normalizeMoneyInput(form.currentBalance || form.currentValue),
          ...(form.monthlyPayment ? { monthlyPayment: normalizeMoneyInput(form.monthlyPayment) } : {}),
          ...(form.dueDay ? { dueDay: Number(form.dueDay) } : {}),
        });
      }
      setModal(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wealth'] }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
        queryClient.invalidateQueries({ queryKey: ['investments'] }),
        queryClient.invalidateQueries({ queryKey: ['debts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível cadastrar o patrimônio.');
    } finally { setSaving(false); }
  }

  function openCreate() {
    setFormError('');
    setForm((current) => ({ ...current, category: section === 'assets' ? 'Imóveis' : '' }));
    setModal(true);
  }

  return <div className="page">
    <PageTitle title="Patrimônio" description="Ativos, investimentos e dívidas do núcleo familiar." action={<button className="button button-primary" onClick={openCreate}><Plus size={17} />Adicionar registro</button>} />
    {summary.isError ? <StatePanel loading={false} error={summary.error} retry={() => void summary.refetch()} /> : <div className="wealth-summary">
      <MetricCard title="Ativos" value={summary.data?.assets} icon={Landmark} tone="blue" loading={summary.isLoading} />
      <MetricCard title="Investimentos" value={summary.data?.investments} icon={BarChart3} tone="gold" loading={summary.isLoading} />
      <MetricCard title="Passivos e dívidas" value={summary.data?.debts} icon={ArrowDownLeft} tone="gold" loading={summary.isLoading} />
      <MetricCard title="Patrimônio líquido" value={summary.data?.netWorth} icon={Wallet} tone="blue" loading={summary.isLoading} />
    </div>}
    <Panel className="table-panel">
      <div className="section-tabs" role="tablist" aria-label="Tipo de patrimônio">
        {([['assets', 'Bens e ativos'], ['investments', 'Investimentos'], ['debts', 'Dívidas']] as const).map(([key, label]) =>
          <button key={key} role="tab" aria-selected={section === key} className={section === key ? 'section-tab active' : 'section-tab'} onClick={() => setSection(key)}>{label}</button>)}
      </div>
      {selectedQuery.isLoading || selectedQuery.isError || !rows.length ? <StatePanel loading={selectedQuery.isLoading} error={selectedQuery.error} empty={!selectedQuery.isLoading && !selectedQuery.isError} retry={() => void selectedQuery.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Descrição</th><th>Categoria</th><th className="align-right">{section === 'debts' ? 'Saldo devedor' : 'Valor atual'}</th></tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}><td><span className="transaction-type"><Landmark size={15} /></span><strong>{row.name}</strong></td><td>{row.category}</td><td className="align-right"><Money value={row.value} /></td></tr>)}
        </tbody></table></div>
      )}
    </Panel>
    {modal && <Modal title={`Adicionar ${section === 'assets' ? 'bem ou ativo' : section === 'investments' ? 'investimento' : 'dívida'}`} onClose={() => setModal(false)}>
      <form className="form-grid" onSubmit={(event) => void createRecord(event)}>
        <label className="form-field full"><span>Descrição</span><input required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
        <label className="form-field"><span>{section === 'assets' ? 'Categoria' : 'Tipo'}</span><select required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
          {section === 'assets'
            ? ['Imóveis', 'Veículos', 'Eletrônicos', 'Móveis', 'Equipamentos', 'Joias', 'Outros'].map((value) => <option key={value}>{value}</option>)
            : (section === 'investments' ? ['Renda fixa', 'Ações', 'Fundos imobiliários', 'Criptomoedas', 'Previdência', 'Outros'] : ['Financiamento', 'Empréstimo', 'Cartão', 'Outros']).map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label className="form-field"><span>{section === 'debts' ? 'Valor original' : 'Valor atual'}</span><CurrencyInput required value={form.currentValue} onChange={(currentValue) => setForm({ ...form, currentValue })} /></label>
        {section === 'investments' && <label className="form-field"><span>Instituição (opcional)</span><input value={form.institution} onChange={(event) => setForm({ ...form, institution: event.target.value })} /></label>}
        {section === 'assets' && <label className="form-field"><span>Data de aquisição (opcional)</span><input type="date" value={form.acquisitionDate} onChange={(event) => setForm({ ...form, acquisitionDate: event.target.value })} /></label>}
        {section === 'investments' && <label className="form-field"><span>Início (opcional)</span><input type="date" value={form.acquisitionDate} onChange={(event) => setForm({ ...form, acquisitionDate: event.target.value })} /></label>}
        {section === 'debts' && <label className="form-field"><span>Saldo atual (opcional)</span><CurrencyInput placeholder="Igual ao valor original" value={form.currentBalance} onChange={(currentBalance) => setForm({ ...form, currentBalance })} /></label>}
        {section === 'debts' && <label className="form-field"><span>Parcela mensal (opcional)</span><CurrencyInput value={form.monthlyPayment} onChange={(monthlyPayment) => setForm({ ...form, monthlyPayment })} /></label>}
        {section === 'debts' && <label className="form-field"><span>Dia de vencimento (opcional)</span><input type="number" min="1" max="31" value={form.dueDay} onChange={(event) => setForm({ ...form, dueDay: event.target.value })} /></label>}
        {section === 'assets' && <label className="form-field full checkbox-field"><input type="checkbox" checked={form.installmentPlan} onChange={(event) => setForm({ ...form, installmentPlan: event.target.checked })} /><span>Adicionar parcelas planejadas aos lançamentos</span></label>}
        {section === 'assets' && form.installmentPlan && <>
          <label className="form-field"><span>Valor da parcela</span><CurrencyInput required value={form.installmentAmount} onChange={(installmentAmount) => setForm({ ...form, installmentAmount })} /></label>
          <label className="form-field"><span>Quantidade de parcelas (1–360)</span><input required type="number" min="1" max="360" value={form.installmentCount} onChange={(event) => setForm({ ...form, installmentCount: event.target.value })} /></label>
          <label className="form-field"><span>Primeiro vencimento</span><input required type="date" value={form.firstDueOn} onChange={(event) => setForm({ ...form, firstDueOn: event.target.value })} /></label>
        </>}
        <div className="full">{formError && <p className="form-error" role="alert">{formError}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar registro'}</button></div>
      </form>
    </Modal>}
  </div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading"><header><h2 id="modal-heading">{title}</h2><button className="icon-button" aria-label="Fechar" onClick={onClose}><X size={20} /></button></header>{children}</section></div>;
}

function GoalsPage() {
  const queryClient = useQueryClient();
  const goalsQuery = useQuery({ queryKey: ['goals'], queryFn: api.goals });
  const [modal, setModal] = useState<'create' | 'contribute' | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [form, setForm] = useState({ name: '', targetAmount: '', deadline: '', amount: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const goals = goalsQuery.data ?? [];
  const totalSaved = goals.reduce((sum, goal) => sum + Number(goal.current_amount), 0);
  const totalTarget = goals.reduce((sum, goal) => sum + Number(goal.target_amount), 0);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      if (modal === 'create') {
        await api.createGoal({
          name: form.name.trim(),
          targetAmount: normalizeMoneyInput(form.targetAmount),
          ...(form.deadline ? { deadline: form.deadline } : {}),
        });
      } else if (selectedGoal) {
        await api.contributeToGoal(selectedGoal.id, normalizeMoneyInput(form.amount), dateKeyInSaoPaulo());
      }
      setModal(null);
      setSelectedGoal(null);
      setForm({ name: '', targetAmount: '', deadline: '', amount: '' });
      await queryClient.invalidateQueries({ queryKey: ['goals'] });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível salvar a meta.');
    } finally { setSaving(false); }
  }

  return <div className="page">
    <PageTitle title="Metas financeiras" description="Defina objetivos e acompanhe os aportes do núcleo familiar." action={<button className="button button-primary" onClick={() => { setError(''); setModal('create'); }}><Plus size={17} />Nova meta</button>} />
    <div className="goal-summary">
      <MetricCard title="Total acumulado" value={totalSaved} icon={Flag} tone="blue" loading={goalsQuery.isLoading} />
      <MetricCard title="Total desejado" value={totalTarget} icon={CircleDollarSign} tone="gold" loading={goalsQuery.isLoading} />
      <MetricCard title="Metas ativas" value={goals.filter((goal) => goal.status === 'active').length} icon={Activity} tone="blue" loading={goalsQuery.isLoading} />
      <MetricCard title="Concluídas" value={goals.filter((goal) => goal.status === 'completed').length} icon={Check} tone="gold" loading={goalsQuery.isLoading} />
    </div>
    <Panel className="table-panel">
      <div className="panel-heading"><div><h2>Suas metas</h2><p>O progresso é atualizado com cada aporte registrado.</p></div></div>
      {goalsQuery.isLoading || goalsQuery.isError || !goals.length ? <StatePanel loading={goalsQuery.isLoading} error={goalsQuery.error} empty={!goalsQuery.isLoading && !goalsQuery.isError} retry={() => void goalsQuery.refetch()} /> : (
        <div className="goal-list">{goals.map((goal) => {
          const progress = Math.min(100, Math.max(0, Number(goal.target_amount) > 0 ? Number(goal.current_amount) / Number(goal.target_amount) * 100 : 0));
          return <article className="goal-card" key={goal.id}>
            <div className="goal-card-heading"><div><h3>{goal.name}</h3><span className={`status-badge ${goal.status === 'completed' ? 'confirmed' : 'planned'}`}>{goal.status === 'completed' ? 'Concluída' : 'Em andamento'}</span></div>
              {goal.status !== 'completed' && <button className="button button-secondary" onClick={() => { setSelectedGoal(goal); setForm({ name: '', targetAmount: '', deadline: '', amount: '' }); setError(''); setModal('contribute'); }}>Registrar aporte</button>}
            </div>
            <div className="goal-values"><strong><Money value={goal.current_amount} /></strong><span>de <Money value={goal.target_amount} /></span><b>{progress.toFixed(1).replace('.', ',')}%</b></div>
            <div className="goal-progress"><i style={{ width: `${progress}%` }} /></div>
            <small>{goal.deadline ? `Prazo: ${formatDate(goal.deadline)}` : 'Sem prazo definido'}</small>
          </article>;
        })}</div>
      )}
    </Panel>
    {modal && <Modal title={modal === 'create' ? 'Criar meta' : `Aporte · ${selectedGoal?.name ?? ''}`} onClose={() => setModal(null)}>
      <form className="form-grid" onSubmit={(event) => void submit(event)}>
        {modal === 'create' ? <>
          <label className="form-field full"><span>Nome da meta</span><input required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="form-field"><span>Valor desejado</span><CurrencyInput required value={form.targetAmount} onChange={(targetAmount) => setForm({ ...form, targetAmount })} /></label>
          <label className="form-field"><span>Prazo (opcional)</span><input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
        </> : <label className="form-field full"><span>Valor do aporte</span><CurrencyInput required value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></label>}
        <div className="full">{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : modal === 'create' ? 'Criar meta' : 'Registrar aporte'}</button></div>
      </form>
    </Modal>}
  </div>;
}

function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['subscriptions'], queryFn: api.subscriptions });
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', amount: '', periodicity: 'monthly', nextChargeOn: dateKeyInSaoPaulo() });
  const subscriptions = query.data ?? [];
  const active = subscriptions.filter((item) => item.status === 'active');
  const monthlyTotal = active.reduce((sum, item) => {
    const amount = Number(item.amount);
    return sum + (item.periodicity === 'weekly' ? amount * 52 / 12 : item.periodicity === 'yearly' ? amount / 12 : amount);
  }, 0);

  async function createSubscription(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await api.createSubscription({
        name: form.name.trim(),
        amount: normalizeMoneyInput(form.amount),
        periodicity: form.periodicity as 'weekly' | 'monthly' | 'yearly',
        nextChargeOn: form.nextChargeOn,
      });
      setModal(false);
      setForm({ name: '', amount: '', periodicity: 'monthly', nextChargeOn: dateKeyInSaoPaulo() });
      await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível cadastrar a assinatura.');
    } finally { setSaving(false); }
  }

  async function toggleSubscription(subscription: Subscription) {
    setUpdatingId(subscription.id); setError('');
    try {
      await api.updateSubscription(subscription.id, subscription.status === 'active' ? 'paused' : 'active');
      await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Não foi possível atualizar a assinatura.');
    } finally { setUpdatingId(''); }
  }

  return <div className="page">
    <PageTitle title="Assinaturas" description="Serviços contratados e cobranças projetadas nos lançamentos." action={<button className="button button-primary" onClick={() => { setError(''); setModal(true); }}><Plus size={17} />Nova assinatura</button>} />
    <div className="goal-summary">
      <MetricCard title="Estimativa mensal" value={monthlyTotal} icon={CircleDollarSign} tone="blue" loading={query.isLoading} />
      <MetricCard title="Ativas" value={active.length} icon={Check} tone="gold" loading={query.isLoading} />
      <MetricCard title="Pausadas" value={subscriptions.filter((item) => item.status === 'paused').length} icon={Pause} tone="blue" loading={query.isLoading} />
    </div>
    <Panel className="table-panel">
      {error && <p className="form-error inline-error" role="alert">{error}</p>}
      {query.isLoading || query.isError || !subscriptions.length ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Serviço</th><th>Periodicidade</th><th>Próxima cobrança</th><th>Status</th><th>Valor</th><th>Ações</th></tr></thead><tbody>
          {subscriptions.map((subscription) => <tr key={subscription.id}>
            <td><span className="transaction-type"><CircleDollarSign size={15} /></span><strong>{subscription.name}</strong></td>
            <td>{subscription.periodicity === 'weekly' ? 'Semanal' : subscription.periodicity === 'yearly' ? 'Anual' : 'Mensal'}</td>
            <td>{formatDate(subscription.next_charge_on)}</td>
            <td><span className={`status-badge ${subscription.status === 'active' ? 'confirmed' : 'planned'}`}>{subscription.status === 'active' ? 'Ativa' : subscription.status === 'paused' ? 'Pausada' : 'Cancelada'}</span></td>
            <td><Money value={subscription.amount} /></td>
            <td>{subscription.status !== 'cancelled' && <button className="button button-secondary compact-button" disabled={updatingId === subscription.id} onClick={() => void toggleSubscription(subscription)}>{updatingId === subscription.id ? 'Salvando…' : subscription.status === 'active' ? <><Pause size={14} />Pausar</> : <><Play size={14} />Retomar</>}</button>}</td>
          </tr>)}
        </tbody></table></div>
      )}
    </Panel>
    {modal && <Modal title="Nova assinatura" onClose={() => setModal(false)}><form className="form-grid" onSubmit={(event) => void createSubscription(event)}>
      <label className="form-field full"><span>Nome do serviço</span><input required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field"><span>Valor por cobrança</span><CurrencyInput required value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></label>
      <label className="form-field"><span>Periodicidade</span><select value={form.periodicity} onChange={(event) => setForm({ ...form, periodicity: event.target.value })}><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label>
      <label className="form-field"><span>Próxima cobrança</span><input required type="date" value={form.nextChargeOn} onChange={(event) => setForm({ ...form, nextChargeOn: event.target.value })} /></label>
      <div className="full">{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar assinatura'}</button></div>
    </form></Modal>}
  </div>;
}

function RecurrencesPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['recurring'], queryFn: api.recurring });
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', kind: 'income', amount: '', businessDayNumber: '5', startsOn: dateKeyInSaoPaulo() });
  const recurrences = query.data ?? [];

  async function createRecurrence(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await api.createRecurring({
        name: form.name.trim(),
        kind: form.kind as 'income' | 'expense',
        amount: normalizeMoneyInput(form.amount),
        businessDayNumber: Number(form.businessDayNumber),
        startsOn: form.startsOn,
      });
      setModal(false);
      setForm({ name: '', kind: 'income', amount: '', businessDayNumber: '5', startsOn: dateKeyInSaoPaulo() });
      await queryClient.invalidateQueries({ queryKey: ['recurring'] });
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível criar a recorrência.');
    } finally { setSaving(false); }
  }

  async function toggleRecurrence(recurrence: Recurring) {
    setUpdatingId(recurrence.id); setError('');
    try {
      await api.updateRecurring(recurrence.id, recurrence.status === 'active' ? 'paused' : 'active');
      await queryClient.invalidateQueries({ queryKey: ['recurring'] });
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Não foi possível alterar a recorrência.');
    } finally { setUpdatingId(''); }
  }

  return <div className="page">
    <PageTitle title="Recorrências" description="Previsões mensais no dia útil escolhido, com confirmação manual." action={<button className="button button-primary" onClick={() => { setError(''); setModal(true); }}><Plus size={17} />Nova recorrência</button>} />
    {error && <p className="form-error inline-error" role="alert">{error}</p>}
    <Panel className="table-panel">
      {query.isLoading || query.isError || !recurrences.length ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Descrição</th><th>Tipo</th><th>Valor mensal</th><th>Dia útil</th><th>Início</th><th>Status</th><th>Ação</th></tr></thead><tbody>
          {recurrences.map((recurrence) => <tr key={recurrence.id}>
            <td><span className={`transaction-type ${recurrence.kind}`}><Repeat2 size={15} /></span><strong>{recurrence.name}</strong></td>
            <td>{recurrence.kind === 'income' ? 'Receita' : 'Despesa'}</td>
            <td><Money value={recurrence.amount} /></td>
            <td>{recurrence.business_day_number}º dia útil</td>
            <td>{formatDate(recurrence.starts_on)}</td>
            <td><span className={`status-badge ${recurrence.status === 'active' ? 'confirmed' : 'planned'}`}>{recurrence.status === 'active' ? 'Ativa' : 'Pausada'}</span></td>
            <td><button className="button button-secondary compact-button" disabled={updatingId === recurrence.id} onClick={() => void toggleRecurrence(recurrence)}>{updatingId === recurrence.id ? 'Salvando…' : recurrence.status === 'active' ? <><Pause size={14} />Pausar</> : <><Play size={14} />Retomar</>}</button></td>
          </tr>)}
        </tbody></table></div>
      )}
    </Panel>
    <Panel><div className="dependency-notice"><CalendarClock size={20} /><div><strong>Como funcionam as previsões</strong><p>O dia útil considera segunda a sexta-feira e os feriados nacionais, estaduais e municipais do Rio de Janeiro. Uma previsão só entra no saldo depois que for confirmada em Lançamentos.</p></div></div></Panel>
    {modal && <Modal title="Nova recorrência" onClose={() => setModal(false)}><form className="form-grid" onSubmit={(event) => void createRecurrence(event)}>
      <label className="form-field full"><span>Descrição</span><input required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field"><span>Tipo</span><select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}><option value="income">Receita</option><option value="expense">Despesa</option></select></label>
      <label className="form-field"><span>Valor mensal</span><CurrencyInput required value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></label>
      <label className="form-field"><span>Dia útil do mês</span><select value={form.businessDayNumber} onChange={(event) => setForm({ ...form, businessDayNumber: event.target.value })}>{[1, 2, 3, 4, 5].map((day) => <option value={day} key={day}>{day}º dia útil</option>)}</select></label>
      <label className="form-field"><span>Data inicial</span><input required type="date" value={form.startsOn} onChange={(event) => setForm({ ...form, startsOn: event.target.value })} /></label>
      <div className="full">{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Criar recorrência'}</button></div>
    </form></Modal>}
  </div>;
}

function PlanningPage() {
  const [horizon, setHorizon] = useState(3);
  const currentMonth = monthKeyInSaoPaulo();
  const query = useQuery({
    queryKey: ['forecast', currentMonth, horizon],
    queryFn: async () => {
      const monthKeys = Array.from({ length: horizon }, (_, index) => shiftMonth(currentMonth, index));
      const [balance, entriesByMonth] = await Promise.all([
        api.balance(),
        Promise.all(monthKeys.map((month) => api.transactions(month))),
      ]);
      const today = dateKeyInSaoPaulo();
      let projectedBalance = Number(balance.confirmed_balance);
      return entriesByMonth.map((entries, index) => {
        const upcoming = entries.filter((entry) =>
          entry.status === 'planned' && (entry.due_on ?? entry.occurred_on).slice(0, 10) >= today,
        );
        const income = upcoming
          .filter((entry) => entry.kind === 'income')
          .reduce((total, entry) => total + Number(entry.amount), 0);
        const expenses = upcoming
          .filter((entry) => entry.kind === 'expense')
          .reduce((total, entry) => total + Number(entry.amount), 0);
        projectedBalance += income - expenses;
        return { month: monthKeys[index], income, expenses, projectedBalance, entries: upcoming };
      });
    },
  });
  return <div className="page">
    <PageTitle title="Previsão" description="Projeção do saldo com lançamentos, parcelas, assinaturas e recorrências pendentes." />
    <Panel><div className="forecast-toolbar"><label className="form-field"><span>Período da previsão</span><select value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}><option value={3}>Próximos 3 meses</option><option value={6}>Próximos 6 meses</option><option value={12}>Próximos 12 meses</option></select></label></div>
      {query.isLoading || query.isError ? <StatePanel loading={query.isLoading} error={query.error} retry={() => void query.refetch()} /> : (
        <div className="forecast-list">{query.data?.map((month) => <article className="forecast-card" key={month.month}>
          <div className="forecast-card-heading"><h2>{formatMonth(month.month)}</h2><span>{month.entries.length} compromisso{month.entries.length === 1 ? '' : 's'}</span></div>
          <div className="forecast-values"><div><small>Receitas previstas</small><strong className="income"><Money value={month.income} /></strong></div><div><small>Despesas previstas</small><strong className="expense"><Money value={month.expenses} /></strong></div><div><small>Saldo projetado</small><strong><Money value={month.projectedBalance} /></strong></div></div>
          {month.entries.length > 0 && <ul className="forecast-entries">{month.entries.map((entry) => <li key={`${entry.entry_type}:${entry.id}`}><span className={`transaction-type ${entry.kind}`}><ArrowDownLeft size={14} /></span><span className="forecast-entry-name">{entry.description}{entry.installment_number && entry.installments_count ? <small>Parcela {entry.installment_number}/{entry.installments_count}</small> : <small>{entry.entry_type === 'subscription' ? 'Assinatura' : entry.entry_type === 'recurrence' ? 'Recorrência' : entry.card_name ?? entry.category_name ?? 'Lançamento'}</small>}</span><span className="forecast-entry-date">{formatDate(entry.due_on ?? entry.occurred_on)}</span><strong className={entry.kind}><Money value={entry.amount} /></strong></li>)}</ul>}
        </article>)}</div>
      )}
    </Panel>
    <Panel><div className="dependency-notice"><CalendarDays size={20} /><div><strong>Como ler esta previsão</strong><p>O saldo inicial é o saldo confirmado atual. Apenas compromissos pendentes com vencimento hoje ou no futuro entram na projeção; itens já pagos/confirmados não são somados novamente.</p></div></div></Panel>
  </div>;
}

function CalendarPage() {
  const [month, setMonth] = useState(monthKeyInSaoPaulo);
  const [selectedDate, setSelectedDate] = useState(dateKeyInSaoPaulo);
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', startsOn: dateKeyInSaoPaulo(), description: '' });
  const queryClient = useQueryClient();
  const entriesQuery = useQuery({ queryKey: ['transactions', month], queryFn: () => api.transactions(month) });
  const eventsQuery = useQuery({ queryKey: ['calendar'], queryFn: api.calendar });
  type CalendarItem = { id: string; date: string; title: string; kind?: 'income' | 'expense'; status?: string; amount?: string; type: string; description?: string | null };
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1, 12)).getUTCDay();
  const transactionEvents: CalendarItem[] = (entriesQuery.data ?? []).map((entry) => ({
    id: `${entry.entry_type}:${entry.id}`,
    date: (entry.due_on ?? entry.occurred_on).slice(0, 10),
    title: entry.description,
    kind: entry.kind,
    status: entry.status,
    amount: entry.amount,
    type: entry.entry_type,
  }));
  const reminderEvents: CalendarItem[] = (eventsQuery.data ?? [])
    .filter((event) => event.starts_on.slice(0, 7) === month)
    .map((event) => ({
      id: `event:${event.id}`,
      date: event.starts_on.slice(0, 10),
      title: event.title,
      description: event.description,
      type: 'reminder',
    }));
  const calendarEvents = [...transactionEvents, ...reminderEvents];
  const selectedEvents = calendarEvents.filter((event) => event.date === selectedDate);
  const selectedUpcoming = selectedEvents.filter((event) => 'status' in event && event.status === 'planned');
  const dayIncome = selectedUpcoming.filter((event) => 'kind' in event && event.kind === 'income')
    .reduce((total, event) => total + Number(event.amount ?? 0), 0);
  const dayExpenses = selectedUpcoming.filter((event) => 'kind' in event && event.kind === 'expense')
    .reduce((total, event) => total + Number(event.amount ?? 0), 0);

  async function createReminder(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createCalendarEvent({ title: form.title, eventType: 'reminder', startsOn: form.startsOn, description: form.description || undefined });
      await queryClient.invalidateQueries({ queryKey: ['calendar'] });
      setMonth(form.startsOn.slice(0, 7));
      setSelectedDate(form.startsOn);
      setModal(false);
      setForm({ title: '', startsOn: dateKeyInSaoPaulo(), description: '' });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o lembrete.');
    } finally { setSaving(false); }
  }

  return <div className="page">
    <PageTitle title="Calendário" description="Lançamentos financeiros e lembretes do núcleo familiar." action={<button className="button button-primary" onClick={() => setModal(true)}><Plus size={16} />Novo lembrete</button>} />
    <div className="calendar-layout">
      <Panel className="calendar-panel">
        <div className="calendar-toolbar"><button className="button button-secondary compact-button" onClick={() => { const today = dateKeyInSaoPaulo(); setMonth(today.slice(0, 7)); setSelectedDate(today); }}>Hoje</button><div className="period-toolbar"><button className="icon-button" aria-label="Mês anterior" onClick={() => { const next = shiftMonth(month, -1); setMonth(next); setSelectedDate(`${next}-01`); }}><ChevronLeft size={18} /></button><strong>{formatMonth(month)}</strong><button className="icon-button" aria-label="Próximo mês" onClick={() => { const next = shiftMonth(month, 1); setMonth(next); setSelectedDate(`${next}-01`); }}><ChevronRight size={18} /></button></div></div>
        {entriesQuery.isError || eventsQuery.isError ? <StatePanel loading={false} error={entriesQuery.error ?? eventsQuery.error} retry={() => { void entriesQuery.refetch(); void eventsQuery.refetch(); }} /> : (
          <>
            <div className="calendar-grid calendar-weekdays">{['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => <span key={day}>{day}</span>)}</div>
            <div className="calendar-grid">{Array.from({ length: firstWeekday }, (_, index) => <span className="calendar-empty" key={`empty-${index}`} />)}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const date = `${month}-${String(day).padStart(2, '0')}`;
                const dayEvents = calendarEvents.filter((item) => item.date === date);
                const hasPending = dayEvents.some((item) => 'status' in item && item.status === 'planned');
                return <button className={`calendar-day${selectedDate === date ? ' selected' : ''}${date === dateKeyInSaoPaulo() ? ' today' : ''}`} key={date} onClick={() => setSelectedDate(date)} aria-label={`${day} de ${formatMonth(month)}${dayEvents.length ? `, ${dayEvents.length} eventos` : ''}`}>
                  <span>{day}</span>{dayEvents.length > 0 && <i className={hasPending ? 'has-pending' : ''} aria-hidden="true" />}
                </button>;
              })}
            </div>
          </>
        )}
      </Panel>
      <Panel className="calendar-details">
        <div className="panel-heading"><div><h2>{formatDate(selectedDate)}</h2><p>{selectedEvents.length} compromisso{selectedEvents.length === 1 ? '' : 's'} nesta data</p></div></div>
        <div className="calendar-day-totals"><div><small>Receitas pendentes</small><strong className="income"><Money value={dayIncome} /></strong></div><div><small>Despesas pendentes</small><strong className="expense"><Money value={dayExpenses} /></strong></div></div>
        {!selectedEvents.length ? <div className="state-panel"><CalendarDays size={24} /><strong>Nenhum compromisso neste dia</strong><span>Parcelas, assinaturas, recorrências e lançamentos aparecem aqui.</span></div> : <ul className="calendar-event-list">{selectedEvents.map((event) => <li key={event.id}><span className={`transaction-type ${'kind' in event ? event.kind : ''}`}>{'kind' in event ? <ArrowDownLeft size={15} /> : <CalendarDays size={15} />}</span><div><strong>{event.title}</strong><small>{'status' in event ? `${event.type === 'subscription' ? 'Assinatura' : event.type === 'recurrence' ? 'Recorrência' : event.type === 'card_installment' ? 'Parcela' : event.type === 'invoice_payment' ? 'Fatura' : 'Lançamento'} · ${event.status === 'planned' ? 'Pendente' : event.status === 'confirmed' || event.status === 'paid' ? 'Pago/recebido' : 'Previsto'}` : event.description ?? 'Lembrete'}</small></div>{'amount' in event && <Money value={event.amount} />}</li>)}</ul>}
      </Panel>
    </div>
    {(entriesQuery.isLoading || eventsQuery.isLoading) && <Panel><StatePanel loading /></Panel>}
    {modal && <Modal title="Novo lembrete" onClose={() => setModal(false)}><form className="form-grid" onSubmit={(event) => void createReminder(event)}><label className="form-field full"><span>Título</span><input required maxLength={255} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="form-field"><span>Data</span><input required type="date" value={form.startsOn} onChange={(event) => setForm({ ...form, startsOn: event.target.value })} /></label><label className="form-field full"><span>Descrição</span><input maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><div className="full">{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar lembrete'}</button></div></form></Modal>}
  </div>;
}

function FinancialHealthPage() {
  const overviewQuery = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  const healthQuery = useQuery({ queryKey: ['health'], queryFn: api.financialHealth });
  const overview = overviewQuery.data;
  const netFlow = Number(overview?.confirmedIncome ?? 0) - Number(overview?.confirmedExpenses ?? 0);
  const score = healthQuery.data?.total_score ?? healthQuery.data?.totalScore ?? null;
  const indicatorRows = [
    ['Capacidade de poupança', healthQuery.data?.savings_capacity ?? healthQuery.data?.savingsCapacity],
    ['Comprometimento da renda', healthQuery.data?.income_commitment ?? healthQuery.data?.incomeCommitment],
    ['Reserva de emergência', healthQuery.data?.emergency_reserve ?? healthQuery.data?.emergencyReserve],
    ['Organização do orçamento', healthQuery.data?.budget_organization ?? healthQuery.data?.budgetOrganization],
    ['Exposição a dívidas', healthQuery.data?.debt_exposure ?? healthQuery.data?.debtExposure],
  ].filter((item): item is [string, string | number] => item[1] !== null && item[1] !== undefined);
  const failedQuery = overviewQuery.isError || healthQuery.isError;
  return <div className="page">
    <PageTitle title="Saúde financeira" description="Indicadores transparentes baseados nos dados do seu núcleo." />
    {overviewQuery.isLoading || healthQuery.isLoading || failedQuery ? <Panel><StatePanel loading={overviewQuery.isLoading || healthQuery.isLoading} error={overviewQuery.error ?? healthQuery.error} retry={() => { void overviewQuery.refetch(); void healthQuery.refetch(); }} /></Panel> : <>
      <Panel><div className="health-overview"><div className="metric-icon blue"><HeartPulse size={20} /></div><div><h2>{score === null ? 'Visão financeira sem nota estimada' : `Pontuação registrada: ${score}/100`}</h2><p>{score === null ? 'A API ainda não calcula uma pontuação consolidada. Para não exibir um diagnóstico inventado, mostramos abaixo os valores reais do seu período.' : `Pontuação armazenada para ${healthQuery.data?.period_start ? formatDate(healthQuery.data.period_start) : 'período não informado'}${healthQuery.data?.period_end ? ` a ${formatDate(healthQuery.data.period_end)}` : ''}.`}</p></div></div></Panel>
      <div className="wealth-summary health-metrics">
        <Panel className="metric-panel"><span className="metric-icon blue"><ArrowDownLeft size={18} /></span><span className="metric-label">Receitas confirmadas neste mês</span><strong className="income"><Money value={overview?.confirmedIncome} /></strong><small>Movimentações reais do mês atual</small></Panel>
        <Panel className="metric-panel"><span className="metric-icon gold"><ArrowDownLeft size={18} /></span><span className="metric-label">Despesas confirmadas neste mês</span><strong className="expense"><Money value={overview?.confirmedExpenses} /></strong><small>Sem duplicar pagamentos de fatura</small></Panel>
        <Panel className="metric-panel"><span className="metric-icon blue"><Activity size={18} /></span><span className="metric-label">Resultado mensal</span><strong className={netFlow >= 0 ? 'income' : 'expense'}><Money value={netFlow} signed /></strong><small>{netFlow >= 0 ? 'Receitas superam despesas confirmadas' : 'Despesas superam receitas confirmadas'}</small></Panel>
        <Panel className="metric-panel"><span className="metric-icon blue"><Wallet size={18} /></span><span className="metric-label">Saldo confirmado</span><strong><Money value={overview?.confirmedBalance} /></strong><small>Não representa necessariamente reserva de emergência</small></Panel>
      </div>
      <Panel><div className="panel-heading"><div><h2>Indicadores registrados</h2><p>As notas só aparecem quando fornecidas pela API.</p></div></div>{indicatorRows.length ? <div className="table-scroll"><table><thead><tr><th>Indicador</th><th>Valor armazenado</th></tr></thead><tbody>{indicatorRows.map(([label, value]) => <tr key={label}><td>{label}</td><td>{value}/100</td></tr>)}</tbody></table></div> : <div className="dependency-notice"><Shield size={20} /><div><strong>Nenhum diagnóstico calculado ainda</strong><p>Os dados financeiros estão disponíveis, mas ainda não existe uma metodologia de pontuação habilitada. Nenhuma nota ou recomendação foi presumida.</p></div></div>}</Panel>
    </>}
  </div>;
}

function AnalyticsPage() {
  const [period, setPeriod] = useState(6);
  const query = useQuery({ queryKey: ['cashflow', period], queryFn: () => api.cashflow(period) });
  const rows = query.data ?? [];
  const totals = rows.reduce((result, month) => ({
    income: result.income + Number(month.confirmed_income),
    expenses: result.expenses + Number(month.confirmed_expenses),
    planned: result.planned + Number(month.planned_commitments),
  }), { income: 0, expenses: 0, planned: 0 });
  const maxFlow = Math.max(1, ...rows.flatMap((month) => [Number(month.confirmed_income), Number(month.confirmed_expenses)]));
  return <div className="page">
    <PageTitle title="Análises" description="Compare receitas, despesas e compromissos do período." action={<label className="period-select"><span>Período</span><select value={period} onChange={(event) => setPeriod(Number(event.target.value))}><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option></select></label>} />
    {query.isLoading || query.isError ? <Panel><StatePanel loading={query.isLoading} error={query.error} retry={() => void query.refetch()} /></Panel> : <>
      <div className="wealth-summary analysis-metrics">
        <Panel className="metric-panel"><span className="metric-label">Receitas confirmadas</span><strong className="income"><Money value={totals.income} /></strong><small>Total no período selecionado</small></Panel>
        <Panel className="metric-panel"><span className="metric-label">Despesas confirmadas</span><strong className="expense"><Money value={totals.expenses} /></strong><small>Pagamentos sem duplicidade</small></Panel>
        <Panel className="metric-panel"><span className="metric-label">Resultado confirmado</span><strong className={totals.income >= totals.expenses ? 'income' : 'expense'}><Money value={totals.income - totals.expenses} signed /></strong><small>Receitas menos despesas</small></Panel>
        <Panel className="metric-panel"><span className="metric-label">Compromissos planejados</span><strong><Money value={totals.planned} /></strong><small>Somatório dos valores planejados no período</small></Panel>
      </div>
      <Panel><div className="panel-heading"><div><h2>Evolução mensal</h2><p>Valores confirmados por mês, em reais.</p></div><div className="chart-legend"><span className="income">Receitas</span><span className="expense">Despesas</span></div></div>{rows.length ? <div className="analysis-chart">{rows.map((month) => {
        const income = Number(month.confirmed_income);
        const expenses = Number(month.confirmed_expenses);
        return <div className="analysis-month" key={month.month} title={`${formatMonth(month.month)} — Receitas: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(income)}; despesas: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(expenses)}`}><div className="analysis-bars"><i className="analysis-income-bar" style={{ height: `${income / maxFlow * 100}%` }} /><i className="analysis-expense-bar" style={{ height: `${expenses / maxFlow * 100}%` }} /></div><span>{formatMonth(month.month).slice(0, 3)}</span></div>;
      })}</div> : <div className="state-panel"><strong>Sem movimentações neste período</strong></div>}</Panel>
      <Panel className="table-panel"><div className="table-scroll"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th><th>Planejado</th><th>Saldo final</th></tr></thead><tbody>{rows.map((month) => {
        const result = Number(month.confirmed_income) - Number(month.confirmed_expenses);
        return <tr key={month.month}><td><strong>{formatMonth(month.month)}</strong></td><td className="income"><Money value={month.confirmed_income} /></td><td className="expense"><Money value={month.confirmed_expenses} /></td><td className={result >= 0 ? 'income' : 'expense'}><Money value={result} signed /></td><td><Money value={month.planned_commitments} /></td><td><Money value={month.closing_balance} /></td></tr>;
      })}</tbody></table></div></Panel>
    </>}
  </div>;
}

function InstallmentsPage() {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(monthKeyInSaoPaulo);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const query = useQuery({ queryKey: ['transactions', month], queryFn: () => api.transactions(month) });
  const rows = (query.data ?? []).filter((row) => row.installment_group_id && row.installment_number);
  const groups = [...new Map(rows.map((row) => [row.installment_group_id, row])).values()];

  async function share(row: MonthlyEntry) {
    if (!row.installment_group_id) return;
    setBusyId(row.id); setError('');
    try {
      const sourceType = row.source_type === 'card' ? 'card' : row.source_type === 'asset_installment' ? 'asset' : 'custom';
      const schedule = await api.installmentSchedule(sourceType, row.installment_group_id);
      const message = [`${schedule.name}:`, '', ...schedule.installments.map((item) =>
        `Parcela ${item.installment_number}/${item.installments_count} (${formatDate(item.due_on)}) - ${item.status === 'paid' ? 'Pago' : 'Pendente'}`)].join('\n');
      const method = await shareOrCopyText(message);
      if (method === 'copied') setError('Resumo copiado. Cole-o na conversa do WhatsApp.');
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      setError(shareError instanceof Error ? shareError.message : 'Não foi possível compartilhar as parcelas.');
    } finally { setBusyId(''); }
  }

  async function confirm(row: MonthlyEntry) {
    setBusyId(row.id); setError('');
    try {
      await api.confirmTransaction(row.id);
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Não foi possível confirmar a parcela.');
    } finally { setBusyId(''); }
  }

  const label = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' }).format(new Date(`${month}-01T12:00:00Z`));
  return <div className="page">
    <PageTitle title="Parcelamentos" description="Acompanhe as parcelas previstas para cada mês e compartilhe o cronograma." />
    <Panel className="table-panel">
      <div className="period-toolbar"><button className="icon-button" aria-label="Mês anterior" onClick={() => setMonth((value) => shiftMonth(value, -1))}><ChevronLeft size={18} /></button><strong>{label}</strong><button className="icon-button" aria-label="Próximo mês" onClick={() => setMonth((value) => shiftMonth(value, 1))}><ChevronRight size={18} /></button></div>
      {error && <p className="form-error inline-error" role="alert">{error}</p>}
      {query.isLoading || query.isError || !groups.length ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Descrição</th><th>Parcela</th><th>Vencimento</th><th>Status</th><th>Valor</th><th>Ações</th></tr></thead><tbody>
          {rows.map((row) => <tr key={`${row.entry_type}:${row.id}`}><td><span className="transaction-type"><Repeat2 size={15} /></span><strong>{row.description}<small className="transaction-subtitle">{row.card_name ?? row.category_name ?? (row.source_type === 'asset_installment' ? 'Patrimônio' : 'Parcelamento')}</small></strong></td><td>{row.installment_number}/{row.installments_count}</td><td>{formatDate(row.due_on ?? row.occurred_on)}</td><td><span className={`status-badge ${row.status === 'planned' ? 'planned' : 'confirmed'}`}>{row.status === 'planned' ? 'Pendente' : 'Pago'}</span></td><td><Money value={row.amount} /></td><td><div className="row-actions">
            {row.status === 'planned' && (row.source_type === 'asset_installment' || row.source_type === 'installment_plan') && <button className="text-button" disabled={busyId === row.id} onClick={() => void confirm(row)}><Check size={14} />Marcar pago</button>}
            <button className="icon-button" title="Compartilhar cronograma" aria-label="Compartilhar cronograma" disabled={busyId === row.id} onClick={() => void share(row)}><Share2 size={16} /></button>
          </div></td></tr>)}
        </tbody></table></div>
      )}
      <div className="module-footer">O calendário completo de cada série também pode ser compartilhado em Lançamentos.</div>
    </Panel>
  </div>;
}

function FamilySettingsPage() {
  const { familyId, affiliateFamily } = useAuth();
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function createInvite() {
    setLoading(true); setError(''); setNotice('');
    try { setInvite(await api.createFamilyInvitation()); }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Não foi possível criar o convite.'); }
    finally { setLoading(false); }
  }
  async function copyInvite() {
    if (!invite) return;
    try {
      const method = await shareOrCopyText(invite.code);
      setNotice(method === 'copied' ? 'Código copiado para a área de transferência.' : 'Convite aberto para compartilhamento.');
    } catch {
      setError('Não foi possível copiar. Selecione e copie o código manualmente.');
    }
  }
  async function shareInvite() {
    if (!invite) return;
    try {
      const method = await shareOrCopyText(`Use este código para entrar no meu Núcleo Familiar Patrimonium: ${invite.code}`, 'Convite Patrimonium');
      if (method !== 'shared') setNotice(method === 'copied' ? 'Convite copiado para a área de transferência.' : 'WhatsApp aberto para compartilhar o convite.');
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      setError(shareError instanceof Error ? shareError.message : 'Não foi possível compartilhar o convite.');
    }
  }
  async function joinFamily(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError(''); setNotice('');
    try {
      await affiliateFamily(code.trim());
      setCode('');
      setInvite(null);
      setNotice('Conta vinculada ao Núcleo Familiar. A sincronização em tempo real foi atualizada.');
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : 'Não foi possível vincular a conta.');
    } finally { setLoading(false); }
  }
  return <div className="page">
    <PageTitle title="Núcleo Familiar" description="Convide uma pessoa e acompanhe os dados compartilhados em tempo real." />
    {error && <p className="form-error inline-error" role="alert">{error}</p>}
    {notice && <p className="success-message" role="status">{notice}</p>}
    <Panel><div className="family-panel"><div className="family-panel-copy"><div className="metric-icon blue"><Shield size={19} /></div><div><h2>Seu espaço familiar</h2><p>ID <code>{familyId ?? '—'}</code></p><small>Contas no núcleo familiar: até 2. Convites expiram em 24 horas e podem ser usados uma única vez.</small></div></div>
      <button className="button button-primary" disabled={loading} onClick={() => void createInvite()}><Plus size={16} />{loading ? 'Gerando…' : 'Criar convite'}</button>
      {invite && <div className="invitation-card"><div><small>Código de convite</small><strong>{invite.code}</strong><small>Expira em {formatDateTime(invite.expiresAt)}</small></div><div className="page-actions"><button className="button button-secondary" onClick={() => void copyInvite()}>Copiar</button><button className="button button-primary" onClick={() => void shareInvite()}>Compartilhar</button></div></div>}
    </div></Panel>
    <Panel><div className="family-panel"><div><h2>Entrar em outro núcleo</h2><p>Use o código recebido para vincular uma conta pessoal sem dados financeiros.</p></div><form className="family-join-form" onSubmit={(event) => void joinFamily(event)}><label className="form-field"><span>Código do convite</span><input required minLength={20} maxLength={64} autoCapitalize="none" value={code} onChange={(event) => setCode(event.target.value)} /></label><button className="button button-secondary" disabled={loading}>{loading ? 'Vinculando…' : 'Vincular conta'}</button></form></div></Panel>
  </div>;
}

function ReportsPage() {
  const [period, setPeriod] = useState(12);
  const query = useQuery({ queryKey: ['cashflow', period], queryFn: () => api.cashflow(period) });
  function downloadCsv() {
    if (!query.data?.length) return;
    const header = ['Mês', 'Receitas confirmadas', 'Despesas confirmadas', 'Compromissos planejados', 'Saldo no fechamento'];
    const rows = query.data.map((row) => [row.month.slice(0, 7), row.confirmed_income, row.confirmed_expenses, row.planned_commitments, row.closing_balance]);
    const csv = [header, ...rows].map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `patrimonium-relatorio-${period}-meses-${monthKeyInSaoPaulo()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return <div className="page">
    <PageTitle title="Relatórios" description="Consulte e exporte os resultados financeiros do período selecionado." action={<div className="page-actions"><label className="period-select"><span>Período</span><select value={period} onChange={(event) => setPeriod(Number(event.target.value))}><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option></select></label><button className="button button-primary" disabled={!query.data?.length} onClick={downloadCsv}><FileBarChart2 size={16} />Baixar CSV</button></div>} />
    <Panel className="table-panel">
      {query.isLoading || query.isError || !query.data?.length ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Planejado</th><th>Saldo de fechamento</th></tr></thead><tbody>{query.data.map((row) => <tr key={row.month}><td><strong>{formatDate(`${row.month.slice(0, 7)}-01`)}</strong></td><td><Money value={row.confirmed_income} /></td><td><Money value={row.confirmed_expenses} /></td><td><Money value={row.planned_commitments} /></td><td><Money value={row.closing_balance} /></td></tr>)}</tbody></table></div>
      )}
    </Panel>
  </div>;
}

type ModuleData = Transaction[] | LedgerEntry[] | CreditCardRecord[] | Goal[] | Asset[] | Investment[] | Debt[] | Subscription[] | Recurring[] | CalendarEvent[] | Invoice[] | Wealth[] | Overview[] | FinancialHealth[];
interface ModuleConfig { title: string; description: string; queryKey?: string; load?: () => Promise<ModuleData>; unavailable?: string; fields?: { name: string; label: string; type?: string }[]; create?: (form: Record<string, string>) => Promise<unknown>; columns?: { key: string; label: string; format?: (value: unknown) => React.ReactNode }[] }

const moduleConfigs: Record<string, ModuleConfig> = {
  '/meu-saldo': { title: 'Meu Saldo', description: 'Saldo consolidado e histórico de movimentações.', queryKey: 'balance', load: async () => api.ledger(), columns: [{ key: 'description', label: 'Descrição' }, { key: 'kind', label: 'Movimento' }, { key: 'amount_delta', label: 'Variação', format: (value) => <Money value={String(value)} /> }, { key: 'balance_after', label: 'Saldo após', format: (value) => <Money value={String(value)} /> }] },
};

function ModulePage({ path }: { path: string }) {
  const config = moduleConfigs[path];
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [config.queryKey ?? path], queryFn: config.load ?? (() => Promise.resolve([])), enabled: !!config.load });
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<Record<string, string>>({});
  if (config.unavailable) return <div className="page"><PageTitle title={config.title} description={config.description} /><Panel><div className="dependency-notice"><Shield size={20} /><div><strong>Integração pendente</strong><p>{config.unavailable}</p></div></div></Panel></div>;
  const rows: Record<string, unknown>[] = (query.data ?? []).map(toRecord);
  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!config.create) return;
    setSaving(true); setFormError('');
    try {
      await config.create(form);
      await queryClient.invalidateQueries({ queryKey: [config.queryKey] });
      setModal(false); setForm({});
    } catch (error) { setFormError(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };
  return <div className="page">
    <PageTitle title={config.title} description={config.description} action={config.create ? <button className="button button-primary" onClick={() => setModal(true)}><Plus size={17} />Novo registro</button> : undefined} />
    <Panel className="table-panel">
      {query.isLoading || query.isError || !rows.length ? <StatePanel loading={query.isLoading} error={query.error} empty={!query.isLoading && !query.isError} retry={() => void query.refetch()} /> : (
        <div className="table-scroll"><table><thead><tr>{config.columns?.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={String(row.id ?? index)}>{config.columns?.map((column) => <td key={column.key}>{column.format ? column.format(row[column.key]) : String(row[column.key] ?? '—')}</td>)}</tr>)}</tbody></table></div>
      )}
    </Panel>
    {modal && config.fields && <Modal title={`Novo registro • ${config.title}`} onClose={() => setModal(false)}><form className="form-grid" onSubmit={(event) => void onSubmit(event)}>
      {config.fields.map((field) => <label key={field.name} className="form-field"><span>{field.label}</span>{field.type === 'select' ? <select required value={form[field.name] ?? ''} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}><option value="" disabled>Selecione</option>{selectOptions(field.name).map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select> : <input required={field.name !== 'description'} type={field.type ?? 'text'} value={form[field.name] ?? ''} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} />}</label>)}
      <div className="full">{formError && <p className="form-error">{formError}</p>}<button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button></div>
    </form></Modal>}
  </div>;
}

function toRecord(value: object): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) record[key] = item;
  return record;
}

function selectOptions(name: string) {
  if (name === 'kind') return [{ value: 'income', label: 'Receita' }, { value: 'expense', label: 'Despesa' }];
  if (name === 'periodicity') return [{ value: 'weekly', label: 'Semanal' }, { value: 'monthly', label: 'Mensal' }, { value: 'yearly', label: 'Anual' }];
  if (name === 'eventType') return [{ value: 'reminder', label: 'Lembrete' }, { value: 'due', label: 'Vencimento' }, { value: 'commitment', label: 'Compromisso' }];
  return [];
}

function LoginPage({ register = false }: { register?: boolean }) {
  const { signIn, signUp, user, restoreError } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  useEffect(() => { if (user) navigate('/inicio', { replace: true }); }, [user, navigate]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setLoading(true);
    try {
      if (register) {
        if (form.password !== form.confirm) throw new Error('As senhas não coincidem.');
        await signUp(form.name, form.email, form.password);
      } else {
        await signIn(form.email, form.password);
      }
      navigate('/inicio', { replace: true });
    } catch (submitError) { setError(submitError instanceof Error ? submitError.message : 'Não foi possível autenticar.'); }
    finally { setLoading(false); }
  }
  return <div className="auth-page">
    <aside className="auth-brand"><div className="brand-row"><div className="brand-mark"><Shield size={22} /><span /></div><div className="brand-copy"><strong>Patrimonium</strong><small>Núcleo Familiar</small></div></div><div className="auth-message"><span className="eyebrow">Uso pessoal exclusivo • 2 contas</span><h1>Seu patrimônio,<br />sob controle.</h1><p>Acesso direto e seguro para a gestão financeira da sua casa.</p></div><small>Ambiente privado familiar • Claro, Escuro e Automático</small></aside>
    <main className="auth-form-area"><div className="auth-top"><ThemeControl /></div><div className="auth-form-wrap"><h2>{register ? 'Criar conta' : 'Entrar no Patrimonium'}</h2><p>{register ? 'Cadastre uma das duas contas do núcleo familiar.' : 'Informe seu e-mail e senha para continuar.'}</p>{!register && restoreError && <p className="form-error" role="status">{restoreError}</p>}<form className="auth-card" onSubmit={(event) => void submit(event)}>
      {register && <label className="form-field"><span>Nome completo</span><input autoComplete="name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>}
      <label className="form-field"><span>E-mail</span><input type="email" autoComplete="username" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
      <label className="form-field"><span>Senha</span><input type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
      {register && <><label className="form-field"><span>Confirmar senha</span><input type="password" autoComplete="new-password" required value={form.confirm} onChange={(event) => setForm({ ...form, confirm: event.target.value })} /></label><p className="auth-note">A conta será criada em um espaço pessoal. Para entrar em um Núcleo Familiar, use o código de convite depois, em Mais → Configurações.</p></>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary auth-submit" disabled={loading}>{loading ? 'Aguarde…' : register ? 'Criar conta' : 'Entrar'}</button>
      <p className="auth-note">A sessão pode ser restaurada neste navegador por até 7 dias sem renovação. Faça logout em dispositivos compartilhados.</p>
    </form><p className="auth-switch">{register ? 'Já tem uma conta?' : 'Ainda não cadastrou uma das duas contas?'} <a href={register ? '/entrar' : '/cadastro'}>{register ? 'Entrar' : 'Criar conta'}</a></p></div><small className="auth-foot">Patrimonium • Acesso privado</small></main>
  </div>;
}

function ThemeControl() {
  const [theme, setTheme] = useState<ThemeMode>(() => (localStorage.getItem('patrimonium-theme') as ThemeMode) || 'automatic');
  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = theme === 'dark' || (theme === 'automatic' && preference.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    applyTheme();
    localStorage.setItem('patrimonium-theme', theme);
    if (theme === 'automatic') preference.addEventListener('change', applyTheme);
    return () => preference.removeEventListener('change', applyTheme);
  }, [theme]);
  return <label className="theme-select"><span className="sr-only">Tema</span>{theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}<select aria-label="Tema" value={theme} onChange={(event) => setTheme(event.target.value as ThemeMode)}><option value="automatic">Automático</option><option value="light">Claro</option><option value="dark">Escuro</option></select><ChevronDown size={14} /></label>;
}

function RealtimeSync() {
  const queryClient = useQueryClient();
  const { familyId, user } = useAuth();
  const [connection, setConnection] = useState<{
    userId: string;
    familyId: string;
    connected: boolean;
    error: string;
  } | null>(null);
  useEffect(() => {
    const token = getAccessToken();
    if (!token || !familyId || !user) return;
    const socket: Socket = io(import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || 'https://patrimonium-api.vercel.app', {
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ['websocket', 'polling'],
    });
    const invalidate = () => void queryClient.invalidateQueries();
    const onConnect = () => setConnection({ userId: user.id, familyId, connected: true, error: '' });
    const onDisconnect = () => setConnection({ userId: user.id, familyId, connected: false, error: '' });
    const onError = (error: Error) => {
      setConnection({ userId: user.id, familyId, connected: false, error: error.message });
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onError);
    socket.on('family.updated', invalidate);
    return () => { socket.disconnect(); };
  }, [queryClient, familyId, user]);
  const currentConnection = connection && connection.userId === user?.id && connection.familyId === familyId
    ? connection
    : null;
  const connected = currentConnection?.connected ?? false;
  const connectionError = currentConnection?.error ?? '';
  return <span className={`realtime-indicator ${connected ? 'connected' : 'disconnected'}`} title={connectionError || undefined} aria-live="polite">
    <i />{connected ? 'Sincronizado' : 'Sem tempo real'}
  </span>;
}

function RoutedApp() {
  const { user } = useAuth();
  return <BrowserRouter><Routes>
    <Route path="/entrar" element={<LoginPage />} />
    <Route path="/cadastro" element={<LoginPage register />} />
    <Route element={<ProtectedRoute />}>
    <Route element={<AppLayout />}>
      <Route index element={<Navigate to="/inicio" replace />} /><Route path="/inicio" element={<DashboardPage />} />
      <Route path="/transacoes" element={<TransactionsPage />} />
      <Route path="cartoes" element={<CreditCardsPage />} /><Route path="patrimonio" element={<WealthPage />} />
      <Route path="planejamento" element={<PlanningPage />} />
      <Route path="calendario" element={<CalendarPage />} />
      <Route path="parcelamentos" element={<InstallmentsPage />} />
      <Route path="assinaturas" element={<SubscriptionsPage />} />
      <Route path="recorrencias" element={<RecurrencesPage />} />
      <Route path="metas" element={<GoalsPage />} />
      <Route path="relatorios" element={<ReportsPage />} />
      <Route path="saude-financeira" element={<FinancialHealthPage />} />
      <Route path="analises" element={<AnalyticsPage />} />
      <Route path="configuracoes" element={<FamilySettingsPage />} />
      {Object.keys(moduleConfigs).map((path) => <Route key={path} path={path.slice(1)} element={<ModulePage path={path} />} />)}
    </Route></Route>
    <Route path="*" element={<Navigate to={user ? '/inicio' : '/entrar'} replace />} />
  </Routes></BrowserRouter>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><RoutedApp /></AuthProvider></QueryClientProvider>;
}
