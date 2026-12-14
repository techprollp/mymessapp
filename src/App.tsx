/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  CreditCard,
  Home,
  LogOut,
  Menu,
  Moon,
  ReceiptText,
  Settings,
  Sun,
  UserCircle2,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AppIcon } from './components/AppIcon';
import { AttendancePanel } from './components/AttendancePanel';
import { BillsPanel } from './components/BillsPanel';
import { DailyBackupModal } from './components/DailyBackupModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryPanel } from './components/InventoryPanel';
import { LayerStudioPanel } from './components/LayerStudioPanel';
import { MemberPortalView } from './components/MemberPortalView';
import { MembersPanel } from './components/MembersPanel';
import { MenuPanel } from './components/MenuPanel';
import { NoticesPanel } from './components/NoticesPanel';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PaymentsPanel } from './components/PaymentsPanel';
import { ReportsPanel } from './components/ReportsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SignInView } from './components/SignInView';
import {
  downloadSqlBackup,
  fetchMessState,
  loginWithGoogleToken,
  loginWithMemberPin,
  loginWithPassword,
  seedSampleApi,
  setAuthToken,
} from './lib/apiClient';
import {
  calculateCycleShares,
  DEFAULT_SETTINGS,
  getMessCycle,
  listRecentCycles,
  toDateStr,
} from './lib/cycles';
import { downloadUnifiedPdfReport } from './lib/reportExport';
import { auth, googleProvider } from './lib/firebase';
import {
  ActivityLog,
  AdvanceRecord,
  AppUser,
  AttendanceRecord,
  Bill,
  GlobalSettings,
  InventoryItem,
  Member,
  MenuItem,
  MessCycle,
  Notice,
  PanelId,
  PaymentRecord,
  PaymentTransaction,
} from './types/mess';

type MainSectionId = 'home' | 'meals' | 'bills' | 'payments' | 'room' | 'settings';

const MAIN_NAV: Array<{
  id: MainSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'meals', label: 'Meals', icon: UtensilsCrossed },
  { id: 'bills', label: 'Bills', icon: ReceiptText },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'room', label: 'Room', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings, adminOnly: true },
];

function AppShell() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('r308_theme');
    return saved ? saved === 'dark' : false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('r308_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'admin' | 'member'>('admin');
  const [section, setSection] = useState<MainSectionId>('home');
  const [mealsTab, setMealsTab] = useState<'attendance' | 'menu'>('attendance');
  const [billsTab, setBillsTab] = useState<'bills' | 'advances'>('bills');
  const [paymentsTab, setPaymentsTab] = useState<'payments' | 'reports'>('payments');
  const [roomTab, setRoomTab] = useState<'members' | 'inventory' | 'notices' | 'studio'>('members');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);
  const [selectedCycleKey, setSelectedCycleKey] = useState<string>(() =>
    getMessCycle(new Date(), DEFAULT_SETTINGS.cycleStartDay).cycleKey
  );
  const [members, setMembers] = useState<Member[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [cycles, setCycles] = useState<MessCycle[]>([]);
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [dailyBackupOpen, setDailyBackupOpen] = useState(false);
  const [dailyBackupBusy, setDailyBackupBusy] = useState(false);

  const isStaffOrAdmin = Boolean(
    currentUser && ['admin', 'manager', 'staff', 'viewer'].includes(currentUser.role)
  );
  const isSuperAdmin = Boolean(currentUser && currentUser.role === 'admin');
  const canWrite = Boolean(
    currentUser && ['admin', 'manager', 'staff'].includes(currentUser.role)
  );

  const loadWorkspace = useCallback(async () => {
    setDataLoading(true);
    try {
      const state = await fetchMessState();
      setCurrentUser(state.user);
      setUsersList(state.users);
      setMembers(state.members);
      setAttendance(state.attendance);
      setMenuItems(state.menuItems);
      setBills(state.bills);
      setPayments(state.payments);
      setPaymentTransactions(state.paymentTransactions ?? []);
      setAdvances(state.advances);
      setInventory(state.inventory);
      setNotices(state.notices);
      setCycles(state.cycles);
      setSettings(state.settings);
      setLogs(state.activityLogs);
      const currentCycle = getMessCycle(new Date(), state.settings.cycleStartDay).cycleKey;
      setSelectedCycleKey((prev) => prev || currentCycle);
      if (state.user.role === 'admin') {
        const todayKey = toDateStr(new Date());
        if (localStorage.getItem('r308_last_backup_popup') !== todayKey) {
          setDailyBackupOpen(true);
        }
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  const handlePasswordSignIn = async (username: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { token, user } = await loginWithPassword(username, password);
      setAuthToken(token);
      setCurrentUser(user);
      setViewMode(['admin', 'manager', 'staff', 'viewer'].includes(user.role) ? 'admin' : 'member');
      setSection('home');
      await loadWorkspace();
    } catch (err) {
      setAuthToken(null);
      setAuthError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleMemberPinSignIn = async (identifier: string, pinCode: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { token, user } = await loginWithMemberPin(identifier, pinCode);
      setAuthToken(token);
      setCurrentUser(user);
      setViewMode('member');
      await loadWorkspace();
    } catch (err) {
      setAuthToken(null);
      setAuthError(err instanceof Error ? err.message : 'Invalid Member ID or PIN.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const { token, user } = await loginWithGoogleToken(idToken);
      setAuthToken(token);
      setCurrentUser(user);
      setViewMode(['admin', 'manager', 'staff', 'viewer'].includes(user.role) ? 'admin' : 'member');
      setSection('home');
      await loadWorkspace();
    } catch (err) {
      setAuthToken(null);
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    setCurrentUser(null);
    setMobileMenuOpen(false);
    try {
      await signOut(auth);
    } catch {
      // ignore if signed in purely via password
    }
  };

  const handleSeedSample = async () => {
    if (!canWrite) return;
    setSeeding(true);
    try {
      await seedSampleApi();
      await loadWorkspace();
    } finally {
      setSeeding(false);
    }
  };

  const navigateFromLegacyPanel = useCallback((panel: PanelId) => {
    switch (panel) {
      case 'dashboard':
        setSection('home');
        break;
      case 'attendance':
        setSection('meals');
        setMealsTab('attendance');
        break;
      case 'menu':
        setSection('meals');
        setMealsTab('menu');
        break;
      case 'bills':
        setSection('bills');
        setBillsTab('bills');
        break;
      case 'advances':
        setSection('bills');
        setBillsTab('advances');
        break;
      case 'payments':
        setSection('payments');
        setPaymentsTab('payments');
        break;
      case 'reports':
        setSection('payments');
        setPaymentsTab('reports');
        break;
      case 'members':
        setSection('room');
        setRoomTab('members');
        break;
      case 'inventory':
        setSection('room');
        setRoomTab('inventory');
        break;
      case 'notices':
        setSection('room');
        setRoomTab('notices');
        break;
      case 'studio':
        setSection('room');
        setRoomTab('studio');
        break;
      case 'settings':
        setSection('settings');
        break;
    }
  }, []);

  const recentCycles = useMemo(
    () => listRecentCycles(6, settings.cycleStartDay),
    [settings.cycleStartDay]
  );

  const activeCycleInfo = useMemo(
    () => recentCycles.find((c) => c.cycleKey === selectedCycleKey) ?? recentCycles[0],
    [recentCycles, selectedCycleKey]
  );

  const prevCycleKey = useMemo(() => {
    const idx = recentCycles.findIndex((c) => c.cycleKey === selectedCycleKey);
    return idx >= 0 && idx + 1 < recentCycles.length ? recentCycles[idx + 1].cycleKey : '';
  }, [recentCycles, selectedCycleKey]);

  const shareSummary = useMemo(
    () =>
      calculateCycleShares({
        cycleKey: selectedCycleKey,
        cycleStartDay: settings.cycleStartDay,
        members,
        bills,
        attendance,
        advances,
        existingPayments: payments.filter((p) => p.cycleKey === selectedCycleKey),
        previousPayments: prevCycleKey
          ? payments.filter((p) => p.cycleKey === prevCycleKey)
          : [],
        defaultMealCost: settings.defaultMealCost,
      }),
    [selectedCycleKey, prevCycleKey, settings, members, bills, attendance, advances, payments]
  );

  const activeCycleRecord = useMemo(
    () => cycles.find((c) => c.cycleKey === selectedCycleKey),
    [cycles, selectedCycleKey]
  );

  const linkedMember = useMemo(() => {
    if (!currentUser) return null;
    return (
      members.find(
        (m) => m.id === currentUser.linkedMemberId || m.linkedUid === currentUser.id
      ) ?? null
    );
  }, [members, currentUser]);

  const visibleSideNav = useMemo(
    () => MAIN_NAV.filter((item) => !item.adminOnly || isSuperAdmin),
    [isSuperAdmin]
  );

  const mobileBottomNav = useMemo(
    () => MAIN_NAV.filter((item) => !item.adminOnly),
    []
  );

  if (!currentUser) {
    return (
      <SignInView
        onPasswordSignIn={handlePasswordSignIn}
        onMemberPinSignIn={handleMemberPinSignIn}
        onGoogleSignIn={handleGoogleSignIn}
        loading={authLoading}
        error={authError}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        roomName={settings.roomName}
      />
    );
  }

  const activeNavLabel =
    viewMode === 'member'
      ? 'Member Portal'
      : MAIN_NAV.find((i) => i.id === section)?.label ?? 'Home';

  const noopLog = () => {};

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Android Navigation Rail / Drawer */}
      {isStaffOrAdmin && viewMode === 'admin' && (
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
            <AppIcon size={36} roomName={settings.roomName} />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate font-display">
                {settings.roomName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Mess Manager
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
            {visibleSideNav.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full min-h-[46px] flex items-center gap-3.5 px-4 rounded-2xl text-sm font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-400'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
                {(currentUser.fullName || currentUser.username).slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {currentUser.fullName || currentUser.username}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                  {currentUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Android Navigation Drawer */}
      {mobileMenuOpen && isStaffOrAdmin && viewMode === 'admin' && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10 rounded-r-3xl">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppIcon size={32} roomName={settings.roomName} />
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {settings.roomName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
              {visibleSideNav.map((item) => {
                const Icon = item.icon;
                const isActive = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[46px] flex items-center gap-3.5 px-4 rounded-2xl text-sm font-semibold ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {currentUser.fullName}
                </p>
                <p className="text-xs text-slate-500 capitalize">@{currentUser.username} · {currentUser.role}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Android Top App Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {isStaffOrAdmin && viewMode === 'admin' ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-2xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
            ) : (
              <AppIcon size={30} roomName={settings.roomName} className="shrink-0" />
            )}

            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden sm:inline">{settings.roomName}</span>
              <span className="hidden sm:inline mx-2 text-slate-300 dark:text-slate-700">/</span>
              <span className="font-bold text-slate-900 dark:text-white text-base sm:text-sm">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedCycleKey}
              onChange={(e) => setSelectedCycleKey(e.target.value)}
              aria-label="Select billing cycle"
              className="hidden sm:block min-h-[38px] px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 font-mono"
            >
              {recentCycles.map((c) => (
                <option key={c.cycleKey} value={c.cycleKey}>
                  {c.shortLabel} ({c.cycleKey})
                </option>
              ))}
            </select>

            {isStaffOrAdmin && (
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'admin' ? 'member' : 'admin'))}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap shrink-0"
              >
                <UserCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {viewMode === 'admin' ? 'Member View' : 'Admin Console'}
                </span>
                <span className="sm:hidden">
                  {viewMode === 'admin' ? 'Portal' : 'Admin'}
                </span>
              </button>
            )}

            {isSuperAdmin && viewMode === 'admin' && (
              <button
                type="button"
                onClick={() => setSection('settings')}
                aria-label="Settings"
                className={`lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border ${
                  section === 'settings'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle dark mode"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {(!isStaffOrAdmin || viewMode === 'member') && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            )}
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {dataLoading && members.length === 0 && bills.length === 0 ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-28 bg-blue-100/70 dark:bg-slate-800 rounded-3xl" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl" />
                ))}
              </div>
            </div>
          ) : viewMode === 'member' || !isStaffOrAdmin ? (
            <MemberPortalView
              uid={currentUser.id}
              displayName={currentUser.fullName || currentUser.username}
              settings={settings}
              cycleKey={selectedCycleKey}
              cycleRecord={activeCycleRecord}
              linkedMember={linkedMember}
              attendance={attendance}
              payments={payments}
              advances={advances}
              menuItems={menuItems}
              notices={notices}
              inventory={inventory}
              onRefresh={loadWorkspace}
            />
          ) : (
            <div className="space-y-5">
              {section === 'home' && (
                <OverviewDashboard
                  settings={settings}
                  cycleLabel={activeCycleInfo.label}
                  cycleRecord={activeCycleRecord}
                  summary={shareSummary}
                  members={members}
                  bills={bills}
                  inventory={inventory}
                  notices={notices}
                  onNavigate={navigateFromLegacyPanel}
                  onSeedSample={handleSeedSample}
                  seeding={seeding}
                  canWrite={canWrite}
                />
              )}

              {section === 'meals' && (
                <>
                  <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <button
                      type="button"
                      onClick={() => setMealsTab('attendance')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        mealsTab === 'attendance'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Daily Attendance
                    </button>
                    <button
                      type="button"
                      onClick={() => setMealsTab('menu')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        mealsTab === 'menu'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Weekly Menu
                    </button>
                  </div>

                  {mealsTab === 'attendance' ? (
                    <AttendancePanel
                      members={members}
                      attendance={attendance}
                      cycleKey={selectedCycleKey}
                      cycleStartDay={settings.cycleStartDay}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  ) : (
                    <MenuPanel
                      menuItems={menuItems}
                      currency={settings.currency}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                </>
              )}

              {section === 'bills' && (
                <>
                  <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <button
                      type="button"
                      onClick={() => setBillsTab('bills')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        billsTab === 'bills'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Bills &amp; Credits
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillsTab('advances')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        billsTab === 'advances'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Advances
                    </button>
                  </div>

                  {billsTab === 'bills' ? (
                    <BillsPanel
                      bills={bills}
                      members={members}
                      cycleKey={selectedCycleKey}
                      currency={settings.currency}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      isSuperAdmin={isSuperAdmin}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  ) : (
                    <PaymentsPanel
                      mode="advances"
                      summary={shareSummary}
                      cycleKey={selectedCycleKey}
                      settings={settings}
                      cycleRecord={activeCycleRecord}
                      members={members}
                      bills={bills}
                      payments={payments}
                      paymentTransactions={paymentTransactions}
                      advances={advances}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      isSuperAdmin={isSuperAdmin}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                </>
              )}

              {section === 'payments' && (
                <>
                  <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <button
                      type="button"
                      onClick={() => setPaymentsTab('payments')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        paymentsTab === 'payments'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Payments &amp; Dues
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentsTab('reports')}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        paymentsTab === 'reports'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Reports &amp; Logs
                    </button>
                  </div>

                  {paymentsTab === 'payments' ? (
                    <PaymentsPanel
                      mode="payments"
                      summary={shareSummary}
                      cycleKey={selectedCycleKey}
                      settings={settings}
                      cycleRecord={activeCycleRecord}
                      members={members}
                      bills={bills}
                      payments={payments}
                      paymentTransactions={paymentTransactions}
                      advances={advances}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      isSuperAdmin={isSuperAdmin}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  ) : (
                    <ReportsPanel
                      summary={shareSummary}
                      cycleKey={selectedCycleKey}
                      settings={settings}
                      members={members}
                      bills={bills}
                      advances={advances}
                      logs={logs}
                    />
                  )}
                </>
              )}

              {section === 'room' && (
                <>
                  <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-x-auto max-w-full">
                    {(
                      [
                        { id: 'members', label: 'Roommates' },
                        { id: 'inventory', label: 'Pantry' },
                        { id: 'notices', label: 'Notices' },
                        { id: 'studio', label: 'Flyer Studio' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setRoomTab(t.id)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          roomTab === t.id
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {roomTab === 'members' && (
                    <MembersPanel
                      members={members}
                      settings={settings}
                      canWrite={canWrite}
                      isSuperAdmin={isSuperAdmin}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                  {roomTab === 'inventory' && (
                    <InventoryPanel
                      inventory={inventory}
                      uid={currentUser.id}
                      canWrite={canWrite}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                  {roomTab === 'notices' && (
                    <NoticesPanel
                      notices={notices}
                      uid={currentUser.id}
                      authorName={currentUser.fullName || currentUser.username}
                      canWrite={canWrite}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                  {roomTab === 'studio' && (
                    <LayerStudioPanel
                      uid={currentUser.id}
                      authorName={currentUser.fullName || currentUser.username}
                      canWrite={canWrite}
                      onRefresh={loadWorkspace}
                      onLog={noopLog}
                    />
                  )}
                </>
              )}

              {section === 'settings' && isSuperAdmin && (
                <SettingsPanel
                  settings={settings}
                  users={usersList}
                  members={members}
                  currentUserId={currentUser.id}
                  isSuperAdmin={isSuperAdmin}
                  onRefresh={loadWorkspace}
                  onSeedSample={handleSeedSample}
                  seeding={seeding}
                />
              )}
            </div>
          )}
        </main>

        {/* Android Material 3 Bottom Navigation Bar (Mobile < lg) */}
        {isStaffOrAdmin && viewMode === 'admin' && (
          <nav
            aria-label="Primary mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200/80 dark:border-slate-800 px-2 flex items-center justify-around"
          >
            {mobileBottomNav.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="flex flex-col items-center justify-center min-w-[56px] min-h-[48px] gap-0.5 text-[11px] font-semibold"
                >
                  <div
                    className={`px-3.5 py-1 rounded-full transition-colors ${
                      isActive
                        ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={
                      isActive
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Daily Backup Reminder Popup (Admin only, once per day) */}
      <DailyBackupModal
        open={dailyBackupOpen && isSuperAdmin}
        todayStr={toDateStr(new Date())}
        settings={settings}
        memberCount={members.length}
        billCount={bills.length}
        busy={dailyBackupBusy}
        onDownloadSql={async () => {
          setDailyBackupBusy(true);
          try {
            await downloadSqlBackup();
          } finally {
            setDailyBackupBusy(false);
          }
        }}
        onDownloadPdf={() =>
          downloadUnifiedPdfReport({
            summary: shareSummary,
            cycleKey: selectedCycleKey,
            settings,
            members,
            bills,
            advances,
          })
        }
        onDismiss={() => {
          localStorage.setItem('r308_last_backup_popup', toDateStr(new Date()));
          setDailyBackupOpen(false);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
