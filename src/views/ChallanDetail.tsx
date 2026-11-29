import { useState, useEffect, useCallback } from 'react';
import {
  saveChallan,
  canAccessChallan,
  checkOverdue,
  pushEvent,
  getUserCaseRole,
  type Challan,
  type User,
  STATUS_LABELS,
  STATUS_COLORS,
} from "../lib/store";

import { getChallanById } from "../lib/challans";
import { reviseChallan } from "../lib/invitations";

interface Props {
  id: string;
  user: User;
  onBack: () => void;
}

function useCountdown(deadline: string, active: boolean) {
  const [remaining, setRemaining] = useState('');
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const diff = new Date(deadline).getTime() - Date.now();
      if (diff <= 0) { setRemaining('Deadline passed'); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setRemaining(`${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, active]);
  return remaining;
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const ACTION_EVENT_LABELS: Record<string, string> = {
  CREATED: "Challan Created",

  PROVIDER_ACCEPTED: "Accepted by Service Provider",
  PROVIDER_DECLINED: "Declined by Service Provider",
  PROVIDER_REQUESTED_CHANGES: "Changes Requested",

  INVITATION_RESUBMITTED: "Invitation Resubmitted",

  EVIDENCE_ADDED: "Evidence Added",
  UNDER_RESOLUTION: "Marked Under Resolution",
  RESOLUTION_SUBMITTED: "Resolution Submitted",
  RESOLVED: "Resolved — Confirmed",
  ESCALATED: "Escalated to Admin",
  CLOSED: "Case Closed",
  OVERDUE: "Marked Overdue",
  NOTE: "Note Added",
};

export default function ChallanDetail({ id, user, onBack }: Props) {
  const [challan, setChallan] = useState<Challan | null>(null);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [updateNote, setUpdateNote] = useState('');
  const [toast, setToast] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [showRevisionForm, setShowRevisionForm] = useState(false);

  const [revisionTitle, setRevisionTitle] = useState("");

  const [revisionDescription, setRevisionDescription] = useState("");

  const [revisionAmount, setRevisionAmount] = useState("");

  const [revisionDeadline, setRevisionDeadline] = useState("");

  const [revisionAccessId, setRevisionAccessId] = useState("");

  const [revisionError, setRevisionError] = useState("");

  const [isRevising, setIsRevising] = useState(false);

  const load = useCallback(async () => {

  setAccessDenied(false);

  try {
    const c = await getChallanById(id);

    if (!c) {
      setChallan(null);
      return;
    }

    if (!canAccessChallan(c, user)) {
      setAccessDenied(true);
      return;
    }

    const updated = checkOverdue(c);

    setChallan(updated);

  } catch (error) {
    console.error("Unable to load challan:", error);
    setChallan(null);
  }

}, [id, user]);

  useEffect(() => { load(); }, [load]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };
  const handleRevision = async (
  e: React.FormEvent<HTMLFormElement>
) => {

  e.preventDefault();

  if (!challan || isRevising) return;

  setRevisionError("");
  setRevisionAccessId("");

  try {

    setIsRevising(true);

    const result = await reviseChallan({
      challanId: challan.id,
      title: revisionTitle,
      description: revisionDescription,
      amount: revisionAmount.trim()
        ? Number(revisionAmount)
        : null,
      deadline: revisionDeadline,
    });

    setRevisionAccessId(result.accessId);
    setShowRevisionForm(false);

    await load();

    showToast("Challan revised and invitation regenerated.");

  } catch (error) {

    setRevisionError(
      error instanceof Error
        ? error.message
        : "Unable to revise challan."
    );

  } finally {
    setIsRevising(false);
  }
};

  const applyTransition = (action: string, newStatus: Challan['status'], note?: string) => {
    if (!challan) return;
    const actor = participantRole
      ? party === 'creator' ? challan.creatorName : challan.responderName
      : user.name;
    let updated = { ...challan, status: newStatus, updatedAt: new Date().toISOString() };
    updated = pushEvent(updated, actor, action, note);
    saveChallan(updated);
    setChallan(updated);
    showToast('Status updated successfully');
  };

  const addEvidence = () => {
    if (!challan || !evidenceNote.trim()) return;
    const actor = party === 'creator' ? challan.creatorName : challan.responderName;
    let updated = { ...challan, evidence: [...challan.evidence, evidenceNote.trim()], updatedAt: new Date().toISOString() };
    updated = pushEvent(updated, actor, 'EVIDENCE_ADDED', evidenceNote.trim());
    saveChallan(updated);
    setChallan(updated);
    setEvidenceNote('');
    showToast('Evidence added');
  };

  const addNote = () => {
    if (!challan || !updateNote.trim()) return;
    const actor = party === 'creator' ? challan.creatorName : challan.responderName;
    let updated = pushEvent(challan, actor, 'NOTE', updateNote.trim());
    saveChallan(updated);
    setChallan(updated);
    setUpdateNote('');
    showToast('Note added');
  };

  const countdownActive = challan ? ['ACTIVE', 'UNDER_RESOLUTION'].includes(challan.status) : false;
  const countdown = useCountdown(challan?.deadline || '', countdownActive);

  if (accessDenied) return (
    <div className="min-h-full bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-sm">
        <div className="text-slate-800 text-sm font-semibold">Access denied</div>
        <p className="text-slate-500 text-xs mt-1 mb-4">Enter the valid 5-character Access ID from your dashboard and ensure the invitation belongs to your account.</p>
        <button onClick={onBack} className="text-sm text-[#1e3a5f] hover:underline font-medium">Return to dashboard</button>
      </div>
    </div>
  );

  if (!challan) return (
    <div className="min-h-full bg-slate-50 flex items-center justify-center">
      <div className="text-slate-400 text-sm">Challan not found.</div>
    </div>
  );

  const elevated = user.permissions.some(p => p === 'admin' || p === 'reviewer');
  const participantRole = getUserCaseRole(challan, user);
  const party: 'creator' | 'responder' = challan.responderIdentifier === user.email ? 'responder' : 'creator';
  const isOverdue = challan.status === 'OVERDUE';
  const isActive = ['ACTIVE', 'UNDER_RESOLUTION', 'OVERDUE'].includes(challan.status);
  const canAct = !!participantRole && !['CLOSED', 'RESOLVED'].includes(challan.status);
  const isCreator = party === 'creator';

  const copyId = async () => {
    await navigator.clipboard.writeText(challan.accessId);
    showToast('Access ID copied');
  };

  return (
    <div className="min-h-full bg-slate-50 flex flex-col">
      {/* Nav */}
      <header className="bg-[#1e3a5f] text-white px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="p-1 hover:bg-white/10 rounded transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1">
          <div className="font-mono text-xs text-blue-200">SAC ID: {challan.id}</div>
          <div className="font-semibold font-display text-sm truncate">{challan.title}</div>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${STATUS_COLORS[challan.status]}`}>
          {STATUS_LABELS[challan.status]}
        </span>
      </header>

      {/* Case role banner */}
      <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center gap-3">
        <span className="text-xs text-slate-500">{elevated && !participantRole ? 'Viewing as:' : 'Your role:'}</span>
        <span className="text-xs px-2.5 py-1 rounded font-medium bg-[#1e3a5f] text-white">
          {participantRole === 'provider' ? 'Service Provider' : participantRole === 'customer' ? 'Customer' : elevated ? 'Platform oversight' : 'Participant'}
        </span>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white text-sm px-4 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left column — details */}
        <div className="lg:col-span-2 space-y-4">
          {isCreator &&
            challan.status === 'CHANGE_REQUESTED' &&
            challan.providerResponseMessage && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="text-xs font-semibold text-amber-800">
                  PROVIDER REQUESTED CHANGES
                </div>
                <p className="mt-2 text-sm text-amber-900">
                  {challan.providerResponseMessage}
                </p>
              </div>
            )}

          {isCreator && challan.status === "CHANGE_REQUESTED" && (
            <button
              type="button"
              onClick={() => {
                setRevisionTitle(challan.title);
                setRevisionDescription(challan.description);
                setRevisionAmount(String(challan.amount || ""));
                setRevisionDeadline("");
                setShowRevisionForm(true);
              }}
              className="rounded-lg bg-[#1e3a5f] px-4 py-2 text-sm font-medium text-white"
            >
              Revise and Resend Invitation
            </button>
          )}

          {showRevisionForm && (
            <form
              onSubmit={handleRevision}
              className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="font-semibold text-slate-800">Revise Challan</h3>

              <input
                required
                maxLength={120}
                value={revisionTitle}
                onChange={e => setRevisionTitle(e.target.value)}
                placeholder="Service details"
                className="w-full rounded-lg border p-2 text-sm"
              />

              <textarea
                required
                rows={3}
                value={revisionDescription}
                onChange={e => setRevisionDescription(e.target.value)}
                placeholder="Description (maximum 50 words)"
                className="w-full rounded-lg border p-2 text-sm"
              />

              <input
                type="number"
                min="0"
                step="0.01"
                value={revisionAmount}
                onChange={e => setRevisionAmount(e.target.value)}
                placeholder="Amount"
                className="w-full rounded-lg border p-2 text-sm"
              />

              <input
                required
                type="date"
                min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                value={revisionDeadline}
                onChange={e => setRevisionDeadline(e.target.value)}
                className="w-full rounded-lg border p-2 text-sm"
              />

              {revisionError && (
                <p className="text-sm text-red-600">{revisionError}</p>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isRevising}
                  className="rounded-lg bg-[#1e3a5f] px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  {isRevising ? "Resubmitting..." : "Resubmit"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowRevisionForm(false)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {revisionAccessId && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-800">
                  New invitation created
                </p>

                <p className="mt-2 font-mono text-xl font-bold tracking-widest text-emerald-900">
                  {revisionAccessId}
                </p>

                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(revisionAccessId)}
                  className="mt-2 text-sm text-emerald-800 underline"
                >
                  Copy new Access ID
                </button>

                <p className="mt-2 text-xs text-emerald-800">
                  Share this new code with the same intended Service Provider.
                  The previous code is no longer valid.
                </p>
              </div>
            )}

          {isCreator &&
            !!challan.accessId &&
            ['AWAITING_CONFIRMATION', 'CHANGE_REQUESTED'].includes(challan.status) && (            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <div className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Share the Challan Access ID</div>
              <p className="text-xs text-blue-700/80 mt-1">
                Send it only to {challan.responderName}.
                {challan.invitationExpiresAt && ` The invitation expires ${new Date(challan.invitationExpiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`}
              </p>
              <div className="flex flex-col sm:flex-row gap-2 mt-3">
                <div className="flex-1 bg-white border border-blue-200 rounded-lg px-3 py-2">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">5-character Access ID</div>
                  <code className="text-lg tracking-[0.2em] font-bold text-slate-800">{challan.accessId}</code>
                </div>
                <button onClick={copyId} className="px-4 py-2.5 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-medium rounded-lg transition-colors">Copy Access ID</button>
              </div>
              <div className="mt-2 text-xs text-blue-700/70">SAC record ID: <span className="font-mono">{challan.id}</span></div>
            </div>
          )}
        

          {/* Deadline countdown */}
          <div className={`rounded-xl border p-4 ${
            isOverdue
              ? 'bg-red-50 border-red-200'
              : challan.status === 'CLOSED' || challan.status === 'RESOLVED'
              ? 'bg-teal-50 border-teal-200'
              : 'bg-white border-slate-200'
          }`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Resolution Deadline</div>
                <div className="text-sm font-semibold text-slate-800 mt-0.5">
                  {new Date(challan.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                </div>
              </div>
              {countdownActive && (
                <div className={`font-mono text-lg font-bold ${isOverdue ? 'text-red-600' : 'text-slate-700'}`}>
                  {countdown}
                </div>
              )}
              {isOverdue && (
                <div className="font-mono text-sm font-bold text-red-600">OVERDUE</div>
              )}
              {['RESOLVED', 'CLOSED'].includes(challan.status) && (
                <div className="text-teal-600 font-medium text-sm">Case Closed</div>
              )}
            </div>
          </div>

          {/* Case details */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-medium">Category</div>
                <div className="text-slate-800 mt-0.5">{challan.category}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-medium">Amount</div>
                <div className="text-slate-800 mt-0.5 font-semibold">{challan.currency}{challan.amount.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-medium">
                  {challan.creatorRole === 'provider' ? 'Service Provider' : 'Customer'}
                </div>
                <div className="text-slate-800 mt-0.5">{challan.creatorName}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-medium">
                  {challan.responderRole === 'customer' ? 'Customer' : 'Service Provider'}
                </div>
                <div className="text-slate-800 mt-0.5">{challan.responderName}</div>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-1">Description</div>
              <p className="text-sm text-slate-700 leading-relaxed">{challan.description}</p>
            </div>
            {challan.terms && (
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-1">Proposed Terms</div>
                <p className="text-sm text-slate-700 leading-relaxed">{challan.terms}</p>
              </div>
            )}
          </div>

          {/* Evidence */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-3">Evidence Records</div>
            {challan.evidence.length === 0 ? (
              <p className="text-sm text-slate-400">No evidence recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {challan.evidence.map((e, i) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-700">
                    <span className="text-slate-400 select-none">•</span>
                    <span>{e}</span>
                  </li>
                ))}
              </ul>
            )}
            {canAct && isActive && (
              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={evidenceNote}
                  onChange={e => setEvidenceNote(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addEvidence()}
                  placeholder="Add evidence note or reference..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                />
                <button
                  onClick={addEvidence}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg transition-colors font-medium"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          {/* Add note */}
          {canAct && (
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-3">Add Update Note</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={updateNote}
                  onChange={e => setUpdateNote(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addNote()}
                  placeholder="Write a note or update..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                />
                <button
                  onClick={addNote}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg transition-colors font-medium"
                >
                  Post
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right column — actions + timeline */}
        <div className="space-y-4">
          {/* Actions */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-3">Actions</div>
            {participantRole || user.permissions.includes('admin') ? (
              <ActionButtons
                challan={challan}
                party={party}
                isParticipant={!!participantRole}
                isAdmin={user.permissions.includes('admin')}
                onTransition={applyTransition}
              />
            ) : (
              <p className="text-xs text-slate-400">Review-only access.</p>
            )}
          </div>

          {/* Timeline */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-4">Activity Timeline</div>
            <div className="space-y-4">
              {[...challan.events].reverse().map((ev, i) => (
                <div key={i} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-2 h-2 rounded-full bg-[#1e3a5f] mt-1 shrink-0" />
                    {i < challan.events.length - 1 && <div className="w-px flex-1 bg-slate-200 mt-1" />}
                  </div>
                  <div className="flex-1 min-w-0 pb-4">
                    <div className="text-xs font-semibold text-slate-700">
                      {ACTION_EVENT_LABELS[ev.action] || ev.action}
                    </div>
                    {ev.note && <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{ev.note}</div>}
                    <div className="text-xs text-slate-400 mt-1">{ev.actor} · {fmt(ev.timestamp)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function ActionButtons({ challan, party, isParticipant, isAdmin, onTransition }: {
  challan: Challan;
  party: 'creator' | 'responder';
  isParticipant: boolean;
  isAdmin: boolean;
  onTransition: (action: string, status: Challan['status'], note?: string) => void;
}) {
  const { status } = challan;
  const btn = (label: string, action: string, newStatus: Challan['status'], note: string, variant: 'primary' | 'danger' | 'default' = 'default') => (
    <button
      key={action}
      onClick={() => onTransition(action, newStatus, note)}
      className={`w-full py-2 px-3 rounded-lg text-sm font-medium transition-colors text-left ${
        variant === 'primary' ? 'bg-[#1e3a5f] hover:bg-[#152d4a] text-white' :
        variant === 'danger' ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200' :
        'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
      }`}
    >
      {label}
    </button>
  );

  if (!isParticipant && status !== 'ESCALATED') {
    return <p className="text-xs text-slate-400">Admin action is available after a case is escalated.</p>;
  }

  // AWAITING_CONFIRMATION — invited participant can accept, reject, or request changes
  if (status === 'AWAITING_CONFIRMATION' && party === 'responder') return (
    <>
      {btn('Accept Challan', 'ACCEPTED', 'ACTIVE', `${challan.responderName} accepted the challan. Deadline countdown started.`, 'primary')}
      {btn('Reject Challan', 'REJECTED', 'CLOSED', `${challan.responderName} rejected the challan.`, 'danger')}
      {btn('Request Changes', 'CHANGE_REQUESTED', 'CHANGE_REQUESTED', `${challan.responderName} requested changes before accepting.`)}
    </>
  );

  // AWAITING_CONFIRMATION — creator can withdraw
  if (status === 'AWAITING_CONFIRMATION' && party === 'creator') return (
    <>{btn('Withdraw Challan', 'CLOSED', 'CLOSED', 'Withdrawn by creator before confirmation.', 'danger')}</>
  );

  if (status === 'CHANGE_REQUESTED' && party === 'creator') return (
    <>
      {btn('Resubmit for Review', 'RESUBMITTED', 'AWAITING_CONFIRMATION', 'Creator resubmitted the invitation for review.', 'primary')}
      {btn('Withdraw Challan', 'CLOSED', 'CLOSED', 'Withdrawn by creator after changes were requested.', 'danger')}
    </>
  );

  if (status === 'CHANGE_REQUESTED') {
    return <p className="text-xs text-slate-400">Waiting for the customer to revise and resubmit.</p>;
  }

  // ACTIVE — creator can mark under resolution; responder can submit resolution
  if (status === 'ACTIVE') {
    if (party === 'creator') return (
      <>{btn('Mark Under Resolution', 'UNDER_RESOLUTION', 'UNDER_RESOLUTION', 'Marked under resolution by creator.', 'primary')}</>
    );
    return (
      <>{btn('Submit Resolution', 'RESOLUTION_SUBMITTED', 'UNDER_RESOLUTION', `${challan.responderName} submitted a resolution. Awaiting creator confirmation.`, 'primary')}</>
    );
  }

  // UNDER_RESOLUTION — creator can confirm resolve or dispute; responder can add notes
  if (status === 'UNDER_RESOLUTION') {
    if (party === 'creator') return (
      <>
        {btn('Confirm Resolved', 'RESOLVED', 'RESOLVED', 'Issue resolved and confirmed by creator.', 'primary')}
        {btn('Dispute Resolution', 'UNDER_RESOLUTION', 'ACTIVE', 'Creator disputed the submitted resolution. Case back to Active.', 'danger')}
      </>
    );
    return <p className="text-xs text-slate-400">Awaiting creator confirmation.</p>;
  }

  // OVERDUE — creator can escalate; either can still add notes
  if (status === 'OVERDUE') {
    if (party === 'creator') return (
      <>{btn('Escalate to Admin', 'ESCALATED', 'ESCALATED', 'Case escalated due to unresolved deadline breach.', 'danger')}</>
    );
    return (
      <>{btn('Submit Late Resolution', 'RESOLUTION_SUBMITTED', 'UNDER_RESOLUTION', `${challan.responderName} submitted a late resolution.`, 'primary')}</>
    );
  }

  // ESCALATED — authorized administrators can resolve or close
  if (status === 'ESCALATED' && isAdmin) return (
    <>
      {btn('Mark Resolved', 'RESOLVED', 'RESOLVED', 'Admin-reviewed and marked resolved.', 'primary')}
      {btn('Close Case', 'CLOSED', 'CLOSED', 'Case closed by admin after review.')}
    </>
  );

  if (status === 'ESCALATED') {
    return <p className="text-xs text-slate-400">Awaiting administrator review.</p>;
  }

  // RESOLVED — creator can close
  if (status === 'RESOLVED' && party === 'creator') return (
    <>{btn('Close Case', 'CLOSED', 'CLOSED', 'Case formally closed.')}</>
  );

  return <p className="text-xs text-slate-400">No actions available for this status.</p>;
}
