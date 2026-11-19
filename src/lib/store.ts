export type UserRole = 'customer' | 'provider' | 'admin';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  identifier: string; // normalized phone or email
}

export interface StoredUser {
  id: string;
  name: string;
  identifier: string;
  createdAt: string;
}

const USERS_KEY = 'sc_users';
const ADMIN_KEY = 'sc_admin_identifier';
const SESSION_KEY = 'sc_session';
const CHALLANS_KEY = 'sc_challans';
const COUNTER_KEY = 'sc_counter';

// ── Stored users (name registry, no role stored — role chosen per session) ──

export const getStoredUsers = (): StoredUser[] => {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); } catch { return []; }
};

export const findStoredUser = (identifier: string): StoredUser | null =>
  getStoredUsers().find(u => u.identifier === normalize(identifier)) ?? null;

export const saveStoredUser = (u: StoredUser) => {
  const all = getStoredUsers().filter(x => x.identifier !== u.identifier);
  localStorage.setItem(USERS_KEY, JSON.stringify([...all, u]));
};

// ── Admin slot (only one admin allowed) ──

export const getAdminIdentifier = (): string | null => localStorage.getItem(ADMIN_KEY);
export const claimAdmin = (identifier: string) => localStorage.setItem(ADMIN_KEY, normalize(identifier));
export const isAdminSlotTaken = () => !!localStorage.getItem(ADMIN_KEY);
export const isAdminIdentifier = (identifier: string) =>
  localStorage.getItem(ADMIN_KEY) === normalize(identifier);

// ── Session ──

export const getSession = (): User | null => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
};
export const setSession = (u: User) => localStorage.setItem(SESSION_KEY, JSON.stringify(u));
export const clearSession = () => localStorage.removeItem(SESSION_KEY);

// ── Challans ──

export type ChallanStatus =
  | 'DRAFT'
  | 'AWAITING_CONFIRMATION'
  | 'ACTIVE'
  | 'UNDER_RESOLUTION'
  | 'OVERDUE'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CLOSED';

export interface ChallanEvent {
  timestamp: string;
  actor: string;
  action: string;
  note?: string;
}

export interface Challan {
  id: string;
  title: string;
  category: string;
  description: string;
  amount: number;
  currency: string;
  creatorId: string;
  creatorName: string;
  creatorIdentifier: string; // phone/email of creator
  responderName: string;
  responderIdentifier: string; // phone/email of the provider — links them to this challan
  status: ChallanStatus;
  deadline: string;
  evidence: string[];
  events: ChallanEvent[];
  createdAt: string;
  updatedAt: string;
}

export const getChallans = (): Challan[] => {
  try { return JSON.parse(localStorage.getItem(CHALLANS_KEY) || '[]'); } catch { return []; }
};
export const saveChallans = (list: Challan[]) =>
  localStorage.setItem(CHALLANS_KEY, JSON.stringify(list));

export const getChallan = (id: string) => getChallans().find(c => c.id === id) ?? null;

export const saveChallan = (c: Challan) => {
  const all = getChallans();
  const i = all.findIndex(x => x.id === c.id);
  if (i >= 0) all[i] = c; else all.push(c);
  saveChallans(all);
};

/** Filter challans visible to a given user based on their role. */
export const getVisibleChallans = (user: User): Challan[] => {
  const all = getChallans();
  if (user.role === 'admin') return all;
  if (user.role === 'customer') return all.filter(c => c.creatorIdentifier === user.identifier);
  if (user.role === 'provider') return all.filter(c => c.responderIdentifier === user.identifier);
  return [];
};

export const generateId = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const n = parseInt(localStorage.getItem(COUNTER_KEY) || '0') + 1;
  localStorage.setItem(COUNTER_KEY, String(n));
  return `SAC-${y}-${m}${day}-${String(n).padStart(3, '0')}`;
};

export const pushEvent = (c: Challan, actor: string, action: string, note?: string): Challan => ({
  ...c,
  events: [...c.events, { timestamp: new Date().toISOString(), actor, action, note }],
  updatedAt: new Date().toISOString(),
});

export const checkOverdue = (c: Challan): Challan => {
  if (!['ACTIVE', 'UNDER_RESOLUTION'].includes(c.status)) return c;
  if (new Date() > new Date(c.deadline)) return { ...c, status: 'OVERDUE', updatedAt: new Date().toISOString() };
  return c;
};

// ── Helpers ──

export function normalize(identifier: string) {
  return identifier.trim().toLowerCase();
}

export function isEmail(v: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
export function isPhone(v: string) { return /^[6-9]\d{9}$/.test(v.replace(/\s/g, '')); }

export const STATUS_LABELS: Record<ChallanStatus, string> = {
  DRAFT: 'Draft',
  AWAITING_CONFIRMATION: 'Awaiting Confirmation',
  ACTIVE: 'Active',
  UNDER_RESOLUTION: 'Under Resolution',
  OVERDUE: 'Overdue',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const STATUS_COLORS: Record<ChallanStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-600 border-gray-200',
  AWAITING_CONFIRMATION: 'bg-blue-50 text-blue-700 border-blue-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UNDER_RESOLUTION: 'bg-amber-50 text-amber-700 border-amber-200',
  OVERDUE: 'bg-red-50 text-red-700 border-red-200',
  ESCALATED: 'bg-orange-50 text-orange-700 border-orange-200',
  RESOLVED: 'bg-teal-50 text-teal-700 border-teal-200',
  CLOSED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export const CATEGORIES = [
  'Payment Failure',
  'Refund Dispute',
  'Service Not Delivered',
  'Delivery Issue',
  'Subscription Problem',
  'Repair Service',
  'Other',
];
