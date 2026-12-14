import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Pin, Plus, Trash2, X } from 'lucide-react';
import { deleteNoticeApi, saveNoticeApi } from '../lib/apiClient';
import { sanitizeSvg } from '../lib/svgTemplates';
import { Notice } from '../types/mess';

interface NoticesPanelProps {
  notices: Notice[];
  uid: string;
  authorName: string;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export const NoticesPanel: React.FC<NoticesPanelProps> = ({
  notices,
  canWrite,
  onRefresh,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<Notice['priority']>('normal');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const sorted = [...notices].sort((a, b) => Number(b.pinned) - Number(a.pinned));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await saveNoticeApi(null, {
        title,
        body,
        priority,
        pinned,
        svgGraphic: '',
      });
      setModalOpen(false);
      setTitle('');
      setBody('');
      setPinned(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Notice Board</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Room 308 announcements, schedule updates, and visual flyers
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Post Notice
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No notices posted yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sorted.map((notice) => (
            <div
              key={notice.id}
              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                      <span
                        className={
                          notice.priority === 'urgent'
                            ? 'text-red-600 dark:text-red-400 font-semibold capitalize'
                            : notice.priority === 'important'
                              ? 'text-blue-600 dark:text-blue-400 font-semibold capitalize'
                              : 'capitalize'
                        }
                      >
                        {notice.priority}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>By {notice.authorName}</span>
                      {notice.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {notice.title}
                    </h3>
                  </div>

                  {canWrite && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteNoticeApi(notice.id);
                        await onRefresh();
                      }}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 mt-3 whitespace-pre-line leading-relaxed">
                  {notice.body}
                </p>

                {notice.svgGraphic && (
                  <div
                    className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 p-2"
                    dangerouslySetInnerHTML={{ __html: sanitizeSvg(notice.svgGraphic) }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Post Notice</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Notice['priority'])}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="w-4 h-4 rounded" />
                Pin notice to top
              </label>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  {saving ? 'Posting...' : 'Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
};
