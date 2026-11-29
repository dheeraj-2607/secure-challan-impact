export type CaseRole = 'customer' | 'provider';
export type AccountPermission = 'admin' | 'reviewer';

export interface User {
  id: string;
  name: string;
  email: string;
  identifier: string;
  permissions: AccountPermission[];
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  identifier: string;
  password: string;
  permissions: AccountPermission[];
  createdAt: string;
}

const USERS_KEY = 'sc_users';
const ADMIN_KEY = 'sc_admin_identifier';
const SESSION_KEY = 'sc_session';
const CHALLANS_KEY = 'sc_challans';

export const getStoredUsers = (): StoredUser[] => {
  try {
    const admin = localStorage.getItem(ADMIN_KEY);
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]').map((u: Partial<StoredUser> & { identifier?: string }) => {
      const email = normalize(u.email || u.identifier || '');
      return {
        id: u.id || `user_${Date.now()}`,
        name: u.name || '',
        email,
        identifier: email,
        password: u.password || '',
        permissions: u.permissions || (admin === email ? ['admin'] : []),
        createdAt: u.createdAt || new Date().toISOString(),
      } as StoredUser;
    });
  } catch { return []; }
};

export const findStoredUser = (email: string): StoredUser | null =>
  getStoredUsers().find(u => u.email === normalize(email)) ?? null;

export const saveStoredUser = (u: StoredUser) => {
  const all = getStoredUsers().filter(x => x.email !== u.email);
  localStorage.setItem(USERS_KEY, JSON.stringify([...all, u]));
};

const toUser = (u: StoredUser): User => ({
  id: u.id,
  name: u.name,
  email: u.email,
  identifier: u.email,
  permissions: u.permissions,
});

type AuthResult = { ok: true; user: User } | { ok: false; error: string };

export const createAccount = (name: string, email: string, password: string): AuthResult => {
  const cleanName = name.trim();
  const cleanEmail = normalize(email);
  if (cleanName.split(/\s+/).length < 2) return { ok: false, error: 'Enter your full name' };
  if (!isEmail(cleanEmail)) return { ok: false, error: 'Enter a valid email address' };
  if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters' };
  if (findStoredUser(cleanEmail)) return { ok: false, error: 'An account with this email already exists' };
  const stored: StoredUser = {
    id: `user_${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    identifier: cleanEmail,
    password,
    permissions: [],
    createdAt: new Date().toISOString(),
  };
  saveStoredUser(stored);
  return { ok: true, user: toUser(stored) };
};

export const authenticateUser = (email: string, password: string): AuthResult => {
  const stored = findStoredUser(email);
  if (!stored || !stored.password || stored.password !== password) {
    return { ok: false, error: 'Incorrect email or password' };
  }
  return { ok: true, user: toUser(stored) };
};

export const resetPassword = (email: string, password: string): { ok: true } | { ok: false; error: string } => {
  const stored = findStoredUser(email);
  if (!stored) return { ok: false, error: 'No account was found for this email' };
  if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters' };
  saveStoredUser({ ...stored, password });
  return { ok: true };
};

export const updateUserPermissions = (email: string, permissions: AccountPermission[]) => {
  const stored = findStoredUser(email);
  if (stored) saveStoredUser({ ...stored, permissions });
};

// ── Session ──

export const getSession = (): User | null => {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as User | null;
    if (!session?.email || !Array.isArray(session.permissions)) return null;
    return session;
  } catch { return null; }
};
export const setSession = (u: User) => localStorage.setItem(SESSION_KEY, JSON.stringify(u));
export const clearSession = () => localStorage.removeItem(SESSION_KEY);

// ── Challans ──

export type ChallanStatus =
  | "DRAFT"
  | "AWAITING_CONFIRMATION"
  | "CHANGE_REQUESTED"
  | "ACTIVE"
  | "UNDER_RESOLUTION"
  | "OVERDUE"
  | "ESCALATED"
  | "RESOLVED"
  | "CLOSED"
  | "DECLINED";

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
  terms?: string;
  amount: number;
  currency: string;
  creatorId: string;
  creatorName: string;
  creatorIdentifier: string; // phone/email of creator
  creatorRole: CaseRole;
  responderName: string;
  responderIdentifier: string;
  responderRole: CaseRole;
  accessId: string;
  invitationExpiresAt: string;
  invitationAccessIdentifier?: string;
  status: ChallanStatus;
  deadline: string;
  evidence: string[];
  events: ChallanEvent[];
  createdAt: string;
  updatedAt: string;
  providerResponseMessage?: string;
}

export const getChallans = (): Challan[] => {
  try {
    const challans = JSON.parse(localStorage.getItem(CHALLANS_KEY) || '[]') as Challan[];
    const used = new Set(challans.map(c => c.accessId).filter(Boolean));
    let changed = false;
    const migrated = challans.map(c => {
      if (c.accessId) return c;
      changed = true;
      const accessId = createAccessToken(used);
      used.add(accessId);
      return { ...c, accessId };
    });
    if (changed) localStorage.setItem(CHALLANS_KEY, JSON.stringify(migrated));
    return migrated;
  } catch { return []; }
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

export const getVisibleChallans = (user: User): Challan[] => {
  const all = getChallans();
  if (user.permissions.some(p => p === 'admin' || p === 'reviewer')) return all;
  return all.filter(c => {
    if (c.creatorIdentifier === user.email) return true;
    if (c.responderIdentifier !== user.email) return false;
    if (!c.invitationExpiresAt) return true; // Legacy challans predate guarded invitations.
    if (!['AWAITING_CONFIRMATION', 'CHANGE_REQUESTED'].includes(c.status)) return true;
    return c.invitationAccessIdentifier === user.email;
  });
};

export const getUserCaseRole = (c: Challan, user: User): CaseRole | null => {
  if (c.creatorIdentifier === user.email) return c.creatorRole || 'customer';
  if (c.responderIdentifier === user.email) return c.responderRole || 'provider';
  return null;
};

export const canAccessChallan = (c: Challan, user: User): boolean => {
  if (user.permissions.some(p => p === 'admin' || p === 'reviewer')) return true;
  if (c.creatorIdentifier === user.email) return true;
  if (c.responderIdentifier !== user.email) return false;
  if (!c.invitationExpiresAt) return true;
  if (!['AWAITING_CONFIRMATION', 'CHANGE_REQUESTED'].includes(c.status)) return true;
  return c.invitationAccessIdentifier === user.email;
};

export type ClaimInvitationResult =
  | { ok: true; challan: Challan }
  | { ok: false; error: string };

export const claimInvitation = (id: string, user: User): ClaimInvitationResult => {
  const cleanId = id.trim().toUpperCase();
  const challan = getChallans().find(c => c.accessId === cleanId);
  if (!challan) return { ok: false, error: 'Invalid Access ID. Check the 5-character ID and try again.' };
  if (
    challan.invitationExpiresAt &&
    new Date(challan.invitationExpiresAt).getTime() < Date.now() &&
    ['AWAITING_CONFIRMATION', 'CHANGE_REQUESTED'].includes(challan.status)
  ) {
    return { ok: false, error: 'This Access ID has expired. Ask the customer to create a new invitation.' };
  }
  if (challan.responderIdentifier !== user.email) {
    return { ok: false, error: 'This invitation is not authorized for your account.' };
  }
  const updated = {
    ...challan,
    invitationAccessIdentifier: user.email,
    updatedAt: new Date().toISOString(),
  };
  saveChallan(updated);
  return { ok: true, challan: updated };
};

export const generateId = (): string => {
  let id = '';
  do {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    id = `SAC-${token.slice(0, 8)}-${token.slice(8, 16)}-${token.slice(16)}`;
  } while (getChallan(id));
  return id;
};

const ACCESS_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createAccessToken(used: Set<string>): string {
  let token = '';
  do {
    const bytes = new Uint8Array(5);
    crypto.getRandomValues(bytes);
    token = Array.from(bytes, byte => ACCESS_CHARACTERS[byte % ACCESS_CHARACTERS.length]).join('');
  } while (used.has(token));
  return token;
}

export const generateAccessId = (): string => {
  const used = new Set(getChallans().map(c => c.accessId).filter(Boolean));
  return createAccessToken(used);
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
  CHANGE_REQUESTED: 'Changes Requested',
  ACTIVE: 'Active',
  UNDER_RESOLUTION: 'Under Resolution',
  OVERDUE: 'Overdue',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  DECLINED: 'Declined',
};

export const STATUS_COLORS: Record<ChallanStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-600 border-gray-200',
  AWAITING_CONFIRMATION: 'bg-blue-50 text-blue-700 border-blue-200',
  CHANGE_REQUESTED: 'bg-violet-50 text-violet-700 border-violet-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UNDER_RESOLUTION: 'bg-amber-50 text-amber-700 border-amber-200',
  OVERDUE: 'bg-red-50 text-red-700 border-red-200',
  ESCALATED: 'bg-orange-50 text-orange-700 border-orange-200',
  RESOLVED: 'bg-teal-50 text-teal-700 border-teal-200',
  CLOSED: 'bg-slate-100 text-slate-500 border-slate-200',
  DECLINED: "bg-red-50 text-red-700 border-red-200",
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
