import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Moon, Sun } from 'lucide-react';
import { bulkAttendanceApi, saveAttendanceApi } from '../lib/apiClient';
import {
  getMemberCycleAttendanceCounts,
  resolveCycleFromKey,
  resolveEffectiveAttendanceForDate,
  toDateStr,
} from '../lib/cycles';
import { AttendanceRecord, Member } from '../types/mess';

interface AttendancePanelProps {
  members: Member[];
  attendance: AttendanceRecord[];
  cycleKey: string;
  cycleStartDay: number;
  uid: string;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export const AttendancePanel: React.FC<AttendancePanelProps> = ({
  members,
  attendance,
  cycleKey,
  cycleStartDay,
  canWrite,
  onRefresh,
}) => {
  const [selectedDate, setSelectedDate] = useState(toDateStr(new Date()));
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);

  const cycleInfo = resolveCycleFromKey(cycleKey, cycleStartDay);
  const activeMembers = members.filter((m) => m.isActive);
  const todayStr = toDateStr(new Date());

  const effectiveByMember = new Map(
    activeMembers.map((m) => [
      m.id,
      resolveEffectiveAttendanceForDate(m.id, selectedDate, attendance, m.joinDate),
    ])
  );

  const cycleCounts = new Map(
    activeMembers.map((m) => [
      m.id,
      getMemberCycleAttendanceCounts(m, cycleInfo, attendance, todayStr),
    ])
  );

  const toggleMeal = async (member: Member, meal: 'lunch' | 'dinner') => {
    if (!canWrite) return;
    setSavingId(`${member.id}_${meal}`);
    try {
      const current = effectiveByMember.get(member.id) ?? { lunch: false, dinner: false };
      const nextLunch = meal === 'lunch' ? !current.lunch : current.lunch;
      const nextDinner = meal === 'dinner' ? !current.dinner : current.dinner;
      await saveAttendanceApi({
        memberId: member.id,
        attendDate: selectedDate,
        lunch: nextLunch,
        dinner: nextDinner,
      });
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  };

  const markAllForDate = async (meal: 'lunch' | 'dinner', value: boolean) => {
    if (!canWrite) return;
    setBulkSaving(true);
    try {
      await bulkAttendanceApi(selectedDate, meal, value);
      await onRefresh();
    } finally {
      setBulkSaving(false);
    }
  };

  const todayLunchCount = activeMembers.filter((m) => effectiveByMember.get(m.id)?.lunch).length;
  const todayDinnerCount = activeMembers.filter((m) => effectiveByMember.get(m.id)?.dinner).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Meal Attendance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {selectedDate} · Lunch {todayLunchCount} / {activeMembers.length} · Dinner {todayDinnerCount} / {activeMembers.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
          />
          {canWrite && (
            <>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => markAllForDate('lunch', true)}
                className="min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap shrink-0"
              >
                All Lunch
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => markAllForDate('dinner', true)}
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
              >
                All Dinner
              </button>
            </>
          )}
        </div>
      </div>

      {/* Attendance List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {activeMembers.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No active members found. Add members in Roommates first to track daily meals.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activeMembers.map((member) => {
              const eff = effectiveByMember.get(member.id) ?? {
                lunch: false,
                dinner: false,
                isExplicit: false,
                inheritedFrom: null,
              };
              const counts = cycleCounts.get(member.id) ?? { lunchCount: 0, dinnerCount: 0, totalMeals: 0 };

              return (
                <div
                  key={member.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-blue-50/30 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {member.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {member.roomBed || 'Room'} · {counts.totalMeals} meals ({counts.lunchCount}L · {counts.dinnerCount}D)
                      {!eff.isExplicit && eff.inheritedFrom && (
                        <span className="ml-2 text-blue-600 dark:text-blue-400 font-sans">
                          · Continued from {eff.inheritedFrom}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canWrite || savingId === `${member.id}_lunch`}
                      onClick={() => toggleMeal(member, 'lunch')}
                      className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        eff.lunch
                          ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {eff.lunch ? <Check className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                      Lunch
                    </button>
                    <button
                      type="button"
                      disabled={!canWrite || savingId === `${member.id}_dinner`}
                      onClick={() => toggleMeal(member, 'dinner')}
                      className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        eff.dinner
                          ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {eff.dinner ? <Check className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                      Dinner
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};
