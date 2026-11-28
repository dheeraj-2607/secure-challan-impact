import { useState, useEffect } from 'react';
import {
  getChallans, saveChallans, checkOverdue, getStoredUsers, updateUserPermissions,
  type Challan, type ChallanStatus, type StoredUser, type User, type AccountPermission,
  STATUS_LABELS, STATUS_COLORS,
} from '../lib/store';

interface Props {
  user: User;
  onBack: () => void;
  onView: (id: string) => void;
}

export default function Admin({ user, onBack, onView }: Props) {
  const [challans, setChallans] = useState<Challan[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<ChallanStatus | 'ALL'>('ALL');
  const [users, setUsers] = useState<StoredUser[]>([]);

  useEffect(() => {
    const all = getChallans().map(c => {
      const updated = checkOverdue(c);
      return updated;
    });
    saveChallans(all);
    setChallans(all);
    setUsers(getStoredUsers());
  }, []);

  const clearAll = () => {
    if (!confirm('Clear all challan data? This cannot be undone.')) return;
    localStorage.removeItem('sc_challans');
    localStorage.removeItem('sc_counter');
    setChallans([]);
  };

  const togglePermission = (account: StoredUser, permission: AccountPermission) => {
    if (account.email === user.email && permission === 'admin') return;
    const permissions = account.permissions.includes(permission)
      ? account.permissions.filter(p => p !== permission)
      : [...account.permissions, permission];
    updateUserPermissions(account.email, permissions);
    setUsers(getStoredUsers());
  };

  const filtered = challans.filter(c => {
    const matchSearch = !search ||
      c.id.toLowerCase().includes(search.toLowerCase()) ||
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.creatorName.toLowerCase().includes(search.toLowerCase()) ||
      c.responderName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || c.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const statusCounts = challans.reduce((acc, c) => {
    acc[c.status] = (acc[c.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const statuses: ChallanStatus[] = [
    'DRAFT', 'AWAITING_CONFIRMATION', 'CHANGE_REQUESTED', 'ACTIVE', 'UNDER_RESOLUTION',
    'OVERDUE', 'ESCALATED', 'RESOLVED', 'CLOSED',
  ];

  return (
    <div className="min-h-full bg-slate-50 flex flex-col">
      <header className="bg-[#1e3a5f] text-white px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="p-1 hover:bg-white/10 rounded transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1">
          <span className="font-semibold font-display text-sm">Admin Dashboard</span>
        </div>
        <button
          onClick={clearAll}
          className="text-xs bg-red-500/20 hover:bg-red-500/40 text-red-200 px-2.5 py-1 rounded transition-colors"
        >
          Clear All Data
        </button>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-3">Account Permissions</div>
          <div className="space-y-2">
            {users.map(account => (
              <div key={account.id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg bg-slate-50">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800">{account.name}</div>
                  <div className="text-xs text-slate-500 truncate">{account.email}</div>
                </div>
                {(['admin', 'reviewer'] as AccountPermission[]).map(permission => (
                  <label key={permission} className="flex items-center gap-2 text-xs text-slate-600 capitalize">
                    <input
                      type="checkbox"
                      checked={account.permissions.includes(permission)}
                      disabled={account.email === user.email && permission === 'admin'}
                      onChange={() => togglePermission(account, permission)}
                      className="accent-[#1e3a5f]"
                    />
                    {permission}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total', value: challans.length, color: 'text-slate-700' },
            { label: 'Overdue', value: statusCounts['OVERDUE'] || 0, color: 'text-red-600' },
            { label: 'Escalated', value: statusCounts['ESCALATED'] || 0, color: 'text-orange-600' },
            { label: 'Resolved', value: (statusCounts['RESOLVED'] || 0) + (statusCounts['CLOSED'] || 0), color: 'text-teal-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-lg border border-slate-200 p-4">
              <div className={`text-2xl font-bold font-display ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Status breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-3">Status Breakdown</div>
          <div className="flex flex-wrap gap-2">
            {statuses.filter(s => statusCounts[s]).map(s => (
              <div key={s} className={`text-xs px-2.5 py-1 rounded-full border font-medium ${STATUS_COLORS[s]}`}>
                {STATUS_LABELS[s]}: {statusCounts[s]}
              </div>
            ))}
            {!challans.length && <span className="text-xs text-slate-400">No data</span>}
          </div>
        </div>

        {/* Search and filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search challans..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent bg-white"
            />
          </div>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as ChallanStatus | 'ALL')}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
          >
            <option value="ALL">All Statuses</option>
            {statuses.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">No challans found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {['SAC ID', 'Title', 'Filed By', 'Respondent', 'Amount', 'Status', 'Deadline'].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c, i) => (
                    <tr
                      key={c.id}
                      onClick={() => onView(c.id)}
                      className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 transition-colors ${i % 2 === 0 ? '' : 'bg-slate-50/50'}`}
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-slate-500">{c.id}</span>
                      </td>
                      <td className="px-4 py-3 max-w-[160px]">
                        <span className="text-slate-800 font-medium truncate block">{c.title}</span>
                        <span className="text-xs text-slate-400">{c.category}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.creatorName}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.responderName}</td>
                      <td className="px-4 py-3 text-slate-700 font-medium whitespace-nowrap">
                        {c.amount ? `${c.currency}${c.amount.toLocaleString()}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${STATUS_COLORS[c.status]}`}>
                          {STATUS_LABELS[c.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">
                        {new Date(c.deadline).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
