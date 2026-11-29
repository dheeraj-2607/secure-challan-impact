import { useState } from "react";

import {
  normalize,
  isEmail,
  type User,
} from "../lib/store";

import { createChallan } from "../lib/challans";


interface Props {
  user: User;
  onCreated: (id: string) => void;
  onBack: () => void;
}



export default function CreateChallan({
  user,
  onCreated,
  onCancel,
}: {
  user: User;
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [submitError, setSubmitError] = useState("");

  const [createdResult, setCreatedResult] = useState<{
    id: string;
    accessId: string;
  } | null>(null);
  
  const [form, setForm] = useState({
    serviceDetails: '',
    description: '',
    amount: '',
    providerEmail: '',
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
    if (!form.serviceDetails.trim()) e.serviceDetails = 'Tell us which service this is about';
    if (!form.description.trim()) e.description = 'Description is required';
    if (wordCount(form.description) > 50) e.description = 'Keep the description to 50 words or fewer';
    if (!form.providerEmail.trim()) {
      e.providerEmail = "Service provider's email is required";
    } else {
      const raw = form.providerEmail.trim();
      if (!isEmail(raw)) e.providerEmail = 'Enter a valid email address';
      if (normalize(raw) === user.email) e.providerEmail = 'Enter the service provider’s email';
    }
    if (!form.deadline) e.deadline = 'Deadline is required';
    if (form.amount && (isNaN(Number(form.amount)) || Number(form.amount) < 0)) e.amount = 'Enter a valid amount';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  setSubmitError("");

  if (isSubmitting) return;

  if (!validate()) return;

  try {
    setIsSubmitting(true);

    const result = await createChallan({
      title: form.serviceDetails.trim(),

      description: form.description.trim(),

      amount: form.amount.trim()
        ? Number(form.amount)
        : null,

      providerEmail: normalize(form.providerEmail),

      deadline: form.deadline,
    });

    // Keep the raw Access ID only in component memory.
    // It is not saved in localStorage or sessionStorage.
    setCreatedResult({
      id: result.challan.id,
      accessId: result.accessId,
    });

  } catch (error) {
    console.error(error);

    setSubmitError(
      error instanceof Error
        ? error.message
        : "Unable to create challan. Please try again."
    );

  } finally {
    setIsSubmitting(false);
  }
};

  return (
    <div className="min-h-full bg-slate-50 flex flex-col">
      <header className="bg-[#1e3a5f] text-white px-4 py-3 flex items-center gap-3">
        <button onClick={onCancel} className="p-1 hover:bg-white/10 rounded transition-colors">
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
            Add the essentials below. Most customers finish this form in 5–10 minutes.
          </p>

          {createdResult ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <h2 className="font-semibold text-emerald-800">
                  Challan created successfully!
                </h2>
                <p className="text-sm text-emerald-700 mt-1">
                  Your Service Assurance Challan has been saved.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div>
                  <label className="text-xs text-slate-500">
                    Service Assurance Challan ID
                  </label>
                  <div className="font-mono text-sm font-semibold break-all">
                    {createdResult.id}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <label className="text-xs text-slate-500">
                    Five-character Access ID
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-mono text-xl font-bold tracking-widest text-[#1e3a5f]">
                      {createdResult.accessId}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(createdResult.accessId)}
                      className="text-sm text-[#1e3a5f] hover:underline"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                <p className="text-xs text-amber-800">
                  Share this Access ID only with the intended Service Provider.
                  It will not be displayed again after leaving this screen.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onCreated(createdResult.id)}
                className="w-full py-2.5 px-4 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-medium rounded-lg"
              >
                Open Challan
              </button>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <Field label="Service details" error={errors.serviceDetails} required>
              <input
                type="text"
                value={form.serviceDetails}
                onChange={e => set('serviceDetails', e.target.value)}
                placeholder="e.g. Mobile phone repair"
                className={inp(errors.serviceDetails)}
              />
              <p className="text-xs text-slate-400 mt-1">Name the service or transaction involved.</p>
            </Field>

            <Field label="Brief issue description" error={errors.description} required>
              <textarea
                value={form.description}
                onChange={e => set('description', e.target.value)}
                rows={3}
                placeholder="Briefly explain what went wrong and what outcome you expect."
                className={inp(errors.description) + ' resize-none'}
              />
              <div className={`text-xs mt-1 text-right ${wordCount(form.description) > 50 ? 'text-red-600 font-medium' : 'text-slate-400'}`}>
                {wordCount(form.description)} / 50 words
              </div>
            </Field>

            <Field label="Amount (optional)" error={errors.amount}>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-sm text-slate-500">₹</span>
                <input
                  type="number"
                  min="0"
                  value={form.amount}
                  onChange={e => set('amount', e.target.value)}
                  placeholder="0"
                  className={inp(errors.amount) + ' pl-7'}
                />
              </div>
            </Field>

            <Field label="Service provider email" error={errors.providerEmail} required>
              <input
                type="email"
                value={form.providerEmail}
                onChange={e => set('providerEmail', e.target.value)}
                placeholder="provider@example.com"
                className={inp(errors.providerEmail)}
              />
              <p className="text-xs text-slate-400 mt-1">The 5-character Access ID will only work for this email address.</p>
            </Field>

            <Field label="Expected resolution deadline" error={errors.deadline} required>
              <input
                type="date"
                value={form.deadline}
                min={minDeadline}
                onChange={e => set('deadline', e.target.value)}
                className={inp(errors.deadline)}
              />
            </Field>

            {submitError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {submitError}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-2.5 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-2.5 px-4 bg-[#1e3a5f] hover:bg-[#152d4a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors">
                {isSubmitting ? "Creating..." : "Create Challan"}
              </button>
            </div>
          </form>
          )}
        </div>
      </main>
    </div>
  );
}

function wordCount(value: string) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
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
