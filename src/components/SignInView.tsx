import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, KeyRound, Lock, LogIn, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { AppIcon } from './AppIcon';

interface SignInViewProps {
  onPasswordSignIn: (username: string, password: string) => Promise<void>;
  onMemberPinSignIn: (identifier: string, pinCode: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
  darkMode: boolean;
  onToggleDark: () => void;
  roomName?: string;
}

export const SignInView: React.FC<SignInViewProps> = ({
  onPasswordSignIn,
  onMemberPinSignIn,
  onGoogleSignIn,
  loading,
  error,
  darkMode,
  onToggleDark,
  roomName = 'Room 308',
}) => {
  const [loginMode, setLoginMode] = useState<'staff' | 'member'>('staff');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [memberIdentifier, setMemberIdentifier] = useState('');
  const [memberPin, setMemberPin] = useState('');

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    await onPasswordSignIn(username.trim(), password);
  };

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberIdentifier.trim() || !memberPin.trim()) return;
    await onMemberPinSignIn(memberIdentifier.trim(), memberPin.trim());
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/70 via-white to-slate-50 dark:from-[#0B1120] dark:via-[#0B1120] dark:to-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact Android-Style Top Bar */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <AppIcon size={32} roomName={roomName} />
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display">
              {roomName} Mess Manager
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label="Toggle dark mode"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Intro */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-4 text-center lg:text-left"
          >
            <p className="text-xs font-semibold tracking-wide text-blue-600 dark:text-blue-400">
              {roomName} · AED Billing · Cycle Day 10
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Simple, organized mess &amp; meal management.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto lg:mx-0">
              Track daily lunch and dinner attendance, weekly menus, shared bills, thermal WhatsApp receipts, and SQL backups in one clean blue-and-white app.
            </p>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Role-scoped access for Administrators, Staff &amp; Roommates</span>
            </div>
          </motion.div>

          {/* Right Android Sign-In Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-lg shadow-blue-950/5"
          >
            <div className="flex items-center gap-3.5 pb-5 mb-5 border-b border-slate-100 dark:border-slate-800">
              <AppIcon size={46} roomName={roomName} />
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Sign in to {roomName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Staff login or Roommate Member ID &amp; PIN
                </p>
              </div>
            </div>

            {/* Segmented Login Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-5">
              <button
                type="button"
                onClick={() => setLoginMode('staff')}
                className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                  loginMode === 'staff'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Admin / Staff
              </button>
              <button
                type="button"
                onClick={() => setLoginMode('member')}
                className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                  loginMode === 'member'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Member PIN View
              </button>
            </div>

            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {loginMode === 'staff' ? (
              <>
                <form onSubmit={handleStaffSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Username
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Enter username"
                        className="w-full min-h-[48px] pl-10 pr-3.5 text-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full min-h-[48px] pl-10 pr-11 text-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm shadow-blue-600/20 transition-all active:scale-[0.99] disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                  </button>
                </form>

                <div className="relative my-5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-3 bg-white dark:bg-slate-900 text-slate-400">or</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={loading}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-sm transition-colors disabled:opacity-60"
                >
                  <span>Continue with Google</span>
                </button>
              </>
            ) : (
              <form onSubmit={handleMemberSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Member ID or Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={memberIdentifier}
                      onChange={(e) => setMemberIdentifier(e.target.value)}
                      placeholder="e.g. mem_r308_01 or Tariq Al Mansoori"
                      className="w-full min-h-[48px] pl-10 pr-3.5 text-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Portal PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      inputMode="numeric"
                      value={memberPin}
                      onChange={(e) => setMemberPin(e.target.value)}
                      placeholder="Enter your PIN"
                      className="w-full min-h-[48px] pl-10 pr-3.5 text-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm shadow-blue-600/20 transition-all active:scale-[0.99] disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Opening Portal...' : 'Open Member View'}</span>
                </button>
              </form>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
};
