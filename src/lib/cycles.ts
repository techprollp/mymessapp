import type {
  AdvanceRecord,
  AttendanceRecord,
  Bill,
  GlobalSettings,
  Member,
  PaymentRecord,
} from '../types/mess.ts';

export const DEFAULT_MESS_RULES: string[] = [
  '1. Payment must be cleared every month without delay.',
  '2. Any change in attendance must be informed to the mess owner.',
  '3. Special meals must be informed in the mess group 1 day before.',
];

export const DEFAULT_SETTINGS: GlobalSettings = {
  roomName: 'Room 308',
  appName: 'Room 308 Mess Manager',
  currency: 'AED',
  defaultMealCost: 15,
  cycleStartDay: 10,
  cycleMode: 'auto',
  autoCloseCycle: true,
  whatsappPrefix: '971',
  messRules: [...DEFAULT_MESS_RULES],
};

export const FOOD_CATEGORIES = new Set([
  'Groceries',
  'Vegetables & Fruits',
  'Meat & Fish',
  'Dairy & Bakery',
  'Gas & Cooking',
  'Spices & Oil',
  'Water & Beverages',
]);

export const ALL_BILL_CATEGORIES = [
  'Groceries',
  'Vegetables & Fruits',
  'Meat & Fish',
  'Dairy & Bakery',
  'Gas & Cooking',
  'Spices & Oil',
  'Water & Beverages',
  'Cleaning & Supplies',
  'Utilities & Internet',
  'Maintenance',
  'Other',
];

export function isFoodCategory(category: string): boolean {
  return FOOD_CATEGORIES.has(category);
}

export function formatCurrency(amount: number, currency = 'AED'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function toDateStr(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getNextCycleKey(cycleKey: string): string {
  const [yStr, mStr] = cycleKey.split('-');
  let year = Number(yStr) || new Date().getFullYear();
  let monthIdx = (Number(mStr) || 1) - 1;
  monthIdx += 1;
  if (monthIdx > 11) {
    monthIdx = 0;
    year += 1;
  }
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
}

export function getPreviousCycleKey(cycleKey: string): string {
  const [yStr, mStr] = cycleKey.split('-');
  let year = Number(yStr) || new Date().getFullYear();
  let monthIdx = (Number(mStr) || 1) - 1;
  monthIdx -= 1;
  if (monthIdx < 0) {
    monthIdx = 11;
    year -= 1;
  }
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
}

export function getMessCycle(dateInput: Date | string = new Date(), cycleStartDay = 10) {
  const d = typeof dateInput === 'string' ? new Date(`${dateInput}T12:00:00`) : new Date(dateInput);
  const startDay = Math.min(28, Math.max(1, Math.floor(cycleStartDay)));
  let year = d.getFullYear();
  let month = d.getMonth(); // 0-indexed

  if (d.getDate() < startDay) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }

  const cycleKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  return resolveCycleFromKey(cycleKey, startDay);
}

export function resolveCycleFromKey(cycleKey: string, cycleStartDay = 10) {
  const [yStr, mStr] = cycleKey.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = (Number(mStr) || 1) - 1;
  const startDay = Math.min(28, Math.max(1, Math.floor(cycleStartDay)));

  const start = new Date(year, monthIdx, startDay);
  const nextMonthStart = new Date(year, monthIdx + 1, startDay);
  const end = new Date(nextMonthStart.getTime() - 24 * 60 * 60 * 1000);

  const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' });
  const rangeFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

  return {
    cycleKey,
    label: `${monthFmt.format(start)} (${rangeFmt.format(start)} – ${rangeFmt.format(end)})`,
    shortLabel: monthFmt.format(start),
    startDate: toDateStr(start),
    endDate: toDateStr(end),
  };
}

export function listRecentCycles(count = 6, cycleStartDay = 10) {
  const current = getMessCycle(new Date(), cycleStartDay);
  const [yStr, mStr] = current.cycleKey.split('-');
  let year = Number(yStr);
  let monthIdx = Number(mStr) - 1;

  const list = [];
  for (let i = 0; i < count; i++) {
    const key = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    list.push(resolveCycleFromKey(key, cycleStartDay));
    monthIdx -= 1;
    if (monthIdx < 0) {
      monthIdx = 11;
      year -= 1;
    }
  }
  return list;
}

export interface EffectiveDayAttendance {
  lunch: boolean;
  dinner: boolean;
  isExplicit: boolean;
  inheritedFrom: string | null;
}

/**
 * Resolves a member's attendance on `targetDate`.
 * If no record exists on `targetDate`, automatically continues the most recent previous date's attendance.
 */
export function resolveEffectiveAttendanceForDate(
  memberId: string,
  targetDate: string,
  attendance: AttendanceRecord[],
  joinDate?: string
): EffectiveDayAttendance {
  if (joinDate && targetDate < joinDate) {
    return { lunch: false, dinner: false, isExplicit: false, inheritedFrom: null };
  }
  let exact: AttendanceRecord | null = null;
  let latestPrev: AttendanceRecord | null = null;

  for (const r of attendance) {
    if (r.memberId !== memberId) continue;
    if (r.attendDate === targetDate) {
      exact = r;
      break;
    }
    if (r.attendDate < targetDate) {
      if (!latestPrev || r.attendDate > latestPrev.attendDate) {
        latestPrev = r;
      }
    }
  }

  if (exact) {
    return {
      lunch: Boolean(exact.lunch),
      dinner: Boolean(exact.dinner),
      isExplicit: true,
      inheritedFrom: null,
    };
  }

  if (latestPrev) {
    return {
      lunch: Boolean(latestPrev.lunch),
      dinner: Boolean(latestPrev.dinner),
      isExplicit: false,
      inheritedFrom: latestPrev.attendDate,
    };
  }

  return { lunch: false, dinner: false, isExplicit: false, inheritedFrom: null };
}

function addDaysStr(dateStr: string, delta: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}

/**
 * Counts lunch, dinner, and total meals across a cycle for a member,
 * continuing previous date attendance for any unmarked days up to `min(today, cycle.endDate)`.
 */
export function getMemberCycleAttendanceCounts(
  member: Pick<Member, 'id' | 'joinDate' | 'isActive'>,
  cycleInfo: { startDate: string; endDate: string },
  attendance: AttendanceRecord[],
  todayStr = toDateStr(new Date())
): { lunchCount: number; dinnerCount: number; totalMeals: number } {
  const memberRecords = attendance
    .filter((a) => a.memberId === member.id)
    .sort((a, b) => a.attendDate.localeCompare(b.attendDate));

  const recordMap = new Map<string, AttendanceRecord>();
  let latestPrior: AttendanceRecord | null = null;
  for (const r of memberRecords) {
    if (r.attendDate < cycleInfo.startDate) {
      latestPrior = r;
    } else if (r.attendDate <= cycleInfo.endDate) {
      recordMap.set(r.attendDate, r);
    }
  }

  const effectiveStart =
    member.joinDate && member.joinDate > cycleInfo.startDate
      ? member.joinDate
      : cycleInfo.startDate;
  const effectiveEnd = todayStr < cycleInfo.endDate ? todayStr : cycleInfo.endDate;

  let lunchCount = 0;
  let dinnerCount = 0;
  let lastKnown: { lunch: boolean; dinner: boolean } | null = latestPrior
    ? { lunch: Boolean(latestPrior.lunch), dinner: Boolean(latestPrior.dinner) }
    : null;

  if (effectiveStart <= effectiveEnd) {
    let cursor = effectiveStart;
    let guard = 0;
    while (cursor <= effectiveEnd && guard < 40) {
      const explicit = recordMap.get(cursor);
      if (explicit) {
        lastKnown = { lunch: Boolean(explicit.lunch), dinner: Boolean(explicit.dinner) };
        if (explicit.lunch) lunchCount++;
        if (explicit.dinner) dinnerCount++;
      } else if (lastKnown && member.isActive) {
        if (lastKnown.lunch) lunchCount++;
        if (lastKnown.dinner) dinnerCount++;
      }
      cursor = addDaysStr(cursor, 1);
      guard++;
    }
  }

  // Also include any explicit attendance marked on future dates within the cycle
  for (const [d, rec] of recordMap.entries()) {
    if (d > effectiveEnd) {
      if (rec.lunch) lunchCount++;
      if (rec.dinner) dinnerCount++;
    }
  }

  return {
    lunchCount,
    dinnerCount,
    totalMeals: lunchCount + dinnerCount,
  };
}

export interface ComputedMemberShare {
  memberId: string;
  memberName: string;
  linkedUid: string;
  isActive: boolean;
  lunchCount: number;
  dinnerCount: number;
  mealCount: number;
  mealShare: number;
  sharedExpenses: number;
  totalCycleCharge: number;
  advanceTotal: number;
  openingDue: number;
  amountDue: number;
  amountPaid: number;
  balance: number;
  status: 'unpaid' | 'partial' | 'paid';
}

export interface CycleShareSummary {
  cycleKey: string;
  totalFoodExpense: number;
  totalSharedExpense: number;
  totalExpense: number;
  totalCreditPending: number;
  totalMeals: number;
  mealRate: number;
  shares: ComputedMemberShare[];
}

export function calculateCycleShares(params: {
  cycleKey: string;
  cycleStartDay: number;
  members: Member[];
  bills: Bill[];
  attendance: AttendanceRecord[];
  advances: AdvanceRecord[];
  existingPayments: PaymentRecord[];
  previousPayments: PaymentRecord[];
  defaultMealCost: number;
  asOfDate?: string;
}): CycleShareSummary {
  const {
    cycleKey,
    cycleStartDay,
    members,
    bills,
    attendance,
    advances,
    existingPayments,
    previousPayments,
    defaultMealCost,
    asOfDate,
  } = params;

  const todayStr = asOfDate || toDateStr(new Date());
  const cycleInfo = resolveCycleFromKey(cycleKey, cycleStartDay);
  const cycleBills = bills.filter((b) => b.cycleKey === cycleKey);

  // Advances within cycle date range
  const cycleAdvances = advances.filter(
    (adv) => adv.advanceDate >= cycleInfo.startDate && adv.advanceDate <= cycleInfo.endDate
  );

  const activeMembers = members.filter((m) => m.isActive);
  const activeIds = activeMembers.map((m) => m.id);

  // Count meals per member (explicit + auto-continued previous attendance)
  const mealsByMember = new Map<string, { lunchCount: number; dinnerCount: number; totalMeals: number }>();
  for (const m of members) {
    mealsByMember.set(
      m.id,
      getMemberCycleAttendanceCounts(m, cycleInfo, attendance, todayStr)
    );
  }

  let totalMeals = 0;
  for (const count of mealsByMember.values()) totalMeals += count.totalMeals;

  let totalFoodExpense = 0;
  let totalSharedExpense = 0;
  let totalCreditPending = 0;

  const specificCharges = new Map<string, number>();
  for (const m of members) specificCharges.set(m.id, 0);

  for (const bill of cycleBills) {
    if (bill.billType === 'credit' && bill.creditStatus !== 'paid') {
      totalCreditPending += Math.max(0, bill.amount - bill.creditPaidAmount);
    }

    if (bill.targetScope === 'specific' && bill.targetMembers.length > 0) {
      const validTargets = bill.targetMembers.filter((id) => specificCharges.has(id));
      if (validTargets.length > 0) {
        const split = bill.amount / validTargets.length;
        for (const tid of validTargets) {
          specificCharges.set(tid, (specificCharges.get(tid) ?? 0) + split);
        }
        totalSharedExpense += bill.amount;
        continue;
      }
    }

    if (isFoodCategory(bill.category)) {
      totalFoodExpense += bill.amount;
    } else {
      totalSharedExpense += bill.amount;
    }
  }

  const mealRate =
    totalMeals > 0 ? totalFoodExpense / totalMeals : defaultMealCost;

  // Non-specific shared expenses split equally across active members
  let generalSharedExpense = 0;
  for (const bill of cycleBills) {
    if (!(bill.targetScope === 'specific' && bill.targetMembers.length > 0) && !isFoodCategory(bill.category)) {
      generalSharedExpense += bill.amount;
    }
  }
  const perActiveShared = activeIds.length > 0 ? generalSharedExpense / activeIds.length : 0;

  const prevPaymentMap = new Map(previousPayments.map((p) => [p.memberId, p]));
  const currentPaymentMap = new Map(existingPayments.map((p) => [p.memberId, p]));

  const shares: ComputedMemberShare[] = members
    .map((member) => {
      const mCounts = mealsByMember.get(member.id) ?? { lunchCount: 0, dinnerCount: 0, totalMeals: 0 };
      const mealCount = mCounts.totalMeals;
      const mealShare =
        totalMeals > 0
          ? Number(((mealCount / totalMeals) * totalFoodExpense).toFixed(2))
          : 0;
      const baseShared = member.isActive ? perActiveShared : 0;
      const targeted = specificCharges.get(member.id) ?? 0;
      const sharedExpenses = Number((baseShared + targeted).toFixed(2));
      const totalCycleCharge = Number((mealShare + sharedExpenses).toFixed(2));

      const advTotal = cycleAdvances
        .filter((a) => a.memberId === member.id)
        .reduce((acc, a) => acc + a.amount, 0);

      const prev = prevPaymentMap.get(member.id);
      const existingPay = currentPaymentMap.get(member.id);

      const prevUnpaid = prev ? Math.max(0, Number((prev.amountDue - prev.amountPaid).toFixed(2))) : 0;
      const openingDue = existingPay ? existingPay.openingDue : prevUnpaid;

      const amountDue = Number(Math.max(0, openingDue + totalCycleCharge - advTotal).toFixed(2));
      const amountPaid = existingPay ? existingPay.amountPaid : 0;
      const balance = Number((amountDue - amountPaid).toFixed(2));

      let status: 'unpaid' | 'partial' | 'paid' = 'unpaid';
      if (amountDue <= 0 || amountPaid >= amountDue - 0.01) {
        status = 'paid';
      } else if (amountPaid > 0) {
        status = 'partial';
      }

      return {
        memberId: member.id,
        memberName: member.name,
        linkedUid: member.linkedUid,
        isActive: member.isActive,
        lunchCount: mCounts.lunchCount,
        dinnerCount: mCounts.dinnerCount,
        mealCount,
        mealShare,
        sharedExpenses,
        totalCycleCharge,
        advanceTotal: Number(advTotal.toFixed(2)),
        openingDue: Number(openingDue.toFixed(2)),
        amountDue,
        amountPaid: Number(amountPaid.toFixed(2)),
        balance,
        status,
      };
    })
    .filter((s) => s.isActive || s.amountDue > 0 || s.amountPaid > 0 || s.mealCount > 0);

  return {
    cycleKey,
    totalFoodExpense: Number(totalFoodExpense.toFixed(2)),
    totalSharedExpense: Number(totalSharedExpense.toFixed(2)),
    totalExpense: Number((totalFoodExpense + totalSharedExpense).toFixed(2)),
    totalCreditPending: Number(totalCreditPending.toFixed(2)),
    totalMeals,
    mealRate: Number(mealRate.toFixed(2)),
    shares,
  };
}

export function buildWhatsAppUrl(phone: string | undefined, whatsappPrefix = '971', message: string): string {
  const digits = (phone || '').replace(/[^\d]/g, '');
  let cleanDigits = digits;
  const prefixDigits = (whatsappPrefix || '971').replace(/[^\d]/g, '');
  if (cleanDigits.startsWith('00')) {
    cleanDigits = cleanDigits.slice(2);
  } else if (cleanDigits.startsWith('0') && prefixDigits) {
    cleanDigits = `${prefixDigits}${cleanDigits.slice(1)}`;
  } else if (cleanDigits.length > 0 && cleanDigits.length <= 9 && prefixDigits) {
    cleanDigits = `${prefixDigits}${cleanDigits}`;
  }
  const encoded = encodeURIComponent(message);
  return cleanDigits ? `https://wa.me/${cleanDigits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
