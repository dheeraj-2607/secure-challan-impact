import { useState } from 'react';
import { generateId, saveChallan, pushEvent, normalize, isEmail, isPhone, type User, type Challan, CATEGORIES } from '../lib/store';

interface Props {
  user: User;
  onCreated: (id: string) => void;
  onBack: () => void;
}

export default function CreateChallan({ user, onCreated, onBack }: Props) {
  const [form, setForm] = useState({
    title: '',
    category: CATEGORIES[0],
    description: '',
    amount: '',
    currency: '₹',
    responderName: '',
    responderContact: '', // phone or email — used to link provider
    deadline: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (k: string, v: string) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => ({ ...e, [k]: '' }));
  };

  const minDeadline = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = 'Title is required';
    if (!form.description.trim()) e.description = 'Description is required';
    if (!form.responderName.trim()) e.responderName = 'Provider name is required';
    if (!form.responderContact.trim()) {
      e.responderContact = "Provider's phone or email is required";
    } else {
      const raw = form.responderContact.trim();
      if (!isEmail(raw) && !isPhone(raw.replace(/\s/g, ''))) {
        e.responderContact = 'Enter a valid 10-digit mobile number or email';
      }
    }
    if (!form.deadline) e.deadline = 'Deadline is required';
    if (form.amount && isNaN(Number(form.amount))) e.amount = 'Amount must be a number';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const id = generateId();
    const now = new Date().toISOString();
    let c: Challan = {
      id,
      title: form.title.trim(),
      category: form.category,
      description: form.description.trim(),
      amount: form.amount ? Number(form.amount) : 0,
      currency: form.currency,
      creatorId: user.id,
      creatorName: user.name,
      creatorIdentifier: user.identifier,
      responderName: form.responderName.trim(),
      responderIdentifier: normalize(form.responderContact),
      status: 'AWAITING_CONFIRMATION',
      deadline: form.deadline,
      evidence: [],
      events: [],
      createdAt: now,
      updatedAt: now,
    };
    c = pushEvent(c, user.name, 'CREATED',
      `Challan filed against ${form.responderName.trim()}. Awaiting their confirmation.`);
    saveChallan(c);
    onCreated(id);
  };

  return (
    <div className="min-h-full bg-slate-50 flex flex-col">
      <header className="bg-[#1e3a5f] text-white px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="p-1 hover:bg-white/10 rounded transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex items-center gap-2 flex-1">
          <div className="w-7 h-7 bg-white/10 rounded flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <span className="font-semibold font-display text-sm">New Challan</span>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h1 className="text-lg font-bold text-slate-900 font-display mb-1">
            Create Service Assurance Challan
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            A unique ID (SAC-YYYY-MMDD-NNN) is generated automatically. The provider receives this
            challan via their registered phone or email.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <Field label="Issue Title" error={errors.title} required>
              <input
                type="text"
                value={form.title}
                onChange={e => set('title', e.target.value)}
                placeholder="e.g. UPI Payment Not Received"
                className={inp(errors.title)}
              />
            </Field>

            <Field label="Category" error="">
              <select value={form.category} onChange={e => set('category', e.target.value)} className={inp('')}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>

            <Field label="Description" error={errors.description} required>
              <textarea
                value={form.description}
                onChange={e => set('description', e.target.value)}
                rows={4}
                placeholder="Describe what happened, when it occurred, and what resolution you expect..."
                className={inp(errors.description) + ' resize-none'}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Currency" error="">
                <select value={form.currency} onChange={e => set('currency', e.target.value)} className={inp('')}>
                  <option value="₹">₹ INR</option>
                  <option value="$">$ USD</option>
                  <option value="€">€ EUR</option>
                </select>
              </Field>
              <Field label="Amount (optional)" error={errors.amount}>
                <input
                  type="text"
                  value={form.amount}
                  onChange={e => set('amount', e.target.value)}
                  placeholder="e.g. 3000"
                  className={inp(errors.amount)}
                />
              </Field>
            </div>

            {/* Divider */}
            <div className="border-t border-slate-100 pt-1">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-4">
                Service Provider Details
              </p>
              <div className="space-y-4">
                <Field label="Provider / Business Name" error={errors.responderName} required>
                  <input
                    type="text"
                    value={form.responderName}
                    onChange={e => set('responderName', e.target.value)}
                    placeholder="e.g. TechStore Idukki"
                    className={inp(errors.responderName)}
                  />
                </Field>

                <Field label="Provider's Phone or Email" error={errors.responderContact} required>
                  <input
                    type="text"
                    value={form.responderContact}
                    onChange={e => set('responderContact', e.target.value)}
                    placeholder="9876543210 or provider@example.com"
                    className={inp(errors.responderContact)}
                  />
                  <p className="text-xs text-slate-400 mt-1">
                    The provider uses this to sign in and see this challan.
                  </p>
                </Field>
              </div>
            </div>

            <Field label="Resolution Deadline" error={errors.deadline} required>
              <input
                type="date"
                value={form.deadline}
                min={minDeadline}
                onChange={e => set('deadline', e.target.value)}
                className={inp(errors.deadline)}
              />
            </Field>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onBack}
                className="flex-1 py-2.5 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-medium rounded-lg transition-colors"
              >
                Submit Challan
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

function inp(error: string) {
  return `w-full px-3 py-2.5 rounded-lg border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent ${
    error ? 'border-red-400 bg-red-50' : 'border-slate-300 bg-white'
  }`;
}

function Field({ label, error, required, children }: {
  label: string; error: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-red-600 text-xs mt-1">{error}</p>}
    </div>
  );
}
