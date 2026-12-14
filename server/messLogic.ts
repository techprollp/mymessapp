import {
  calculateCycleShares,
  getMessCycle,
  getPreviousCycleKey,
  resolveCycleFromKey,
  toDateStr,
} from '../src/lib/cycles.ts';
import type { MessCycle, PaymentRecord } from '../src/types/mess.ts';
import { appendLog, type Room308Database } from './store.ts';

export function computeServerCycleSummary(
  db: Room308Database,
  cycleKey: string,
  asOfDate?: string
) {
  const prevKey = getPreviousCycleKey(cycleKey);
  return calculateCycleShares({
    cycleKey,
    cycleStartDay: db.settings.cycleStartDay,
    members: db.members,
    bills: db.bills,
    attendance: db.attendance,
    advances: db.advances,
    existingPayments: db.payments.filter((p) => p.cycleKey === cycleKey),
    previousPayments: db.payments.filter((p) => p.cycleKey === prevKey),
    defaultMealCost: db.settings.defaultMealCost,
    asOfDate,
  });
}

/**
 * Automatically closes past open cycles when their endDate has passed (if autoCloseCycle is enabled)
 * and guarantees the current active cycle is initialized as open.
 */
export function ensureCyclesUpToDate(
  db: Room308Database,
  todayOverride?: string
): boolean {
  const todayStr = todayOverride || toDateStr(new Date());
  const nowIso = new Date().toISOString();
  const startDay = db.settings.cycleStartDay;
  const current = getMessCycle(todayStr, startDay);
  let changed = false;

  // 1. Ensure current cycle record exists as open (if not already present)
  if (!db.cycles.some((c) => c.cycleKey === current.cycleKey)) {
    const newCycle: MessCycle = {
      cycleKey: current.cycleKey,
      label: current.label,
      startDate: current.startDate,
      endDate: current.endDate,
      status: 'open',
      totalExpense: 0,
      totalMeals: 0,
      mealRate: db.settings.defaultMealCost,
      visibility: 'room',
      closedBy: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.cycles.unshift(newCycle);
    changed = true;
  }

  if (!db.settings.autoCloseCycle) {
    return changed;
  }

  // 2. Also inspect immediate previous cycle if it has any activity and isn't registered yet
  const prevKey = getPreviousCycleKey(current.cycleKey);
  const prevInfo = resolveCycleFromKey(prevKey, startDay);
  const hasPrevActivity =
    db.bills.some((b) => b.cycleKey === prevKey) ||
    db.payments.some((p) => p.cycleKey === prevKey);

  if (
    hasPrevActivity &&
    prevInfo.endDate < todayStr &&
    !db.cycles.some((c) => c.cycleKey === prevKey)
  ) {
    db.cycles.push({
      cycleKey: prevKey,
      label: prevInfo.label,
      startDate: prevInfo.startDate,
      endDate: prevInfo.endDate,
      status: 'open',
      totalExpense: 0,
      totalMeals: 0,
      mealRate: db.settings.defaultMealCost,
      visibility: 'room',
      closedBy: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    changed = true;
  }

  // 3. Auto-close any open cycles whose endDate is strictly before todayStr
  const pastOpenCycles = db.cycles
    .filter((c) => c.status === 'open' && c.endDate && c.endDate < todayStr)
    .sort((a, b) => a.cycleKey.localeCompare(b.cycleKey));

  for (const cycle of pastOpenCycles) {
    const summary = computeServerCycleSummary(db, cycle.cycleKey, cycle.endDate);

    // Freeze member payment ledger rows for the closing cycle
    for (const share of summary.shares) {
      const payId = `${cycle.cycleKey}_${share.memberId}`;
      const existingIdx = db.payments.findIndex((p) => p.id === payId);
      const existing = existingIdx >= 0 ? db.payments[existingIdx] : null;
      const updatedPay: PaymentRecord = {
        id: payId,
        memberId: share.memberId,
        linkedUid: share.linkedUid,
        cycleKey: cycle.cycleKey,
        openingDue: share.openingDue,
        mealShare: share.mealShare,
        sharedExpenses: share.sharedExpenses,
        amountDue: share.amountDue,
        amountPaid: existing?.amountPaid ?? 0,
        advanceApplied: share.advanceTotal,
        status: share.status,
        paymentDate: existing?.paymentDate ?? '',
        paymentMethod: existing?.paymentMethod ?? '',
        transactionRef: existing?.transactionRef ?? '',
        notes: existing?.notes ?? '',
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      if (existingIdx >= 0) db.payments[existingIdx] = updatedPay;
      else db.payments.push(updatedPay);
    }

    cycle.status = 'closed';
    cycle.totalExpense = summary.totalExpense;
    cycle.totalMeals = summary.totalMeals;
    cycle.mealRate = summary.mealRate;
    cycle.closedBy = 'auto-cycle';
    cycle.updatedAt = nowIso;

    appendLog(
      db,
      'system',
      'auto-cycle@room308.local',
      'Auto Close Cycle',
      `Closed ${cycle.cycleKey} (Total ${summary.totalExpense}, ${summary.totalMeals} meals) and opened ${current.cycleKey}`
    );
    changed = true;
  }

  return changed;
}
