import React from 'react';
import { Printer, Send, X } from 'lucide-react';
import { AppIcon } from './AppIcon';
import { buildWhatsAppUrl, DEFAULT_MESS_RULES, formatCurrency } from '../lib/cycles';
import type { GlobalSettings, Member } from '../types/mess';

export interface ReceiptData {
  kind: 'payment' | 'advance';
  receiptId: string;
  date: string;
  cycleLabel: string;
  member: Member;
  attendanceShort: string;
  // Payment fields
  openingDue?: number;
  mealShare?: number;
  sharedExpenses?: number;
  advanceApplied?: number;
  netDue?: number;
  amountReceived: number;
  appliedToDue?: number;
  overpayAmount?: number;
  nextCycleKey?: string;
  totalPaidCycle?: number;
  remainingBalance?: number;
  method?: string;
  transactionRef?: string;
  // Advance fields
  advanceCategory?: string;
  notes?: string;
}

interface ThermalReceiptModalProps {
  receipt: ReceiptData | null;
  settings: GlobalSettings;
  onClose: () => void;
}

export function buildReceiptWhatsAppMessage(receipt: ReceiptData, settings: GlobalSettings): string {
  const cur = settings.currency;
  const rules =
    settings.messRules && settings.messRules.length > 0
      ? settings.messRules
      : DEFAULT_MESS_RULES;

  if (receipt.kind === 'advance') {
    return [
      `*${settings.roomName} — ADVANCE RECEIPT*`,
      `Receipt #: ${receipt.receiptId}`,
      `Date: ${receipt.date}`,
      `Member: ${receipt.member.name} (${receipt.member.id})`,
      `Bed: ${receipt.member.roomBed || settings.roomName}`,
      `Attendance (${receipt.cycleLabel}): ${receipt.attendanceShort}`,
      `--------------------------------`,
      `Advance Amount: *${formatCurrency(receipt.amountReceived, cur)}*`,
      `Category: ${receipt.advanceCategory || 'Mess Advance'}`,
      receipt.notes ? `Notes: ${receipt.notes}` : '',
      `--------------------------------`,
      `Status: *ADVANCE CREDITED*`,
      `Rule 1: ${rules[0] || ''}`,
      `Thank you!`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `*${settings.roomName} — PAYMENT RECEIPT*`,
    `Receipt #: ${receipt.receiptId}`,
    `Cycle: ${receipt.cycleLabel}`,
    `Date: ${receipt.date}`,
    `Member: ${receipt.member.name} (${receipt.member.id})`,
    `Bed: ${receipt.member.roomBed || settings.roomName}`,
    `Attendance: ${receipt.attendanceShort}`,
    `--------------------------------`,
    `Net Cycle Due: ${formatCurrency(receipt.netDue ?? 0, cur)}`,
    `Paid Now: *${formatCurrency(receipt.amountReceived, cur)}* (${receipt.method || 'Cash'})`,
    receipt.overpayAmount && receipt.overpayAmount > 0
      ? `Next Cycle Advance (${receipt.nextCycleKey}): +${formatCurrency(receipt.overpayAmount, cur)}`
      : '',
    `Total Paid: ${formatCurrency(receipt.totalPaidCycle ?? 0, cur)}`,
    `Remaining Balance: *${formatCurrency(Math.max(0, receipt.remainingBalance ?? 0), cur)}*`,
    receipt.transactionRef ? `Ref: ${receipt.transactionRef}` : '',
    `--------------------------------`,
    `Status: ${(receipt.remainingBalance ?? 0) <= 0.01 ? '*PAID IN FULL*' : '*PARTIAL PAYMENT*'}`,
    `Thank you!`,
  ]
    .filter(Boolean)
    .join('\n');
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  receipt,
  settings,
  onClose,
}) => {
  if (!receipt) return null;

  const waMessage = buildReceiptWhatsAppMessage(receipt, settings);
  const waUrl = buildWhatsAppUrl(
    receipt.member.contact?.phone,
    settings.whatsappPrefix,
    waMessage
  );
  const isPaidClear = (receipt.remainingBalance ?? 0) <= 0.01;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto no-print-bg">
      <div className="w-full max-w-[360px] space-y-3 my-auto">
        {/* Thermal 80mm Paper Surface */}
        <div
          id="thermal-receipt-sheet"
          className="thermal-print-area bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden font-mono"
        >
          {/* Perforated Top Strip Accent */}
          <div className="h-2 bg-gradient-to-r from-blue-600 via-blue-500 to-blue-700" />

          <div className="p-5 space-y-3.5 text-[11px] leading-relaxed">
            {/* Header with Dynamic Room Icon */}
            <div className="flex flex-col items-center text-center border-b border-dashed border-slate-300 pb-3.5">
              <AppIcon size={44} roomName={settings.roomName} className="mb-2" />
              <div className="text-sm font-extrabold tracking-tight text-slate-900 font-sans">
                {settings.roomName.toUpperCase()} MESS
              </div>
              <div className="text-[10px] font-bold tracking-widest text-blue-700 uppercase mt-0.5">
                {receipt.kind === 'advance' ? 'ADVANCE DEPOSIT RECEIPT' : 'PAYMENT RECEIPT'}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                #{receipt.receiptId} · {receipt.date}
              </div>
            </div>

            {/* Member & Attendance Short-Form Details */}
            <div className="space-y-1 border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">MEMBER</span>
                <span className="font-bold text-slate-900 text-right">{receipt.member.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">MEMBER ID</span>
                <span className="text-slate-800 text-right">{receipt.member.id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">BED / ROOM</span>
                <span className="text-slate-800 text-right">
                  {receipt.member.roomBed || settings.roomName}
                </span>
              </div>
              {receipt.member.contact?.phone && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">PHONE</span>
                  <span className="text-slate-800 text-right">{receipt.member.contact.phone}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">CYCLE</span>
                <span className="text-slate-800 text-right">{receipt.cycleLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">ATTENDANCE</span>
                <span className="font-semibold text-blue-700 text-right">
                  {receipt.attendanceShort}
                </span>
              </div>
            </div>

            {/* Financial Breakdown */}
            {receipt.kind === 'payment' ? (
              <div className="space-y-1 border-b border-dashed border-slate-300 pb-3">
                {(receipt.openingDue ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Opening Due</span>
                    <span>{formatCurrency(receipt.openingDue ?? 0, settings.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Meal Share</span>
                  <span>{formatCurrency(receipt.mealShare ?? 0, settings.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Shared Bills</span>
                  <span>{formatCurrency(receipt.sharedExpenses ?? 0, settings.currency)}</span>
                </div>
                {(receipt.advanceApplied ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Advance Deducted</span>
                    <span>-{formatCurrency(receipt.advanceApplied ?? 0, settings.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-dotted border-slate-300">
                  <span>NET CYCLE DUE</span>
                  <span>{formatCurrency(receipt.netDue ?? 0, settings.currency)}</span>
                </div>
                <div className="flex justify-between font-bold text-xs text-blue-700 pt-1">
                  <span>PAID NOW ({receipt.method || 'Cash'})</span>
                  <span>{formatCurrency(receipt.amountReceived, settings.currency)}</span>
                </div>
                {receipt.overpayAmount !== undefined && receipt.overpayAmount > 0 && (
                  <div className="mt-1.5 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                    <div className="flex justify-between font-bold">
                      <span>OVERPAY -&gt; NEXT ADV</span>
                      <span>+{formatCurrency(receipt.overpayAmount, settings.currency)}</span>
                    </div>
                    <div className="text-[10px] text-emerald-700">
                      Credited to {receipt.nextCycleKey} cycle
                    </div>
                  </div>
                )}
                <div className="flex justify-between pt-1">
                  <span className="text-slate-500">Total Paid</span>
                  <span>{formatCurrency(receipt.totalPaidCycle ?? 0, settings.currency)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-dashed border-slate-300">
                  <span>BALANCE DUE</span>
                  <span className={isPaidClear ? 'text-emerald-700' : 'text-red-600'}>
                    {formatCurrency(Math.max(0, receipt.remainingBalance ?? 0), settings.currency)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">CATEGORY</span>
                  <span className="font-semibold">{receipt.advanceCategory || 'Mess Advance'}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-emerald-700 pt-1">
                  <span>ADVANCE CREDITED</span>
                  <span>{formatCurrency(receipt.amountReceived, settings.currency)}</span>
                </div>
                {receipt.notes && (
                  <div className="text-[10px] text-slate-600 pt-1">
                    Note: {receipt.notes}
                  </div>
                )}
              </div>
            )}

            {/* Status Stamp + Barcode Strip */}
            <div className="text-center space-y-2 pt-0.5">
              <div className="inline-block px-3 py-1 rounded-md border border-slate-800 text-[10px] font-extrabold tracking-widest uppercase">
                {receipt.kind === 'advance'
                  ? 'ADVANCE CONFIRMED'
                  : isPaidClear
                    ? 'PAID · CLEAR'
                    : 'PARTIAL PAYMENT'}
              </div>
              {receipt.transactionRef && (
                <div className="text-[10px] text-slate-500">Ref: {receipt.transactionRef}</div>
              )}
              <div className="flex items-center justify-center gap-[2px] h-5 pt-1 opacity-75" aria-hidden="true">
                {[3, 1, 2, 1, 3, 2, 1, 1, 3, 2, 2, 1, 3, 1, 2, 1, 2, 3, 1, 2].map((w, idx) => (
                  <span
                    key={idx}
                    className="bg-slate-800 h-full inline-block"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>
              <p className="text-[9px] text-slate-400">
                {settings.roomName} Mess Manager · Digital Thermal Slip
              </p>
            </div>
          </div>
        </div>

        {/* Action Bar (hidden during print) */}
        <div className="no-print flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 shadow-lg">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
          >
            <Send className="w-4 h-4" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            <Printer className="w-4 h-4" />
            Thermal Print
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
