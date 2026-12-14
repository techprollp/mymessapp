import React from 'react';
import { Database, Download, FileText, X } from 'lucide-react';
import { AppIcon } from './AppIcon';
import type { GlobalSettings } from '../types/mess';

interface DailyBackupModalProps {
  open: boolean;
  todayStr: string;
  settings: GlobalSettings;
  memberCount: number;
  billCount: number;
  busy: boolean;
  onDownloadSql: () => Promise<void>;
  onDownloadPdf: () => void;
  onDismiss: () => void;
}

export const DailyBackupModal: React.FC<DailyBackupModalProps> = ({
  open,
  todayStr,
  settings,
  memberCount,
  billCount,
  busy,
  onDownloadSql,
  onDownloadPdf,
  onDismiss,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4 no-print">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <AppIcon size={44} roomName={settings.roomName} />
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Daily Backup Reminder
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {todayStr} · {settings.roomName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss daily backup reminder"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-900/70 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
          <div className="flex items-center gap-2 font-semibold text-blue-700 dark:text-blue-300">
            <Database className="w-4 h-4" />
            <span>Keep an offline copy of today&apos;s SQLite data</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Currently tracking <span className="font-semibold">{memberCount} roommates</span> and{' '}
            <span className="font-semibold">{billCount} bills</span>. Download a portable backup file to protect your records.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await onDownloadSql();
              onDismiss();
            }}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {busy ? 'Downloading...' : 'Backup .SQL'}
          </button>
          <button
            type="button"
            onClick={() => {
              onDownloadPdf();
              onDismiss();
            }}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-xs font-semibold"
          >
            <FileText className="w-4 h-4" />
            PDF Report
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] px-3 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Remind me tomorrow
          </button>
        </div>
      </div>
    </div>
  );
};
