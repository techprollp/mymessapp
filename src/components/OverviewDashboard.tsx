import React from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  Plus,
  ReceiptText,
  Users,
  Utensils,
} from 'lucide-react';
import { CycleShareSummary, formatCurrency, isFoodCategory } from '../lib/cycles';
import {
  Bill,
  GlobalSettings,
  InventoryItem,
  Member,
  MessCycle,
  Notice,
  PanelId,
} from '../types/mess';

interface OverviewDashboardProps {
  settings: GlobalSettings;
  cycleLabel: string;
  cycleRecord: MessCycle | undefined;
  summary: CycleShareSummary;
  members: Member[];
  bills: Bill[];
  inventory: InventoryItem[];
  notices: Notice[];
  onNavigate: (panel: PanelId) => void;
  onSeedSample?: () => void;
  seeding?: boolean;
  canWrite: boolean;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  settings,
  cycleLabel,
  cycleRecord,
  summary,
  members,
  bills,
  inventory,
  notices,
  onNavigate,
  onSeedSample,
  seeding,
  canWrite,
}) => {
  const activeMembers = members.filter((m) => m.isActive);
  const cycleBills = bills.filter((b) => b.cycleKey === summary.cycleKey);
  const totalDue = summary.shares.reduce((acc, s) => acc + s.amountDue, 0);
  const totalCollected = summary.shares.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalPending = Math.max(0, totalDue - totalCollected);
  const lowInventory = inventory.filter((i) => i.status === 'low' || i.status === 'out');

  const categoryMap = new Map<string, number>();
  for (const b of cycleBills) {
    categoryMap.set(b.category, (categoryMap.get(b.category) ?? 0) + b.amount);
  }
  const categories = Array.from(categoryMap.entries()).sort((a, b) => b[1] - a[1]);

  const paidCount = summary.shares.filter((s) => s.status === 'paid').length;
  const partialCount = summary.shares.filter((s) => s.status === 'partial').length;
  const unpaidCount = summary.shares.filter((s) => s.status === 'unpaid').length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Android Hero / Cycle Header Card */}
      <div className="bg-gradient-to-br from-blue-600 to-blue-700 dark:from-blue-700 dark:to-blue-900 rounded-3xl p-5 sm:p-6 text-white shadow-md shadow-blue-600/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-100">
            Active Cycle · {cycleRecord?.status === 'closed' ? 'Closed' : 'Open'}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            {cycleLabel}
          </h1>
          <p className="text-xs text-blue-100/90 mt-1 font-mono tabular-nums">
            {activeMembers.length} active roommates · {summary.totalMeals} logged meals
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {members.length === 0 && canWrite && onSeedSample && (
            <button
              type="button"
              onClick={onSeedSample}
              disabled={seeding}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading Sample...' : 'Load Sample Data'}
            </button>
          )}
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-4 h-4" />
                Mark Meals
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bills')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Bill
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Cycle Expenses</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <ReceiptText className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrency(summary.totalExpense, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Food {formatCurrency(summary.totalFoodExpense, settings.currency)} · Shared{' '}
            {formatCurrency(summary.totalSharedExpense, settings.currency)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Meal Rate / Plate</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Utensils className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrency(summary.mealRate, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            {summary.totalMeals} logged meals this cycle
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Pending Member Dues</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrency(totalPending, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            Collected {formatCurrency(totalCollected, settings.currency)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Active Roommates</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {activeMembers.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {summary.totalCreditPending > 0
              ? `Credit due ${formatCurrency(summary.totalCreditPending, settings.currency)}`
              : 'All vendor credits clear'}
          </p>
        </div>
      </div>

      {/* Highlights */}
      {(lowInventory.length > 0 || summary.totalCreditPending > 0 || notices.some((n) => n.pinned)) && (
        <div className="bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/70 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-900 dark:text-blue-200">
            <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{settings.roomName} Highlights</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700 dark:text-slate-300">
            {lowInventory.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                <span className="font-semibold text-amber-700 dark:text-amber-400">Low Stock:</span>{' '}
                {lowInventory.map((i) => i.name).join(', ')}
              </button>
            )}
            {summary.totalCreditPending > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('bills')}
                className="text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                <span className="font-semibold text-blue-700 dark:text-blue-300">Open Credit Bills:</span>{' '}
                {formatCurrency(summary.totalCreditPending, settings.currency)} awaiting settlement
              </button>
            )}
            {notices
              .filter((n) => n.pinned)
              .slice(0, 1)
              .map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onNavigate('notices')}
                  className="text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">Pinned:</span> {n.title}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Analytics & Recent Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Expense by Category
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                Reports <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {categories.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No bills recorded in this cycle yet.
              </p>
            ) : (
              <div className="space-y-3.5">
                {categories.map(([cat, amount]) => {
                  const pct = summary.totalExpense > 0 ? Math.round((amount / summary.totalExpense) * 100) : 0;
                  return (
                    <div key={cat}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {cat} · {isFoodCategory(cat) ? 'Meal Pool' : 'Shared'}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                          {formatCurrency(amount, settings.currency)} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-5 mt-5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Payment Status
              </span>
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Ledger
              </button>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{paidCount} Paid</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">{partialCount} Partial</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-600 dark:text-red-400 font-semibold">{unpaidCount} Unpaid</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recent Bills
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {cycleBills.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                No bills logged for this cycle yet.
              </p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => onNavigate('bills')}
                  className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  Log First Bill
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Bill</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {cycleBills.slice(0, 7).map((bill) => (
                    <tr key={bill.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-white">{bill.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {bill.category} · Paid by {bill.paidBy || 'Pool'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {bill.billDate}
                      </td>
                      <td className="py-3 pr-4 text-xs whitespace-nowrap">
                        {bill.billType === 'credit' ? (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            Credit ({bill.creditStatus})
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">Debit</span>
                        )}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(bill.amount, settings.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
