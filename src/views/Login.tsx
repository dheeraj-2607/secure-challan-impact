import { useState, useRef, useEffect } from 'react';
import {
  setSession, findStoredUser, saveStoredUser,
  getAdminIdentifier, claimAdmin, isAdminSlotTaken, isAdminIdentifier,
  normalize, isEmail, isPhone,
  type User, type UserRole, type StoredUser,
} from '../lib/store';

interface Props {
  onLogin: (user: User) => void;
}

type Step = 'identifier' | 'otp' | 'name' | 'role';

function generateOtp() { return String(Math.floor(100000 + Math.random() * 900000)); }

function mask(identifier: string) {
  if (isEmail(identifier)) {
    const [user, domain] = identifier.split('@');
    return user.slice(0, 2) + '***@' + domain;
  }
  return identifier.slice(0, 2) + '******' + identifier.slice(-2);
}

export default function Login({ onLogin }: Props) {
  const [step, setStep] = useState<Step>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [identifierError, setIdentifierError] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [existingUser, setExistingUser] = useState<StoredUser | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [role, setRole] = useState<UserRole>('customer');
  const [roleError, setRoleError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // ── Step 1: send OTP ──
  const sendOtp = () => {
    const raw = identifier.trim();
    const valid = isEmail(raw) || isPhone(raw.replace(/\s/g, ''));
    if (!valid) {
      setIdentifierError('Enter a valid 10-digit mobile number or email address');
      return;
    }
    const code = generateOtp();
    setGeneratedOtp(code);
    setExistingUser(findStoredUser(raw));
    setResendCooldown(30);
    setOtp(['', '', '', '', '', '']);
    setOtpError('');
    setStep('otp');
    setTimeout(() => otpRefs.current[0]?.focus(), 80);
  };

  const resendOtp = () => {
    const code = generateOtp();
    setGeneratedOtp(code);
    setOtp(['', '', '', '', '', '']);
    setOtpError('');
    setResendCooldown(30);
    setTimeout(() => otpRefs.current[0]?.focus(), 80);
  };

  // ── OTP input ──
  const handleOtpChange = (i: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...otp]; next[i] = digit; setOtp(next); setOtpError('');
    if (digit && i < 5) otpRefs.current[i + 1]?.focus();
  };

  const handleOtpKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus();
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6).split('');
    const next = [...otp]; digits.forEach((d, i) => { next[i] = d; });
    setOtp(next);
    otpRefs.current[Math.min(digits.length, 5)]?.focus();
  };

  // ── Step 2: verify OTP → go to name (new) or role (returning) ──
  const verifyOtp = () => {
    const entered = otp.join('');
    if (entered.length < 6) { setOtpError('Enter the complete 6-digit OTP'); return; }
    if (entered !== generatedOtp) { setOtpError('Incorrect OTP. Please try again.'); return; }
    if (existingUser) {
      setStep('role'); // returning — name already known
    } else {
      setStep('name'); // new user — collect name first
    }
  };

  // ── Step 3 (new users): save name → go to role ──
  const submitName = () => {
    if (!name.trim()) { setNameError('Full name is required'); return; }
    if (name.trim().split(/\s+/).length < 2) { setNameError('Please enter your first and last name'); return; }
    setStep('role');
    setTimeout(() => document.getElementById('role-section')?.focus(), 80);
  };

  // ── Step 4: select role → login ──
  const submitRole = () => {
    if (role === 'admin') {
      const taken = isAdminSlotTaken();
      const mine = isAdminIdentifier(identifier);
      if (taken && !mine) {
        setRoleError('An admin account already exists. Admin access is limited to one account.');
        return;
      }
      if (!taken) claimAdmin(identifier);
    }

    const norm = normalize(identifier);
    let stored = existingUser;
    if (!stored) {
      // first-time user — save their profile
      const newUser: StoredUser = {
        id: `user_${Date.now()}`,
        name: name.trim(),
        identifier: norm,
        createdAt: new Date().toISOString(),
      };
      saveStoredUser(newUser);
      stored = newUser;
    }

    const user: User = { id: stored.id, name: stored.name, role, identifier: norm };
    setSession(user);
    onLogin(user);
  };

  return (
    <div className="min-h-full bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">

        {/* Logo */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 bg-[#1e3a5f] rounded-xl flex items-center justify-center shadow-sm">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <span className="text-xl font-bold text-slate-800 font-display tracking-tight">SecureChallan</span>
          </div>

          {/* Progress dots */}
          <div className="flex items-center justify-center gap-2">
            {(['identifier', 'otp', 'name', 'role'] as Step[]).map((s, i) => {
              const steps: Step[] = ['identifier', 'otp', 'name', 'role'];
              const cur = steps.indexOf(step);
              const idx = steps.indexOf(s);
              if (s === 'name' && existingUser) return null; // skip name dot for returning users
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className={`rounded-full transition-all duration-300 ${
                    idx === cur ? 'w-5 h-2 bg-[#1e3a5f]' :
                    idx < cur ? 'w-2 h-2 bg-[#1e3a5f]/40' :
                    'w-2 h-2 bg-slate-200'
                  }`} />
                  {i < 3 && !existingUser && <div className="w-4 h-px bg-slate-200" />}
                  {i < 2 && existingUser && <div className="w-4 h-px bg-slate-200" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

          {/* ── STEP 1: Identifier ── */}
          {step === 'identifier' && (
            <div className="p-6">
              <h1 className="text-lg font-bold text-slate-900 font-display mb-1">Sign in</h1>
              <p className="text-sm text-slate-500 mb-6">
                Enter your mobile number or email to receive a verification code.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                    Mobile Number or Email
                  </label>
                  <input
                    autoFocus
                    type="text"
                    value={identifier}
                    onChange={e => { setIdentifier(e.target.value); setIdentifierError(''); }}
                    onKeyDown={e => e.key === 'Enter' && sendOtp()}
                    placeholder="9876543210  or  name@email.com"
                    className={`w-full px-4 py-3 rounded-xl border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent transition-colors ${
                      identifierError ? 'border-red-400 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                  {identifierError && <p className="text-red-500 text-xs mt-1.5">{identifierError}</p>}
                </div>
                <button onClick={sendOtp} className="w-full py-3 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-semibold rounded-xl transition-colors">
                  Send OTP
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 2: OTP ── */}
          {step === 'otp' && (
            <div className="p-6">
              <button onClick={() => setStep('identifier')} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 mb-4 transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Change
              </button>

              <h1 className="text-lg font-bold text-slate-900 font-display mb-1">Enter OTP</h1>
              <p className="text-sm text-slate-500 mb-1">
                Code sent to <span className="font-medium text-slate-700">{mask(identifier)}</span>
              </p>

              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-5">
                <svg className="w-3.5 h-3.5 text-amber-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <span className="text-xs text-amber-700">Demo — OTP: <span className="font-mono font-bold tracking-widest">{generatedOtp}</span></span>
              </div>

              <div className="flex gap-2 justify-center mb-4" onPaste={handleOtpPaste}>
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={el => { otpRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={e => handleOtpChange(i, e.target.value)}
                    onKeyDown={e => handleOtpKey(i, e)}
                    className={`w-11 h-12 text-center text-lg font-bold rounded-xl border-2 focus:outline-none transition-colors ${
                      otpError
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : digit
                        ? 'border-[#1e3a5f] bg-slate-50 text-slate-900'
                        : 'border-slate-300 text-slate-900 focus:border-[#1e3a5f]'
                    }`}
                  />
                ))}
              </div>

              {otpError && <p className="text-red-500 text-xs text-center mb-3">{otpError}</p>}

              <button onClick={verifyOtp} className="w-full py-3 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-semibold rounded-xl transition-colors mb-4">
                Verify & Continue
              </button>

              <div className="text-center">
                {resendCooldown > 0
                  ? <span className="text-xs text-slate-400">Resend in {resendCooldown}s</span>
                  : <button onClick={resendOtp} className="text-xs text-[#1e3a5f] hover:underline font-medium">Resend OTP</button>
                }
              </div>
            </div>
          )}

          {/* ── STEP 3: Name (new users only) ── */}
          {step === 'name' && (
            <div className="p-6">
              <div className="w-9 h-9 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-center mb-4">
                <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-lg font-bold text-slate-900 font-display mb-1">Your name</h1>
              <p className="text-sm text-slate-500 mb-6">
                We ask this once and remember it for future sign-ins.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                    Full Name
                  </label>
                  <input
                    autoFocus
                    type="text"
                    value={name}
                    onChange={e => { setName(e.target.value); setNameError(''); }}
                    onKeyDown={e => e.key === 'Enter' && submitName()}
                    placeholder="First and last name"
                    className={`w-full px-4 py-3 rounded-xl border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent ${
                      nameError ? 'border-red-400 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                  {nameError && <p className="text-red-500 text-xs mt-1.5">{nameError}</p>}
                </div>
                <button onClick={submitName} className="w-full py-3 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-semibold rounded-xl transition-colors">
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 4: Role (every login) ── */}
          {step === 'role' && (
            <div className="p-6" id="role-section" tabIndex={-1}>
              {existingUser && (
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-9 h-9 bg-[#1e3a5f] rounded-full flex items-center justify-center text-white font-bold text-sm">
                    {existingUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Welcome back, {existingUser.name.split(' ')[0]}</div>
                    <div className="text-xs text-slate-400">How are you signing in today?</div>
                  </div>
                </div>
              )}
              {!existingUser && (
                <>
                  <div className="w-9 h-9 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-center mb-4">
                    <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h1 className="text-lg font-bold text-slate-900 font-display mb-1">Choose your role</h1>
                  <p className="text-sm text-slate-500 mb-5">You can switch roles on each sign-in.</p>
                </>
              )}

              <div className="space-y-2.5 mb-5">
                {[
                  {
                    value: 'customer' as UserRole,
                    label: 'Customer',
                    desc: 'File a dispute and track its resolution',
                    icon: (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    ),
                  },
                  {
                    value: 'provider' as UserRole,
                    label: 'Service Provider',
                    desc: 'Respond to and resolve disputes assigned to you',
                    icon: (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    ),
                  },
                  {
                    value: 'admin' as UserRole,
                    label: 'Admin',
                    desc: isAdminSlotTaken() && !isAdminIdentifier(identifier)
                      ? 'Admin access is already taken'
                      : 'Manage all cases and oversee the platform',
                    icon: (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                    ),
                    disabled: isAdminSlotTaken() && !isAdminIdentifier(identifier),
                  },
                ].map(r => (
                  <label
                    key={r.value}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      r.disabled
                        ? 'opacity-40 cursor-not-allowed border-slate-200'
                        : role === r.value
                        ? 'border-[#1e3a5f] bg-slate-50 ring-1 ring-[#1e3a5f]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={r.value}
                      disabled={r.disabled}
                      checked={role === r.value}
                      onChange={() => { setRole(r.value); setRoleError(''); }}
                      className="mt-0.5 accent-[#1e3a5f]"
                    />
                    <div className={`mt-0.5 ${role === r.value ? 'text-[#1e3a5f]' : 'text-slate-400'}`}>
                      {r.icon}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-800">{r.label}</div>
                      <div className="text-xs text-slate-500">{r.desc}</div>
                    </div>
                  </label>
                ))}
              </div>

              {roleError && (
                <div className="flex gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
                  <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                  <p className="text-xs text-red-600">{roleError}</p>
                </div>
              )}

              <button onClick={submitRole} className="w-full py-3 bg-[#1e3a5f] hover:bg-[#152d4a] text-white text-sm font-semibold rounded-xl transition-colors">
                Sign In as {role === 'customer' ? 'Customer' : role === 'provider' ? 'Service Provider' : 'Admin'}
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400 mt-4 leading-relaxed">
          Prototype — data stored locally in your browser.<br />No real SMS or email is sent.
        </p>
      </div>
    </div>
  );
}
