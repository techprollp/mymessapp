import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CycleShareSummary,
  DEFAULT_MESS_RULES,
  downloadCsv,
  formatCurrency,
  resolveCycleFromKey,
} from './cycles';
import { extractRoomNumber } from '../components/AppIcon';
import type { AdvanceRecord, Bill, GlobalSettings, Member } from '../types/mess';

export interface UnifiedReportInput {
  summary: CycleShareSummary;
  cycleKey: string;
  settings: GlobalSettings;
  members: Member[];
  bills: Bill[];
  advances: AdvanceRecord[];
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadUnifiedPdfReport(input: UnifiedReportInput): void {
  const { summary, cycleKey, settings, members, bills, advances } = input;
  const cycleInfo = resolveCycleFromKey(cycleKey, settings.cycleStartDay);
  const cycleBills = bills.filter((b) => b.cycleKey === cycleKey);
  const cycleAdvances = advances.filter(
    (a) => a.advanceDate >= cycleInfo.startDate && a.advanceDate <= cycleInfo.endDate
  );
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const roomNo = extractRoomNumber(settings.roomName);
  const rules =
    settings.messRules && settings.messRules.length > 0
      ? settings.messRules
      : DEFAULT_MESS_RULES;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Blue header band
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 26, 'F');

  // Room number badge box
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(12, 5, 16, 16, 3, 3, 'F');
  doc.setTextColor(30, 64, 175);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(roomNo.length >= 4 ? 10 : 12);
  doc.text(roomNo, 20, 15, { align: 'center' });

  // Title & cycle subtitle
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(`${settings.roomName} · Mess Cycle Report`, 33, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `${cycleInfo.label}  |  Generated ${new Date().toISOString().slice(0, 10)}`,
    33,
    18.5
  );

  // KPI strip
  const totalDue = summary.shares.reduce((acc, s) => acc + s.amountDue, 0);
  const totalPaid = summary.shares.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalBalance = Math.max(0, totalDue - totalPaid);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Food Pool: ${formatCurrency(summary.totalFoodExpense, settings.currency)}   |   Shared: ${formatCurrency(summary.totalSharedExpense, settings.currency)}   |   Meals: ${summary.totalMeals} (${formatCurrency(summary.mealRate, settings.currency)}/meal)   |   Pending: ${formatCurrency(totalBalance, settings.currency)}`,
    12,
    34
  );

  // 1. Member Ledger & Short-Form Attendance
  autoTable(doc, {
    startY: 38,
    margin: { left: 12, right: 12 },
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    head: [
      [
        'Member',
        'Attendance (L/D)',
        'Meal Share',
        'Shared',
        'Open/Adv',
        'Net Due',
        'Paid',
        'Balance',
        'Status',
      ],
    ],
    body: summary.shares.map((s) => [
      `${s.memberName}${!s.isActive ? ' (Inactive)' : ''}`,
      `${s.mealCount} (${s.lunchCount}L/${s.dinnerCount}D)`,
      s.mealShare.toFixed(2),
      s.sharedExpenses.toFixed(2),
      `+${s.openingDue.toFixed(0)}/-${s.advanceTotal.toFixed(0)}`,
      s.amountDue.toFixed(2),
      s.amountPaid.toFixed(2),
      Math.max(0, s.balance).toFixed(2),
      s.status.toUpperCase(),
    ]),
  });

  // 2. Cycle Bills
  const afterLedgerY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Cycle Bills & Credit Tabs (${cycleBills.length})`, 12, afterLedgerY + 8);

  autoTable(doc, {
    startY: afterLedgerY + 11,
    margin: { left: 12, right: 12 },
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
    head: [['Date', 'Title', 'Category', 'Type', 'Paid By', 'Amount']],
    body:
      cycleBills.length > 0
        ? cycleBills.map((b) => [
            b.billDate,
            b.title,
            b.category,
            b.billType === 'credit' ? `Credit (${b.creditStatus})` : 'Debit',
            b.paidBy || 'Pool',
            b.amount.toFixed(2),
          ])
        : [['—', 'No bills recorded in this cycle', '—', '—', '—', '0.00']],
  });

  // 3. Advances & Mess Rules footer
  const afterBillsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  if (cycleAdvances.length > 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Member Advances (${cycleAdvances.length})`, 12, afterBillsY + 8);
    autoTable(doc, {
      startY: afterBillsY + 11,
      margin: { left: 12, right: 12 },
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' },
      head: [['Date', 'Member', 'Category', 'Notes', 'Amount']],
      body: cycleAdvances.map((a) => [
        a.advanceDate,
        memberMap.get(a.memberId)?.name || a.memberId,
        a.category,
        a.notes || '—',
        a.amount.toFixed(2),
      ]),
    });
  }

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterBillsY + 10;
  const rulesStartY = Math.min(265, finalY + 10);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 64, 175);
  doc.text('Mess Rules:', 12, rulesStartY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  rules.forEach((rule, idx) => {
    doc.text(rule, 12, rulesStartY + 5 + idx * 4.5);
  });

  doc.save(`${settings.roomName.toLowerCase().replace(/\s+/g, '-')}-report-${cycleKey}.pdf`);
}

export function downloadUnifiedExcelReport(input: UnifiedReportInput): void {
  const { summary, cycleKey, settings, members, bills, advances } = input;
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

  const html = `
  <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
  <head><meta charset="utf-8" /><style>
    table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; margin-bottom: 16px; }
    th { background: #2563EB; color: #FFFFFF; font-weight: bold; padding: 6px 8px; border: 1px solid #CBD5E1; }
    td { padding: 5px 8px; border: 1px solid #CBD5E1; }
    h2, h3 { font-family: Arial, sans-serif; color: #1E3A8A; }
  </style></head>
  <body>
    <h2>${escapeHtml(settings.roomName)} — Single Page Mess Report (${escapeHtml(cycleInfo.label)})</h2>
    <p>Food Pool: ${escapeHtml(formatCurrency(summary.totalFoodExpense, settings.currency))} | Shared: ${escapeHtml(formatCurrency(summary.totalSharedExpense, settings.currency))} | Total Meals: ${summary.totalMeals} | Meal Rate: ${escapeHtml(formatCurrency(summary.mealRate, settings.currency))}</p>

    <h3>1. Member Ledger &amp; Attendance</h3>
    <table>
      <tr><th>Member</th><th>Room/Bed</th><th>Meals</th><th>Lunch/Dinner</th><th>Meal Share</th><th>Shared Exp</th><th>Opening Due</th><th>Advances</th><th>Net Due</th><th>Paid</th><th>Balance</th><th>Status</th></tr>
      ${summary.shares
        .map((s) => {
          const m = memberMap.get(s.memberId);
          return `<tr><td>${escapeHtml(s.memberName)}</td><td>${escapeHtml(m?.roomBed || '')}</td><td>${s.mealCount}</td><td>${s.lunchCount}L / ${s.dinnerCount}D</td><td>${s.mealShare.toFixed(2)}</td><td>${s.sharedExpenses.toFixed(2)}</td><td>${s.openingDue.toFixed(2)}</td><td>${s.advanceTotal.toFixed(2)}</td><td>${s.amountDue.toFixed(2)}</td><td>${s.amountPaid.toFixed(2)}</td><td>${Math.max(0, s.balance).toFixed(2)}</td><td>${escapeHtml(s.status)}</td></tr>`;
        })
        .join('')}
    </table>

    <h3>2. Cycle Bills</h3>
    <table>
      <tr><th>Date</th><th>Title</th><th>Category</th><th>Type</th><th>Paid By</th><th>Amount (${escapeHtml(settings.currency)})</th></tr>
      ${cycleBills
        .map(
          (b) =>
            `<tr><td>${escapeHtml(b.billDate)}</td><td>${escapeHtml(b.title)}</td><td>${escapeHtml(b.category)}</td><td>${escapeHtml(b.billType)}</td><td>${escapeHtml(b.paidBy || 'Pool')}</td><td>${b.amount.toFixed(2)}</td></tr>`
        )
        .join('')}
    </table>

    <h3>3. Member Advances</h3>
    <table>
      <tr><th>Date</th><th>Member</th><th>Category</th><th>Notes</th><th>Amount (${escapeHtml(settings.currency)})</th></tr>
      ${cycleAdvances
        .map(
          (a) =>
            `<tr><td>${escapeHtml(a.advanceDate)}</td><td>${escapeHtml(memberMap.get(a.memberId)?.name || a.memberId)}</td><td>${escapeHtml(a.category)}</td><td>${escapeHtml(a.notes)}</td><td>${a.amount.toFixed(2)}</td></tr>`
        )
        .join('')}
    </table>

    <h3>4. Mess Rules</h3>
    <ul>${rules.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
  </body>
  </html>`;

  const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${settings.roomName.toLowerCase().replace(/\s+/g, '-')}-report-${cycleKey}.xls`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadUnifiedCsvReport(input: UnifiedReportInput): void {
  const { summary, cycleKey, settings, members, bills, advances } = input;
  const cycleInfo = resolveCycleFromKey(cycleKey, settings.cycleStartDay);
  const cycleBills = bills.filter((b) => b.cycleKey === cycleKey);
  const cycleAdvances = advances.filter(
    (a) => a.advanceDate >= cycleInfo.startDate && a.advanceDate <= cycleInfo.endDate
  );
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const rows: (string | number)[][] = [
    ['SECTION', 'COL1', 'COL2', 'COL3', 'COL4', 'COL5', 'COL6', 'COL7', 'COL8', 'COL9'],
    ...summary.shares.map((s) => [
      'LEDGER',
      s.memberName,
      `${s.mealCount} (${s.lunchCount}L/${s.dinnerCount}D)`,
      s.mealShare.toFixed(2),
      s.sharedExpenses.toFixed(2),
      s.openingDue.toFixed(2),
      s.advanceTotal.toFixed(2),
      s.amountDue.toFixed(2),
      s.amountPaid.toFixed(2),
      `${Math.max(0, s.balance).toFixed(2)} (${s.status})`,
    ]),
    ...cycleBills.map((b) => [
      'BILL',
      b.billDate,
      b.title,
      b.category,
      b.billType,
      b.creditStatus,
      b.paidBy || 'Pool',
      b.amount.toFixed(2),
      '',
      '',
    ]),
    ...cycleAdvances.map((a) => [
      'ADVANCE',
      a.advanceDate,
      memberMap.get(a.memberId)?.name || a.memberId,
      a.category,
      a.notes,
      a.amount.toFixed(2),
      '',
      '',
      '',
      '',
    ]),
  ];

  downloadCsv(
    `${settings.roomName.toLowerCase().replace(/\s+/g, '-')}-single-report-${cycleKey}.csv`,
    ['Record Type', 'Item / Member', 'Detail 1', 'Detail 2', 'Detail 3', 'Detail 4', 'Detail 5', 'Detail 6', 'Detail 7', 'Detail 8'],
    rows
  );
}
