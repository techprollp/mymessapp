import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { AppIcon } from './AppIcon';
import {
  CycleShareSummary,
  DEFAULT_MESS_RULES,
  formatCurrency,
  resolveCycleFromKey,
} from '../lib/cycles';
import {
  downloadUnifiedCsvReport,
  downloadUnifiedExcelReport,
  downloadUnifiedPdfReport,
} from '../lib/reportExport';
import { ActivityLog, AdvanceRecord, Bill, GlobalSettings, Member } from '../types/mess';

interface ReportsPanelProps {
  summary: CycleShareSummary;
  cycleKey: string;
  settings: GlobalSettings;
  members: Member[];
  bills: Bill[];
  advances: AdvanceRecord[];
  logs: ActivityLog[];
}

export const ReportsPanel: React.FC<ReportsPanelProps> = ({
  summary,
  cycleKey,
  settings,
  members,
  bills,
  advances,
  logs,
}) => {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const cycleInfo = resolveCycleFromKey(cycleKey, settings.cycleStartDay);
  const cycleBills = bills.filter((b) => b.cycleKey === cycleKey);
  const cycleAdvances = advances.filter(
    (a) => a.advanceDate >= cycleInfo.startDate && a.advanceDate <= cycleInfo.endDate
  );
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const rules =
    settings.messRules && settings.messRules.length > 0
      ? settings.messRules
      : DEFAULT_MESS_RULES;

  const totalDue = summary.shares.reduce((acc, s) => acc + s.amountDue, 0);
  const totalCollected = summary.shares.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalBalance = Math.max(0, totalDue - totalCollected);

  const exportInput = { summary, cycleKey, settings, members, bills, advances };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Unified Header + Single Download Report Menu */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <AppIcon size={40} roomName={settings.roomName} />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Single-Page Cycle Report
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.roomName} · {cycleInfo.label}
            </p>
          </div>
        </div>

        <div className="relative self-start sm:self-auto no-print">
          <button
            type="button"
            onClick={() => setExportMenuOpen((o) => !o)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download Report</span>
            <ChevronDown className="w-4 h-4" />
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-1.5 z-30 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  downloadUnifiedPdfReport(exportInput);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-left"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>PDF Report (.pdf)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  downloadUnifiedExcelReport(exportInput);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Excel Sheet (.xls)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  downloadUnifiedCsvReport(exportInput);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
              >
                <Download className="w-4 h-4 text-slate-500 shrink-0" />
                <span>CSV Table (.csv)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  window.print();
                }}
                className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
              >
                <Printer className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Print Single Page</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Food Pool</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-1">
            {formatCurrency(summary.totalFoodExpense, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.totalMeals} meals · {formatCurrency(summary.mealRate, settings.currency)}/plate
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Shared &amp; Utilities</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-1">
            {formatCurrency(summary.totalSharedExpense, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Total cycle: {formatCurrency(summary.totalExpense, settings.currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Collected vs Pending</p>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">
            {formatCurrency(totalCollected, settings.currency)}
          </p>
          <p className="text-xs text-red-600 dark:text-red-400 mt-1 font-mono tabular-nums">
            Pending: {formatCurrency(totalBalance, settings.currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Vendor Credit Due</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-1">
            {formatCurrency(summary.totalCreditPending, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {cycleAdvances.length} member advance(s)
          </p>
        </div>
      </div>

      {/* 1. Consolidated Member Ledger & Short-Form Attendance */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            1. Member Ledger &amp; Attendance Summary
          </h2>
          <span className="text-xs text-slate-500 font-mono">{summary.shares.length} members</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4 text-right">Attendance</th>
                <th className="py-3 px-4 text-right">Meal Share</th>
                <th className="py-3 px-4 text-right">Shared</th>
                <th className="py-3 px-4 text-right">Open / Adv</th>
                <th className="py-3 px-4 text-right">Net Due</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.shares.map((s) => (
                <tr key={s.memberId}>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    {s.memberName} {!s.isActive ? '(Inactive)' : ''}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {s.mealCount} ({s.lunchCount}L·{s.dinnerCount}D)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {s.mealShare.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {s.sharedExpenses.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                    +{s.openingDue.toFixed(0)} / -{s.advanceTotal.toFixed(0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {s.amountDue.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {s.amountPaid.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                    <span className={s.balance > 0.01 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      {Math.max(0, s.balance).toFixed(2)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Cycle Bills & Advances side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            2. Cycle Bills ({cycleBills.length})
          </h2>
          {cycleBills.length === 0 ? (
            <p className="text-xs text-slate-500">No bills recorded in this cycle.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {cycleBills.map((b) => (
                <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{b.title}</div>
                    <div className="text-slate-500">
                      {b.billDate} · {b.category} · {b.billType === 'credit' ? `Credit (${b.creditStatus})` : 'Debit'}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold">
                    {formatCurrency(b.amount, settings.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            3. Advances &amp; Mess Rules
          </h2>
          {cycleAdvances.length === 0 ? (
            <p className="text-xs text-slate-500">No advances recorded in this cycle.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {cycleAdvances.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {memberMap.get(a.memberId)?.name || a.memberId}
                    </div>
                    <div className="text-slate-500">
                      {a.advanceDate} · {a.category}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    +{formatCurrency(a.amount, settings.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-bold text-blue-700 dark:text-blue-300 mb-1.5">Mess Rules</p>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {rules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 4. Recent Activity Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          4. Recent Activity Log
        </h2>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No recent administrative actions logged.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {logs.slice(0, 12).map((log) => (
              <div key={log.id} className="py-2 flex items-center justify-between gap-4">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{log.action}</span>
                  <span className="text-slate-500 dark:text-slate-400"> · {log.details}</span>
                </div>
                <span className="text-slate-400 shrink-0">{log.actorEmail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};
