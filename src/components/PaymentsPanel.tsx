import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  FileText,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  deleteAdvanceApi,
  recordPaymentApi,
  saveAdvanceApi,
  saveCycleApi,
  savePaymentsApi,
  undoPaymentApi,
} from '../lib/apiClient';
import {
  ComputedMemberShare,
  CycleShareSummary,
  formatCurrency,
  getNextCycleKey,
  resolveCycleFromKey,
  toDateStr,
} from '../lib/cycles';
import { downloadUnifiedPdfReport } from '../lib/reportExport';
import { ReceiptData, ThermalReceiptModal } from './ThermalReceiptModal';
import {
  AdvanceRecord,
  Bill,
  GlobalSettings,
  Member,
  MessCycle,
  PaymentRecord,
  PaymentTransaction,
} from '../types/mess';

interface PaymentsPanelProps {
  mode: 'payments' | 'advances';
  summary: CycleShareSummary;
  cycleKey: string;
  settings: GlobalSettings;
  cycleRecord: MessCycle | undefined;
  members: Member[];
  bills: Bill[];
  payments: PaymentRecord[];
  paymentTransactions: PaymentTransaction[];
  advances: AdvanceRecord[];
  uid: string;
  canWrite: boolean;
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export const PaymentsPanel: React.FC<PaymentsPanelProps> = ({
  mode,
  summary,
  cycleKey,
  settings,
  cycleRecord,
  members,
  bills,
  payments,
  paymentTransactions,
  advances,
  uid,
  canWrite,
  isSuperAdmin,
  onRefresh,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | 'due'>('all');
  const [syncing, setSyncing] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [payModal, setPayModal] = useState<ComputedMemberShare | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(toDateStr(new Date()));
  const [payMethod, setPayMethod] = useState('Cash');
  const [txRef, setTxRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [advModal, setAdvModal] = useState(false);
  const [advMemberId, setAdvMemberId] = useState(members[0]?.id ?? '');
  const [advAmount, setAdvAmount] = useState('');
  const [advDate, setAdvDate] = useState(toDateStr(new Date()));
  const [advCategory, setAdvCategory] = useState('Mess Advance');
  const [advNotes, setAdvNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  const currency = settings.currency;
  const cycleInfo = resolveCycleFromKey(cycleKey, settings.cycleStartDay);
  const nextCycleKey = getNextCycleKey(cycleKey);
  const isClosed = cycleRecord?.status === 'closed';
  const memberNameMap = new Map(members.map((m) => [m.id, m]));
  const shareByMember = new Map(summary.shares.map((s) => [s.memberId, s]));
  const paymentByMember = new Map(
    payments.filter((p) => p.cycleKey === cycleKey).map((p) => [p.memberId, p])
  );

  const visibleShares = summary.shares.filter((s) =>
    filterStatus === 'due' ? s.balance > 0.01 : true
  );

  const buildShortAttendance = (share?: ComputedMemberShare) =>
    share
      ? `${share.mealCount} Meals (${share.lunchCount}L · ${share.dinnerCount}D)`
      : '0 Meals (0L · 0D)';

  const openPaymentReceipt = (
    share: ComputedMemberShare,
    opts?: {
      receiptId?: string;
      date?: string;
      amountReceived?: number;
      appliedToDue?: number;
      overpayAmount?: number;
      nextCycle?: string;
      totalPaid?: number;
      balance?: number;
      method?: string;
      ref?: string;
    }
  ) => {
    const member = memberNameMap.get(share.memberId);
    if (!member) return;
    const payRec = paymentByMember.get(share.memberId);
    const latestTx = paymentTransactions.find(
      (t) => t.cycleKey === cycleKey && t.memberId === share.memberId
    );
    setActiveReceipt({
      kind: 'payment',
      receiptId: opts?.receiptId || latestTx?.id.slice(-8).toUpperCase() || `${cycleKey}-${share.memberId.slice(-4)}`,
      date: opts?.date || payRec?.paymentDate || toDateStr(new Date()),
      cycleLabel: cycleInfo.shortLabel,
      member,
      attendanceShort: buildShortAttendance(share),
      openingDue: share.openingDue,
      mealShare: share.mealShare,
      sharedExpenses: share.sharedExpenses,
      advanceApplied: share.advanceTotal,
      netDue: share.amountDue,
      amountReceived: opts?.amountReceived ?? (latestTx?.amountAdded ?? share.amountPaid),
      appliedToDue: opts?.appliedToDue ?? (latestTx?.appliedToDue ?? share.amountPaid),
      overpayAmount: opts?.overpayAmount ?? (latestTx?.overpayAmount ?? 0),
      nextCycleKey: opts?.nextCycle ?? nextCycleKey,
      totalPaidCycle: opts?.totalPaid ?? share.amountPaid,
      remainingBalance: opts?.balance ?? share.balance,
      method: opts?.method || payRec?.paymentMethod || 'Cash',
      transactionRef: opts?.ref || payRec?.transactionRef || '',
    });
  };

  const openAdvanceReceipt = (adv: AdvanceRecord) => {
    const member = memberNameMap.get(adv.memberId);
    if (!member) return;
    const share = shareByMember.get(adv.memberId);
    setActiveReceipt({
      kind: 'advance',
      receiptId: adv.id.slice(-8).toUpperCase(),
      date: adv.advanceDate,
      cycleLabel: cycleInfo.shortLabel,
      member,
      attendanceShort: buildShortAttendance(share),
      amountReceived: adv.amount,
      advanceCategory: adv.category,
      notes: adv.notes,
    });
  };

  const handleSyncShares = async () => {
    if (!canWrite || (isClosed && !isSuperAdmin)) return;
    setSyncing(true);
    setActionError(null);
    try {
      await savePaymentsApi(
        summary.shares.map((s) => {
          const ex = paymentByMember.get(s.memberId);
          return {
            memberId: s.memberId,
            linkedUid: s.linkedUid,
            cycleKey,
            openingDue: s.openingDue,
            mealShare: s.mealShare,
            sharedExpenses: s.sharedExpenses,
            amountDue: s.amountDue,
            amountPaid: ex?.amountPaid ?? 0,
            advanceApplied: s.advanceTotal,
            status: s.status,
            paymentDate: ex?.paymentDate ?? '',
            paymentMethod: ex?.paymentMethod ?? '',
            transactionRef: ex?.transactionRef ?? '',
            notes: ex?.notes ?? '',
          };
        })
      );
      await saveCycleApi({
        cycleKey,
        label: cycleInfo.label,
        startDate: cycleInfo.startDate,
        endDate: cycleInfo.endDate,
        status: isClosed ? 'closed' : 'open',
        totalExpense: summary.totalExpense,
        totalMeals: summary.totalMeals,
        mealRate: summary.mealRate,
        closedBy: cycleRecord?.closedBy ?? '',
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to sync shares.');
    } finally {
      setSyncing(false);
    }
  };

  const openRecordPayment = (share: ComputedMemberShare) => {
    setActionError(null);
    setPayModal(share);
    setPayAmount(String(Math.max(0, share.balance)));
    setPayDate(toDateStr(new Date()));
    setPayMethod('Cash');
    setTxRef('');
    setPayNotes('');
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setSaving(true);
    setActionError(null);
    try {
      const received = Math.max(0, Number(payAmount) || 0);
      const result = await recordPaymentApi({
        cycleKey,
        memberId: payModal.memberId,
        amountReceived: received,
        paymentDate: payDate,
        paymentMethod: payMethod,
        transactionRef: txRef,
        notes: payNotes,
      });

      const snapshotShare = payModal;
      setPayModal(null);
      await onRefresh();

      openPaymentReceipt(snapshotShare, {
        receiptId: result.transaction.id.slice(-8).toUpperCase(),
        date: payDate,
        amountReceived: received,
        appliedToDue: result.transaction.appliedToDue,
        overpayAmount: result.transaction.overpayAmount,
        nextCycle: result.nextCycleKey,
        totalPaid: result.payment.amountPaid,
        balance: Math.max(0, result.payment.amountDue - result.payment.amountPaid),
        method: payMethod,
        ref: txRef,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleUndoPayment = async (share: ComputedMemberShare) => {
    if (!canWrite) return;
    setUndoingId(share.memberId);
    setActionError(null);
    try {
      await undoPaymentApi({ cycleKey, memberId: share.memberId });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to undo payment.');
    } finally {
      setUndoingId(null);
    }
  };

  const handleCycleToggle = async () => {
    if (!isSuperAdmin) return;
    const nextStatus = isClosed ? 'open' : 'closed';
    await saveCycleApi({
      cycleKey,
      label: cycleInfo.label,
      startDate: cycleInfo.startDate,
      endDate: cycleInfo.endDate,
      status: nextStatus,
      totalExpense: summary.totalExpense,
      totalMeals: summary.totalMeals,
      mealRate: summary.mealRate,
      closedBy: nextStatus === 'closed' ? uid : '',
    });
    await onRefresh();
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = memberNameMap.get(advMemberId);
    if (!member) return;
    setSaving(true);
    try {
      const amt = Number(advAmount) || 0;
      const res = await saveAdvanceApi({
        memberId: member.id,
        linkedUid: member.linkedUid,
        amount: amt,
        advanceDate: advDate,
        category: advCategory,
        notes: advNotes,
      });
      setAdvModal(false);
      await onRefresh();
      openAdvanceReceipt(res.advance);
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'advances') {
    const cycleAdvances = advances.filter(
      (a) => a.advanceDate >= cycleInfo.startDate && a.advanceDate <= cycleInfo.endDate
    );
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Member Advances</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {cycleAdvances.length} deposits this cycle · Total{' '}
              {formatCurrency(
                cycleAdvances.reduce((acc, a) => acc + a.amount, 0),
                currency
              )}
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setAdvMemberId(members[0]?.id ?? '');
                setAdvAmount('');
                setAdvDate(toDateStr(new Date()));
                setAdvCategory('Mess Advance');
                setAdvNotes('');
                setAdvModal(true);
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Record Advance
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          {advances.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No member advances recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Member</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Category / Notes</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4 text-right">Receipt / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {advances.map((adv) => {
                    const m = memberNameMap.get(adv.memberId);
                    return (
                      <tr key={adv.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                          {m?.name || adv.memberId}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {adv.advanceDate}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {adv.category} {adv.notes ? `· ${adv.notes}` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(adv.amount, currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openAdvanceReceipt(adv)}
                              title="Thermal Receipt & WhatsApp"
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Receipt
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteAdvanceApi(adv.id);
                                  await onRefresh();
                                }}
                                aria-label="Delete advance"
                                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {advModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Record Advance</h2>
                <button
                  type="button"
                  onClick={() => setAdvModal(false)}
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveAdvance} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Member
                  </label>
                  <select
                    value={advMemberId}
                    onChange={(e) => setAdvMemberId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Amount ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={advAmount}
                      onChange={(e) => setAdvAmount(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={advDate}
                      onChange={(e) => setAdvDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={advCategory}
                    onChange={(e) => setAdvCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={advNotes}
                    onChange={(e) => setAdvNotes(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setAdvModal(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                  >
                    {saving ? 'Saving...' : 'Save & Receipt'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ThermalReceiptModal
          receipt={activeReceipt}
          settings={settings}
          onClose={() => setActiveReceipt(null)}
        />
      </motion.div>
    );
  }

  const enteredPayAmt = Math.max(0, Number(payAmount) || 0);
  const payOverpayPreview = payModal
    ? Math.max(0, Number((enteredPayAmt - Math.max(0, payModal.balance)).toFixed(2)))
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Payments &amp; Cycle Ledger
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {cycleInfo.label} · Status: {isClosed ? 'Closed' : 'Open'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                filterStatus === 'all'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Full Ledger
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('due')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                filterStatus === 'due'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Due List Only
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              downloadUnifiedPdfReport({ summary, cycleKey, settings, members, bills, advances })
            }
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-blue-600" />
            PDF Report
          </button>

          {canWrite && (!isClosed || isSuperAdmin) && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncShares}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              Sync Shares
            </button>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleCycleToggle}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              {isClosed ? <RotateCcw className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {isClosed ? 'Reopen' : 'Close Cycle'}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {visibleShares.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching payment records for this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4 text-right">Meals</th>
                  <th className="py-3.5 px-4 text-right">Meal Share</th>
                  <th className="py-3.5 px-4 text-right">Shared</th>
                  <th className="py-3.5 px-4 text-right">Carried / Adv</th>
                  <th className="py-3.5 px-4 text-right">Net Due</th>
                  <th className="py-3.5 px-4 text-right">Paid</th>
                  <th className="py-3.5 px-4 text-right">Balance</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {visibleShares.map((s) => {
                  const hasPaid = s.amountPaid > 0.009 || paymentTransactions.some((t) => t.cycleKey === cycleKey && t.memberId === s.memberId);
                  return (
                    <tr key={s.memberId} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{s.memberName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                          {s.status} {!s.isActive ? '· Inactive' : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {s.mealCount} ({s.lunchCount}L·{s.dinnerCount}D)
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                        {formatCurrency(s.mealShare, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                        {formatCurrency(s.sharedExpenses, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        +{s.openingDue.toFixed(2)} / -{s.advanceTotal.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(s.amountDue, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(s.amountPaid, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold">
                        <span
                          className={
                            s.balance > 0.01
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {formatCurrency(Math.max(0, s.balance), currency)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && s.balance > 0.01 && (
                            <button
                              type="button"
                              onClick={() => openRecordPayment(s)}
                              className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                            >
                              Record Pay
                            </button>
                          )}
                          {s.balance <= 0.01 && (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium px-1.5">
                              <CheckCircle2 className="w-4 h-4" /> Clear
                            </span>
                          )}
                          {hasPaid && (
                            <button
                              type="button"
                              onClick={() => openPaymentReceipt(s)}
                              title="View Receipt & Send on WhatsApp"
                              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Receipt
                            </button>
                          )}
                          {canWrite && hasPaid && (
                            <button
                              type="button"
                              disabled={undoingId === s.memberId}
                              onClick={() => handleUndoPayment(s)}
                              title="Undo last payment"
                              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 disabled:opacity-60"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              Undo
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Record Payment · {payModal.memberName}
                </h2>
                <p className="text-xs text-slate-500 font-mono">
                  Remaining Due: {formatCurrency(Math.max(0, payModal.balance), currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePayment} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Amount Received ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {payOverpayPreview > 0.009 && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
                  Overpayment of{' '}
                  <span className="font-bold font-mono">
                    {formatCurrency(payOverpayPreview, currency)}
                  </span>{' '}
                  will automatically be added as an advance for next cycle ({nextCycleKey}).
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Aani / Instant Pay">Aani / Instant Pay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="Optional ref #"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPayModal(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  {saving ? 'Recording...' : 'Confirm & Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ThermalReceiptModal
        receipt={activeReceipt}
        settings={settings}
        onClose={() => setActiveReceipt(null)}
      />
    </motion.div>
  );
};
