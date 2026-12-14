import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Download, Edit2, Lock, Plus, Search, Trash2, Unlock, X } from 'lucide-react';
import { deleteBillApi, saveBillApi } from '../lib/apiClient';
import { ALL_BILL_CATEGORIES, downloadCsv, formatCurrency, toDateStr } from '../lib/cycles';
import { Bill, Member } from '../types/mess';

interface BillsPanelProps {
  bills: Bill[];
  members: Member[];
  cycleKey: string;
  currency: string;
  uid: string;
  canWrite: boolean;
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export const BillsPanel: React.FC<BillsPanelProps> = ({
  bills,
  members,
  cycleKey,
  currency,
  canWrite,
  isSuperAdmin,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(ALL_BILL_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [billType, setBillType] = useState<'debit' | 'credit'>('debit');
  const [creditPaidAmount, setCreditPaidAmount] = useState('0');
  const [billDate, setBillDate] = useState(toDateStr(new Date()));
  const [paidBy, setPaidBy] = useState('');
  const [targetScope, setTargetScope] = useState<'all' | 'specific'>('all');
  const [targetMembers, setTargetMembers] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const cycleBills = bills.filter((b) => b.cycleKey === cycleKey);
  const filtered = cycleBills.filter((b) => {
    if (typeFilter !== 'all' && b.billType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        b.title.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.paidBy.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setCategory(ALL_BILL_CATEGORIES[0]);
    setAmount('');
    setBillType('debit');
    setCreditPaidAmount('0');
    setBillDate(toDateStr(new Date()));
    setPaidBy('');
    setTargetScope('all');
    setTargetMembers([]);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (b: Bill) => {
    setEditing(b);
    setTitle(b.title);
    setCategory(b.category);
    setAmount(String(b.amount));
    setBillType(b.billType);
    setCreditPaidAmount(String(b.creditPaidAmount));
    setBillDate(b.billDate);
    setPaidBy(b.paidBy);
    setTargetScope(b.targetScope);
    setTargetMembers(b.targetMembers ?? []);
    setNotes(b.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    const credPaid = billType === 'credit' ? Math.min(amt, Math.max(0, Number(creditPaidAmount) || 0)) : amt;
    const creditStatus: Bill['creditStatus'] =
      billType === 'debit'
        ? 'paid'
        : credPaid >= amt && amt > 0
          ? 'paid'
          : credPaid > 0
            ? 'partial'
            : 'unpaid';

    setSaving(true);
    try {
      await saveBillApi(editing?.id ?? null, {
        title,
        category,
        amount: amt,
        billType,
        creditStatus,
        creditPaidAmount: credPaid,
        creditPaidDate: creditStatus === 'paid' ? toDateStr(new Date()) : editing?.creditPaidDate ?? '',
        isLocked: editing?.isLocked ?? false,
        billDate,
        cycleKey,
        paidBy,
        notes,
        targetScope,
        targetMembers: targetScope === 'specific' ? targetMembers : [],
      });
      setModalOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const settleCreditBill = async (b: Bill) => {
    if (!canWrite) return;
    await saveBillApi(b.id, {
      ...b,
      creditStatus: 'paid',
      creditPaidAmount: b.amount,
      creditPaidDate: toDateStr(new Date()),
    });
    await onRefresh();
  };

  const toggleLock = async (b: Bill) => {
    if (!isSuperAdmin) return;
    await saveBillApi(b.id, { ...b, isLocked: !b.isLocked });
    await onRefresh();
  };

  const handleDelete = async (b: Bill) => {
    if (!canWrite || (b.isLocked && !isSuperAdmin)) return;
    await deleteBillApi(b.id);
    await onRefresh();
  };

  const toggleTargetMember = (memberId: string) => {
    setTargetMembers((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Bills &amp; Credits</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {filtered.length} bills · Total{' '}
            {formatCurrency(
              filtered.reduce((acc, b) => acc + b.amount, 0),
              currency
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `room308-bills-${cycleKey}.csv`,
                ['Date', 'Title', 'Category', 'Type', 'Credit Status', 'Paid By', 'Scope', 'Amount'],
                filtered.map((b) => [
                  b.billDate,
                  b.title,
                  b.category,
                  b.billType,
                  b.creditStatus,
                  b.paidBy,
                  b.targetScope,
                  b.amount,
                ])
              )
            }
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Bill
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bills, category, payer..."
            className="w-full min-h-[44px] pl-10 pr-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
          {(['all', 'debit', 'credit'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === t
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t === 'all' ? 'All Bills' : `${t} Bills`}
            </button>
          ))}
        </div>
      </div>

      {/* Bills Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No bills recorded for this cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Bill</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Scope</th>
                  <th className="py-3.5 px-4">Settlement</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  {canWrite && <th className="py-3.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((bill) => (
                  <tr key={bill.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {bill.isLocked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        <span>{bill.title}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {bill.category} · Paid by {bill.paidBy || 'Pool'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {bill.billDate}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {bill.targetScope === 'all' ? 'All active' : `${bill.targetMembers.length} selected`}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {bill.billType === 'debit' ? (
                        <span className="text-slate-600 dark:text-slate-300">Debit · Settled</span>
                      ) : (
                        <span
                          className={
                            bill.creditStatus === 'paid'
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          Credit · {bill.creditStatus} ({formatCurrency(bill.creditPaidAmount, currency)})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrency(bill.amount, currency)}
                    </td>
                    {canWrite && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {bill.billType === 'credit' && bill.creditStatus !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => settleCreditBill(bill)}
                              title="Mark Credit Settled"
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {(!bill.isLocked || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => openEdit(bill)}
                              aria-label={`Edit ${bill.title}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => toggleLock(bill)}
                              title={bill.isLocked ? 'Unlock Bill' : 'Lock Bill'}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {bill.isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                            </button>
                          )}
                          {(!bill.isLocked || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(bill)}
                              aria-label={`Delete ${bill.title}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bill Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit Bill' : 'Record New Bill'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bill Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Carrefour Weekly Groceries"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {ALL_BILL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Amount ({currency}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bill Date
                  </label>
                  <input
                    type="date"
                    required
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paid By
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    placeholder="Member name or Mess Pool"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bill Type
                  </label>
                  <select
                    value={billType}
                    onChange={(e) => setBillType(e.target.value as 'debit' | 'credit')}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="debit">Debit (Expense)</option>
                    <option value="credit">Credit (Vendor Tab)</option>
                  </select>
                </div>
                {billType === 'credit' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Credit Paid So Far ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={creditPaidAmount}
                      onChange={(e) => setCreditPaidAmount(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Scope
                </label>
                <div className="flex items-center gap-5 min-h-[40px] text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={targetScope === 'all'}
                      onChange={() => setTargetScope('all')}
                    />
                    All Active Members
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={targetScope === 'specific'}
                      onChange={() => setTargetScope('specific')}
                    />
                    Specific Members
                  </label>
                </div>

                {targetScope === 'specific' && (
                  <div className="mt-2 grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                    {members.map((m) => (
                      <label key={m.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={targetMembers.includes(m.id)}
                          onChange={() => toggleTargetMember(m.id)}
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
};
