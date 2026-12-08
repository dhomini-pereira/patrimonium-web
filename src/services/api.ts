const API_URL = import.meta.env.VITE_API_URL || 'https://patrimonium-api.vercel.app';
const REFRESH_TOKEN_KEY = 'patrimonium-refresh-token';
let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
let refreshTokenLoaded = false;

export class ApiError extends Error {
  public status: number;
  public code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

function loadRefreshToken(): string | null {
  if (!refreshTokenLoaded) {
    refreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
    refreshTokenLoaded = true;
  }
  return refreshToken;
}

export function hasRefreshToken(): boolean {
  return Boolean(loadRefreshToken());
}

export function setTokens(session: { accessToken: string; refreshToken: string }) {
  window.localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  accessToken = session.accessToken;
  refreshToken = session.refreshToken;
  refreshTokenLoaded = true;
}

export function updateAccessToken(token: string) {
  accessToken = token;
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  refreshTokenLoaded = true;
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

async function renewSession(): Promise<boolean> {
  const currentRefreshToken = loadRefreshToken();
  if (!currentRefreshToken) return false;
  try {
    const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: currentRefreshToken }),
    });
    if (!response.ok) {
      clearTokens();
      return false;
    }
    const body: unknown = await response.json();
    const result = typeof body === 'object' && body !== null && 'data' in body
      ? body.data
      : body;
    if (typeof result !== 'object' || result === null || !('accessToken' in result) || !('refreshToken' in result)) {
      clearTokens();
      return false;
    }
    if (typeof result.accessToken !== 'string' || typeof result.refreshToken !== 'string') {
      clearTokens();
      return false;
    }
    setTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
    return true;
  } catch (error) {
    if (error instanceof TypeError) throw error;
    clearTokens();
    throw error;
  }
}

export async function restoreSession(): Promise<{ user: User; familyId: string } | null> {
  if (!hasRefreshToken()) return null;
  if (!await renewSession()) return null;
  return request<{ user: User; familyId: string }>('/api/v1/auth/me');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  let response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (response.status === 401 && loadRefreshToken()) {
    refreshPromise ??= renewSession();
    let renewed: boolean;
    try {
      renewed = await refreshPromise;
    } finally {
      refreshPromise = null;
    }
    if (!renewed) throw new ApiError(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre novamente.');
    headers.set('Authorization', `Bearer ${accessToken}`);
    response = await fetch(`${API_URL}${path}`, { ...init, headers });
  }
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = body as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(response.status, payload?.error?.code ?? 'REQUEST_ERROR', payload?.error?.message ?? 'Erro na requisição.');
  }
  const payload = body as { data?: T } | T;
  return typeof payload === 'object' && payload !== null && 'data' in payload
    ? (payload as { data: T }).data
    : payload as T;
}

export async function login(email: string, password: string): Promise<SessionResponse> {
  return request<SessionResponse>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export async function register(name: string, email: string, password: string, familyId?: string): Promise<SessionResponse> {
  return request<SessionResponse>('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password, familyId }) });
}

export const api = {
  me: () => request<{ user: User; familyId: string }>('/api/v1/auth/me'),
  logout: () => request<void>('/api/v1/auth/logout', { method: 'POST' }),
  balance: () => request<{ confirmed_balance: string; version: number }>('/api/v1/balance'),
  ledger: () => request<LedgerEntry[]>('/api/v1/balance/ledger'),
  overview: () => request<Overview>('/api/v1/analytics/overview'),
  cashflow: (months = 12) => request<CashflowMonth[]>(`/api/v1/analytics/cashflow?months=${months}`),
  transactions: (month?: string) => request<MonthlyEntry[]>(
    month ? `/api/v1/transactions?month=${encodeURIComponent(month)}` : '/api/v1/transactions',
  ),
  createTransaction: (data: CreateTransaction) => request<Transaction>('/api/v1/transactions', { method: 'POST', body: JSON.stringify(data) }),
  updateTransaction: (id: string, data: Partial<CreateTransaction>) =>
    request<Transaction>(`/api/v1/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTransaction: (id: string) =>
    request<void>(`/api/v1/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createInstallmentPlan: (data: { name: string; kind: 'income' | 'expense'; amount: string; count: number; firstDueOn: string }) =>
    request<{ id: string; name: string; count: number }>('/api/v1/installment-plans', { method: 'POST', body: JSON.stringify(data) }),
  installmentSchedule: (sourceType: 'card' | 'asset' | 'custom', sourceId: string) =>
    request<InstallmentSchedule>(`/api/v1/installment-plans/${sourceType}/${sourceId}`),
  confirmTransaction: (id: string) => request<Transaction>(`/api/v1/transactions/${id}/confirm`, { method: 'POST' }),
  confirmRecurrence: (id: string, occurredOn: string) =>
    request<{ id: string }>(`/api/v1/transaction-recurrences/${id}/confirm`, { method: 'POST', body: JSON.stringify({ occurredOn }) }),
  cards: () => request<CreditCardRecord[]>('/api/v1/credit-cards'),
  createCard: (data: CreateCard) => request<CreditCardRecord>('/api/v1/credit-cards', { method: 'POST', body: JSON.stringify(data) }),
  createCardPurchase: (cardId: string, data: { description: string; amount: string; purchaseDate: string; installments: number }) =>
    request<{ id: string }>(`/api/v1/credit-cards/${cardId}/purchases`, { method: 'POST', body: JSON.stringify(data) }),
  invoices: (cardId: string) => request<Invoice[]>(`/api/v1/credit-cards/${cardId}/invoices`),
  payInvoice: (invoiceId: string) => request<unknown>(`/api/v1/invoices/${invoiceId}/pay`, { method: 'POST', body: JSON.stringify({}) }),
  goals: () => request<Goal[]>('/api/v1/goals'),
  createGoal: (data: { name: string; targetAmount: string; deadline?: string }) => request<Goal>('/api/v1/goals', { method: 'POST', body: JSON.stringify(data) }),
  contributeToGoal: (id: string, amount: string, contributedOn: string) =>
    request<unknown>(`/api/v1/goals/${id}/contributions`, { method: 'POST', body: JSON.stringify({ amount, contributedOn }) }),
  assets: () => request<Asset[]>('/api/v1/assets'),
  createAsset: (data: { name: string; category: string; currentValue: string; acquisitionDate?: string; installmentPlan?: { amount: string; count: number; firstDueOn: string } }) =>
    request<Asset>('/api/v1/assets', { method: 'POST', body: JSON.stringify(data) }),
  investments: () => request<Investment[]>('/api/v1/investments'),
  createInvestment: (data: { name: string; institution?: string; kind: string; currentValue: string; contributionTotal?: string; startedOn?: string }) =>
    request<Investment>('/api/v1/investments', { method: 'POST', body: JSON.stringify(data) }),
  debts: () => request<Debt[]>('/api/v1/debt'),
  createDebt: (data: { name: string; kind: string; principalAmount: string; currentBalance: string; monthlyPayment?: string; dueDay?: number }) =>
    request<Debt>('/api/v1/debt', { method: 'POST', body: JSON.stringify(data) }),
  wealth: () => request<Wealth>('/api/v1/wealth'),
  subscriptions: () => request<Subscription[]>('/api/v1/subscriptions'),
  createSubscription: (data: { name: string; amount: string; periodicity: 'monthly' | 'yearly' | 'weekly'; nextChargeOn: string }) => request<Subscription>('/api/v1/subscriptions', { method: 'POST', body: JSON.stringify(data) }),
  updateSubscription: (id: string, status: 'active' | 'paused' | 'cancelled') =>
    request<Subscription>(`/api/v1/subscriptions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  recurring: () => request<Recurring[]>('/api/v1/transaction-recurrences'),
  createRecurring: (data: { kind: 'income' | 'expense'; name: string; amount: string; businessDayNumber: number; startsOn: string }) =>
    request<Recurring>('/api/v1/transaction-recurrences', { method: 'POST', body: JSON.stringify(data) }),
  updateRecurring: (id: string, status: 'active' | 'paused') =>
    request<Recurring>(`/api/v1/transaction-recurrences/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  calendar: () => request<CalendarEvent[]>('/api/v1/calendar'),
  createCalendarEvent: (data: { title: string; eventType: 'reminder' | 'due' | 'invoice' | 'installment' | 'subscription' | 'recurrence' | 'goal' | 'commitment'; startsOn: string; description?: string }) => request<CalendarEvent>('/api/v1/calendar/events', { method: 'POST', body: JSON.stringify(data) }),
  financialHealth: () => request<FinancialHealth>('/api/v1/financial-health'),
  marketQuotes: () => request<MarketQuote[]>('/api/v1/market-quotes'),
  createFamilyInvitation: () => request<{ code: string; expiresAt: string }>('/api/v1/family/invitations', { method: 'POST' }),
  affiliateWithFamily: (code: string) => request<{ familyId: string; accessToken: string }>('/api/v1/family/affiliations', { method: 'POST', body: JSON.stringify({ code }) }),
};

export interface User { id: string; name: string; email: string }
export interface SessionResponse { user: User; familyId: string; accessToken: string; refreshToken: string }
export interface LedgerEntry { id: string; kind: string; amount_delta: string; balance_after: string; description: string; occurred_at: string }
export interface Overview { confirmedBalance: string; confirmedIncome: string; confirmedExpenses: string; plannedCommitments: string }
export interface CashflowMonth {
  month: string;
  confirmed_income: string;
  confirmed_expenses: string;
  planned_commitments: string;
  planned_expenses: string;
  planned_income: string;
  upcoming_planned_income: string;
  upcoming_planned_expenses: string;
  closing_balance: string;
}
export interface Transaction { id: string; description: string; amount: string; kind: 'income' | 'expense'; status: 'planned' | 'confirmed' | 'cancelled'; occurred_on: string; category_name: string | null; affects_balance: boolean }
export interface MonthlyEntry {
  id: string;
  entry_type: 'transaction' | 'card_purchase' | 'card_installment' | 'invoice_payment' | 'subscription' | 'recurrence';
  description: string;
  amount: string;
  kind: 'income' | 'expense';
  status: 'planned' | 'confirmed' | 'paid' | 'anticipated';
  occurred_on: string;
  category_name: string | null;
  card_name: string | null;
  installment_number: number | null;
  installments_count: number | null;
  due_on: string | null;
  source_type: string;
  subscription_id: string | null;
  installment_group_id: string | null;
  recurrence_id: string | null;
}
export interface CreateTransaction { description: string; amount: string; kind: 'income' | 'expense'; status: 'planned' | 'confirmed'; occurredOn: string }
export interface InstallmentSchedule { name: string; installments: { installment_number: number; installments_count: number; due_on: string; status: 'paid' | 'pending' }[] }
export interface CreditCardRecord { id: string; name: string; credit_limit: string; used_amount: string; closing_day: number; due_day: number }
export interface CreateCard { name: string; creditLimit: string; closingDay: number; dueDay: number }
export interface Invoice { id: string; reference_month: string; status: string; total_amount: string; paid_amount: string; due_date: string }
export interface Goal { id: string; name: string; target_amount: string; current_amount: string; deadline: string | null; status: 'active' | 'completed' | 'cancelled' }
export interface Asset { id: string; name: string; category: string; current_value: string }
export interface Investment { id: string; name: string; current_value: string; kind: string; institution: string | null }
export interface Debt { id: string; name: string; current_balance: string; kind: string; status: string }
export interface Wealth { confirmedBalance: string; assets: string; investments: string; debts: string; netWorth: string }
export interface Subscription { id: string; name: string; amount: string; periodicity: string; next_charge_on: string; status: string }
export interface Recurring { id: string; name: string; amount: string; kind: 'income' | 'expense'; business_day_number: number; starts_on: string; status: 'active' | 'paused' }
export interface CalendarEvent { id: string; title: string; event_type: string; starts_on: string; description: string | null }
export interface FinancialHealth {
  total_score?: number | string | null;
  totalScore?: number | null;
  period_start?: string;
  period_end?: string;
  savings_capacity?: number | string | null;
  savingsCapacity?: number | string | null;
  income_commitment?: number | string | null;
  incomeCommitment?: number | string | null;
  emergency_reserve?: number | string | null;
  emergencyReserve?: number | string | null;
  budget_organization?: number | string | null;
  budgetOrganization?: number | string | null;
  debt_exposure?: number | string | null;
  debtExposure?: number | string | null;
}
export interface MarketQuote { symbol: string; name: string; price: number; changePercent24h: number | null; updatedAt: string | null }
