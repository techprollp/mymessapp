import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Edit2, X } from 'lucide-react';
import { saveMenuItemApi } from '../lib/apiClient';
import { formatCurrency } from '../lib/cycles';
import { MenuItem } from '../types/mess';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface MenuPanelProps {
  menuItems: MenuItem[];
  currency: string;
  uid: string;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export const MenuPanel: React.FC<MenuPanelProps> = ({
  menuItems,
  currency,
  canWrite,
  onRefresh,
}) => {
  const [editingSlot, setEditingSlot] = useState<{ day: number; meal: 'lunch' | 'dinner' } | null>(null);
  const [menuName, setMenuName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('15');
  const [saving, setSaving] = useState(false);

  const itemMap = new Map<string, MenuItem>();
  for (const item of menuItems) {
    itemMap.set(`${item.dayOfWeek}_${item.mealType}`, item);
  }

  const openSlot = (day: number, meal: 'lunch' | 'dinner') => {
    if (!canWrite) return;
    const existing = itemMap.get(`${day}_${meal}`);
    setEditingSlot({ day, meal });
    setMenuName(existing?.menuName ?? '');
    setDescription(existing?.description ?? '');
    setEstimatedCost(String(existing?.estimatedCost ?? 15));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot || !menuName.trim()) return;
    setSaving(true);
    try {
      await saveMenuItemApi({
        dayOfWeek: editingSlot.day,
        mealType: editingSlot.meal,
        menuName,
        description,
        estimatedCost: Number(estimatedCost) || 0,
      });
      setEditingSlot(null);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Weekly Menu</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Sunday – Saturday lunch and dinner schedule for Room 308
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {DAYS.map((dayName, dayIdx) => {
          const lunch = itemMap.get(`${dayIdx}_lunch`);
          const dinner = itemMap.get(`${dayIdx}_dinner`);

          return (
            <div
              key={dayName}
              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                {dayName}
              </h3>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(['lunch', 'dinner'] as const).map((meal) => {
                  const slot = meal === 'lunch' ? lunch : dinner;
                  return (
                    <div key={meal} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 capitalize">
                          {meal}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {slot?.menuName || 'Not planned yet'}
                        </p>
                        {slot?.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {slot.description}
                          </p>
                        )}
                        {slot && (
                          <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-1.5">
                            Est. {formatCurrency(slot.estimatedCost, currency)}
                          </p>
                        )}
                      </div>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openSlot(dayIdx, meal)}
                          aria-label={`Edit ${dayName} ${meal}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 shrink-0"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {editingSlot && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white capitalize">
                {DAYS[editingSlot.day]} · {editingSlot.meal}
              </h2>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dish Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  placeholder="e.g. Chicken Biryani & Raita"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description / Sides
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estimated Cost ({currency})
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
};
