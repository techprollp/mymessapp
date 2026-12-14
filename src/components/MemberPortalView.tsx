import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarCheck,
  Check,
  CreditCard,
  Moon,
  Pin,
  Sun,
  Utensils,
} from 'lucide-react';
import { saveAttendanceApi } from '../lib/apiClient';
import {
  DEFAULT_MESS_RULES,
  formatCurrency,
  getMemberCycleAttendanceCounts,
  resolveCycleFromKey,
  resolveEffectiveAttendanceForDate,
  toDateStr,
} from '../lib/cycles';
import { sanitizeSvg } from '../lib/svgTemplates';
import {
  AdvanceRecord,
  AttendanceRecord,
  GlobalSettings,
  InventoryItem,
  Member,
  MenuItem,
  MessCycle,
  Notice,
  PaymentRecord,
} from '../types/mess';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface MemberPortalViewProps {
  uid: string;
  displayName: string;
  settings: GlobalSettings;
  cycleKey: string;
  cycleRecord: MessCycle | undefined;
  linkedMember: Member | null;
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  advances: AdvanceRecord[];
  menuItems: MenuItem[];
  notices: Notice[];
  inventory: InventoryItem[];
  onRefresh: () => Promise<void>;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({
  displayName,
  settings,
  cycleKey,
  cycleRecord,
  linkedMember,
  attendance,
  payments,
  advances,
  menuItems,
  notices,
  inventory,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'overview' | 'menu' | 'notices' | 'inventory'>('overview');
  const [toggling, setToggling] = useState(false);

  const today = toDateStr(new Date());
  const cycleInfo = resolveCycleFromKey(cycleKey, settings.cycleStartDay);

  const myPayment = linkedMember
    ? payments.find((p) => p.memberId === linkedMember.id && p.cycleKey === cycleKey)
    : payments.find((p) => p.cycleKey === cycleKey);

  const myAttendance = linkedMember
    ? attendance.filter((a) => a.memberId === linkedMember.id)
    : attendance;

  const effectiveToday = linkedMember
    ? resolveEffectiveAttendanceForDate(linkedMember.id, today, myAttendance, linkedMember.joinDate)
    : { lunch: false, dinner: false, isExplicit: false, inheritedFrom: null };

  const myCounts = linkedMember
    ? getMemberCycleAttendanceCounts(linkedMember, cycleInfo, myAttendance, today)
    : { lunchCount: 0, dinnerCount: 0, totalMeals: 0 };
  const myMealsCount = myCounts.totalMeals;

  const myAdvancesTotal = advances
    .filter(
      (a) =>
        (!linkedMember || a.memberId === linkedMember.id) &&
        a.advanceDate >= cycleInfo.startDate &&
        a.advanceDate <= cycleInfo.endDate
    )
    .reduce((acc, a) => acc + a.amount, 0);

  const toggleMyMeal = async (meal: 'lunch' | 'dinner') => {
    if (!linkedMember) return;
    setToggling(true);
    try {
      await saveAttendanceApi({
        memberId: linkedMember.id,
        attendDate: today,
        lunch: meal === 'lunch' ? !effectiveToday.lunch : effectiveToday.lunch,
        dinner: meal === 'dinner' ? !effectiveToday.dinner : effectiveToday.dinner,
      });
      await onRefresh();
    } finally {
      setToggling(false);
    }
  };

  const todayDayIdx = new Date().getDay();
  const todayLunch = menuItems.find((m) => m.dayOfWeek === todayDayIdx && m.mealType === 'lunch');
  const todayDinner = menuItems.find((m) => m.dayOfWeek === todayDayIdx && m.mealType === 'dinner');
  const sortedNotices = [...notices].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const rules =
    settings.messRules && settings.messRules.length > 0
      ? settings.messRules
      : DEFAULT_MESS_RULES;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Header + Portal Sub-Nav */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            Member Portal · {cycleInfo.shortLabel}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Welcome, {linkedMember?.name || displayName}
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start overflow-x-auto max-w-full">
          {(
            [
              { id: 'overview', label: 'My Status' },
              { id: 'menu', label: 'Weekly Menu' },
              { id: 'notices', label: 'Notices' },
              { id: 'inventory', label: 'Pantry' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          {!linkedMember && (
            <div className="bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-2xl p-4 text-sm text-slate-700 dark:text-slate-200">
              Your account is not yet linked to a {settings.roomName} roommate profile. Ask an Administrator to link your account in <span className="font-semibold">Settings &gt; Users</span> to view personal dues and mark daily meals.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                <span>Balance Due</span>
                <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {formatCurrency(
                  myPayment ? Math.max(0, myPayment.amountDue - myPayment.amountPaid) : 0,
                  settings.currency
                )}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 capitalize">
                Status: {myPayment?.status ?? 'Pending sync'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                <span>My Cycle Meals</span>
                <CalendarCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {myMealsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
                {myCounts.lunchCount}L · {myCounts.dinnerCount}D · Rate{' '}
                {formatCurrency(cycleRecord?.mealRate ?? settings.defaultMealCost, settings.currency)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                <span>Advances</span>
                <Utensils className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {formatCurrency(myAdvancesTotal, settings.currency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Auto-deducted from due
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                <span>Room Cycle Total</span>
                <Utensils className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {formatCurrency(cycleRecord?.totalExpense ?? 0, settings.currency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {cycleRecord?.totalMeals ?? 0} total room meals
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                Today&apos;s Meals ({today})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                {linkedMember
                  ? effectiveToday.isExplicit
                    ? 'Tap to confirm your lunch or dinner attendance.'
                    : effectiveToday.inheritedFrom
                    ? `Continuing attendance from ${effectiveToday.inheritedFrom}. Tap to update.`
                    : 'Tap to confirm your lunch or dinner attendance.'
                  : 'Available once linked to a member record.'}
              </p>

              <div className="grid grid-cols-2 gap-3.5">
                <button
                  type="button"
                  disabled={!linkedMember || toggling}
                  onClick={() => toggleMyMeal('lunch')}
                  className={`min-h-[84px] p-4 rounded-2xl border text-left transition-colors ${
                    effectiveToday.lunch
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  } disabled:opacity-60`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Sun className="w-4 h-4" />
                    {effectiveToday.lunch && <Check className="w-4 h-4" />}
                  </div>
                  <div className="text-sm font-bold">Lunch</div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {effectiveToday.lunch ? 'Present' : 'Absent'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!linkedMember || toggling}
                  onClick={() => toggleMyMeal('dinner')}
                  className={`min-h-[84px] p-4 rounded-2xl border text-left transition-colors ${
                    effectiveToday.dinner
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  } disabled:opacity-60`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Moon className="w-4 h-4" />
                    {effectiveToday.dinner && <Check className="w-4 h-4" />}
                  </div>
                  <div className="text-sm font-bold">Dinner</div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {effectiveToday.dinner ? 'Present' : 'Absent'}
                  </div>
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                Today&apos;s Menu · {DAYS[todayDayIdx]}
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <div className="py-3">
                  <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Lunch</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {todayLunch?.menuName || 'Chef choice / Not updated'}
                  </p>
                  {todayLunch?.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{todayLunch.description}</p>
                  )}
                </div>
                <div className="py-3">
                  <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Dinner</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {todayDinner?.menuName || 'Chef choice / Not updated'}
                  </p>
                  {todayDinner?.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{todayDinner.description}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Mess Rules &amp; Guidelines
            </h2>
            <ol className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
              {rules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS.map((dayName, idx) => {
            const l = menuItems.find((m) => m.dayOfWeek === idx && m.mealType === 'lunch');
            const d = menuItems.find((m) => m.dayOfWeek === idx && m.mealType === 'dinner');
            return (
              <div key={dayName} className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
                <h3 className="font-bold text-slate-900 dark:text-white pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  {dayName}
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <div className="py-3">
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Lunch</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{l?.menuName || '—'}</p>
                  </div>
                  <div className="py-3">
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Dinner</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{d?.menuName || '—'}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sortedNotices.map((n) => (
            <div key={n.id} className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                <span className="capitalize font-semibold text-blue-600 dark:text-blue-400">{n.priority}</span>
                {n.pinned && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1"><Pin className="w-3 h-3" /> Pinned</span>
                  </>
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{n.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 whitespace-pre-line">{n.body}</p>
              {n.svgGraphic && (
                <div
                  className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 p-2"
                  dangerouslySetInnerHTML={{ __html: sanitizeSvg(n.svgGraphic) }}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'inventory' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Item</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">Stock</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {inventory.map((i) => (
                <tr key={i.id}>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">{i.name}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">{i.category}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">{i.quantity} {i.unit}</td>
                  <td className="py-3.5 px-4 text-xs font-semibold">
                    {i.status === 'ok' ? 'In Stock' : i.status === 'low' ? 'Low Stock' : 'Out'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
};
