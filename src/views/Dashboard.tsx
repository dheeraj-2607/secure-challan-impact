import { useState, useEffect } from 'react';
import {
  getVisibleChallans, getUserCaseRole, claimInvitation, checkOverdue, saveChallan,
  type Challan, type ChallanStatus, type User,
  STATUS_LABELS, STATUS_COLORS,
} from '../lib/store';

interface Props {
  user: User;
  onView: (id: string) => void;
  onCreate: () => void;
  onAdmin: () => void;
  onLogout: () => void;
  refreshKey: number;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  const h = Math.floor(diff / 3600000);
  const m = Math.floor(diff / 60000);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  return `${m}m ago`;
}

function deadlineLabel(deadline: string, status: ChallanStatus) {
  if (['RESOLVED', 'CLOSED', 'DRAFT'].includes(status)) return null;
  const now = new Date();
  const due = new Date(deadline);
  const diff = due.getTime() - now.getTime();
  if (diff < 0) return { text: 'Overdue', cls: 'text-red-600' };
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  if (d === 0) return { text: `${h}h left`, cls: h < 6 ? 'text-red-500' : 'text-amber-600' };
  return { text: `${d}d ${h}h left`, cls: d < 2 ? 'text-amber-600' : 'text-slate-500' };
}

const ALL_STATUSES: ChallanStatus[] = [
  'DRAFT', 'AWAITING_CONFIRMATION', 'CHANGE_REQUESTED', 'ACTIVE', 'UNDER_RESOLUTION',
  'OVERDUE', 'ESCALATED', 'RESOLVED', 'CLOSED',
];

export default function Dashboard({ user, onView, onCreate, onAdmin, onLogout, refreshKey }: Props) {
  const [challans, setChallans] = useState<Challan[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<ChallanStatus | 'ALL'>('ALL');
  const [showIdEntry, setShowIdEntry] = useState(false);
  const [challanId, setChallanId] = useState('');
  const [idError, setIdError] = useState('');

  useEffect(() => {
    const all = getVisibleChallans(user).map(c => {
      const updated = checkOverdue(c);
      if (updated.status !== c.status) saveChallan(updated);
      return updated;
    });
    setChallans(all);
  }, [refreshKey, user]);

  const filtered = challans.filter(c => {
    const matchSearch = !search ||
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.id.toLowerCase().includes(search.toLowerCase()) ||
      c.creatorName.toLowerCase().includes(search.toLowerCase()) ||
      c.responderName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || c.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: challans.length,
    active: challans.filter(c => c.status === 'ACTIVE').length,
    overdue: challans.filter(c => c.status === 'OVERDUE').length,
    resolved: challans.filter(c => ['RESOLVED', 'CLOSED'].includes(c.status)).length,
  };
  const isAdmin = user.permissions.includes('admin');
  const isReviewer = user.permissions.includes('reviewer');

  const retrieveChallan = () => {
    setIdError('');
    const result = claimInvitation(challanId, user);
    if (!result.ok) {
      setIdError(result.error);
      return;
    }
    setChallanId('');
    setShowIdEntry(false);
    onView(result.challan.id);
  };

  return (
    <div className="min-h-full bg-slate-50 flex flex-col">
      {/* Nav */}
      <header className="bg-[#1e3a5f] text-white px-4 py-3 flex items-center gap-4">
        <div className="flex items-center gap-2 flex-1">
          <div className="w-7 h-7 bg-white/10 rounded flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <span className="font-semibold font-display text-sm">SecureChallan</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-blue-200">{user.name}</span>
            {(isAdmin || isReviewer) && (
              <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-amber-400/20 text-amber-300">
                {isAdmin ? 'Admin' : 'Reviewer'}
              </span>
            )}
          </div>
          {isAdmin && (
            <button onClick={onAdmin} className="text-xs bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded transition-colors">
              Admin
            </button>
          )}
          <button onClick={onLogout} className="text-xs text-blue-200 hover:text-white transition-colors">
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-5">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Total Cases', value: stats.total, color: 'text-slate-700' },
            { label: 'Active', value: stats.active, color: 'text-emerald-600' },
            { label: 'Overdue', value: stats.overdue, color: 'text-red-600' },
            { label: 'Resolved', value: stats.resolved, color: 'text-teal-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-lg border border-slate-200 p-4">
              <div className={`text-2xl font-bold font-display ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by title, ID, or party name..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent bg-white"
            />
          </div>
          <button
              onClick={() => { setShowIdEntry(v => !v); setIdError(''); }}
              className="flex items-center justify-center gap-2 px-4 py-2 border border-slate-300 bg-white hover:border-[#1e3a5f] text-slate-700 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              Enter Access ID
          </button>
          <button
              onClick={onCreate}
              className="flex items-center gap-2 px-4 py-2 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New Challan
          </button>
        </div>

        {showIdEntry && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="text-sm font-semibold text-slate-800">Retrieve a challan invitation</div>
            <p className="text-xs text-slate-500 mt-1 mb-3">Enter the 5-character Access ID shared by the customer. Only invitations addressed to your account can be opened.</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                autoFocus
                type="text"
                maxLength={5}
                value={challanId}
                onChange={e => { setChallanId(e.target.value.toUpperCase()); setIdError(''); }}
                onKeyDown={e => e.key === 'Enter' && retrieveChallan()}
                placeholder="e.g. K7M2Q"
                className={`flex-1 px-3 py-2.5 rounded-lg border font-mono tracking-widest uppercase text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent ${idError ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
              />
              <button onClick={retrieveChallan} className="px-4 py-2.5 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-medium rounded-lg transition-colors">
                Retrieve
              </button>
            </div>
            {idError && <p className="text-xs text-red-600 mt-2">{idError}</p>}
          </div>
        )}

        {/* Status filter tabs */}
        <div className="flex gap-1.5 flex-wrap">
          {(['ALL', ...ALL_STATUSES] as const).map(s => {
            const count = s === 'ALL' ? challans.length : challans.filter(c => c.status === s).length;
            if (s !== 'ALL' && count === 0) return null;
            return (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  filterStatus === s
                    ? 'bg-[#1e3a5f] text-white border-[#1e3a5f]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {s === 'ALL' ? 'All' : STATUS_LABELS[s]} ({count})
              </button>
            );
          })}
        </div>

        {/* Challan list */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            {challans.length === 0 ? (
              <>
                <div className="text-slate-500 text-sm font-medium mb-1">No challans yet</div>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Create a challan or accept an invitation sent to your account email.
                </p>
                <button onClick={onCreate} className="mt-4 text-sm text-[#1e3a5f] hover:underline font-medium">
                  Create your first challan
                </button>
              </>
            ) : (
              <div className="text-slate-400 text-sm">No results match your search or filter</div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(c => {
              const dl = deadlineLabel(c.deadline, c.status);
              return (
                <button
                  key={c.id}
                  onClick={() => onView(c.id)}
                  className="w-full bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-[#1e3a5f] hover:shadow-sm transition-all group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs text-slate-400">SAC ID: {c.id}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${STATUS_COLORS[c.status]}`}>
                          {STATUS_LABELS[c.status]}
                        </span>
                        {getUserCaseRole(c, user) && (
                          <span className="text-xs text-slate-500">
                            You: {getUserCaseRole(c, user) === 'customer' ? 'Customer' : 'Service Provider'}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-800 group-hover:text-[#1e3a5f] truncate">
                        {c.title}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                        <span>{c.creatorName}</span>
                        <span>→</span>
                        <span>{c.responderName}</span>
                        <span>·</span>
                        <span>{c.category}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-semibold text-slate-700">{c.currency}{c.amount.toLocaleString()}</div>
                      {dl && <div className={`text-xs font-medium ${dl.cls}`}>{dl.text}</div>}
                      <div className="text-xs text-slate-400 mt-0.5">{timeAgo(c.updatedAt)}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
