import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit2,
  Plus,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { deleteMemberApi, saveMemberApi } from '../lib/apiClient';
import { buildWhatsAppUrl, DEFAULT_MESS_RULES, toDateStr } from '../lib/cycles';
import { GlobalSettings, Member } from '../types/mess';

interface MembersPanelProps {
  members: Member[];
  settings: GlobalSettings;
  canWrite: boolean;
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

export function buildMemberWelcomeMessage(member: Member, settings: GlobalSettings): string {
  const rules =
    settings.messRules && settings.messRules.length > 0
      ? settings.messRules
      : DEFAULT_MESS_RULES;
  return [
    `*Welcome to ${settings.roomName} Mess!*`,
    `Name: ${member.name}`,
    `Member ID: *${member.id}*`,
    `Portal PIN: *${member.contact?.pinCode || '3080'}*`,
    `Bed / Room: ${member.roomBed || settings.roomName}`,
    `Join Date: ${member.joinDate}`,
    ``,
    `*Mess Rules:*`,
    ...rules,
  ].join('\n');
}

export const MembersPanel: React.FC<MembersPanelProps> = ({
  members,
  settings,
  canWrite,
  isSuperAdmin,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [saving, setSaving] = useState(false);

  const [savedMemberShare, setSavedMemberShare] = useState<Member | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const [name, setName] = useState('');
  const [roomBed, setRoomBed] = useState('');
  const [joinDate, setJoinDate] = useState(toDateStr(new Date()));
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [linkedUid, setLinkedUid] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pinCode, setPinCode] = useState('3080');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRoomBed('');
    setJoinDate(toDateStr(new Date()));
    setIsActive(true);
    setNotes('');
    setLinkedUid('');
    setPhone('');
    setEmail('');
    setPinCode(String(Math.floor(1000 + Math.random() * 9000)));
    setModalOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setName(m.name);
    setRoomBed(m.roomBed);
    setJoinDate(m.joinDate);
    setIsActive(m.isActive);
    setNotes(m.notes);
    setLinkedUid(m.linkedUid);
    setPhone(m.contact?.phone ?? '');
    setEmail(m.contact?.email ?? '');
    setPinCode(m.contact?.pinCode ?? '3080');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await saveMemberApi(editing?.id ?? null, {
        name,
        roomBed,
        joinDate,
        isActive,
        notes,
        linkedUid,
        phone,
        email,
        pinCode,
      });
      setModalOpen(false);
      setCopiedMsg(false);
      setSavedMemberShare(res.member);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: Member) => {
    await saveMemberApi(m.id, {
      name: m.name,
      roomBed: m.roomBed,
      joinDate: m.joinDate,
      isActive: !m.isActive,
      notes: m.notes,
      linkedUid: m.linkedUid,
      phone: m.contact?.phone ?? '',
      email: m.contact?.email ?? '',
      pinCode: m.contact?.pinCode ?? '3080',
    });
    await onRefresh();
  };

  const handleDelete = async (m: Member) => {
    if (!isSuperAdmin) return;
    await deleteMemberApi(m.id);
    await onRefresh();
  };

  const filtered = members.filter((m) => {
    if (statusFilter === 'active' && !m.isActive) return false;
    if (statusFilter === 'inactive' && m.isActive) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.roomBed.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Roommates</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {members.filter((m) => m.isActive).length} active · {members.length} total members
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {canWrite && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Member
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
            placeholder="Search name, bed, or ID..."
            className="w-full min-h-[44px] pl-10 pr-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No members match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4">ID &amp; PIN</th>
                  <th className="py-3.5 px-4">Room / Bed</th>
                  <th className="py-3.5 px-4">Join Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  {canWrite && <th className="py-3.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((m) => {
                  const welcomeUrl = buildWhatsAppUrl(
                    m.contact?.phone,
                    settings.whatsappPrefix,
                    buildMemberWelcomeMessage(m, settings)
                  );
                  return (
                    <tr key={m.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {m.contact?.phone || m.notes || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div>{m.id}</div>
                        {m.contact?.pinCode && (
                          <div className="text-blue-600 dark:text-blue-400 font-semibold">
                            PIN: {m.contact.pinCode}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {m.roomBed || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {m.joinDate}
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span
                          className={
                            m.isActive
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {m.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <a
                              href={welcomeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send ID, PIN & Mess Rules on WhatsApp"
                              aria-label={`Send WhatsApp to ${m.name}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                            >
                              <Send className="w-4 h-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openEdit(m)}
                              aria-label={`Edit ${m.name}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(m)}
                              aria-label={m.isActive ? `Deactivate ${m.name}` : `Activate ${m.name}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {m.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDelete(m)}
                                aria-label={`Delete ${m.name}`}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit Member' : 'Add Roommate'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Room / Bed
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={roomBed}
                    onChange={(e) => setRoomBed(e.target.value)}
                    placeholder="e.g. Bed A1"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Join Date
                  </label>
                  <input
                    type="date"
                    required
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Portal PIN
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp / Phone
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+971 50..."
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    maxLength={200}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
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

              <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Active mess participant
              </label>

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
                  {saving ? 'Saving...' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Save Direct WhatsApp Share Modal (Member ID, PIN & Mess Rules) */}
      {savedMemberShare && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-base">
                <CheckCircle2 className="w-5 h-5" />
                <span>Member Saved</span>
              </div>
              <button
                type="button"
                onClick={() => setSavedMemberShare(null)}
                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-200 leading-relaxed">
              {buildMemberWelcomeMessage(savedMemberShare, settings)}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={buildWhatsAppUrl(
                  savedMemberShare.contact?.phone,
                  settings.whatsappPrefix,
                  buildMemberWelcomeMessage(savedMemberShare, settings)
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setSavedMemberShare(null)}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
              >
                <Send className="w-4 h-4" />
                Send to WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(buildMemberWelcomeMessage(savedMemberShare, settings));
                  setCopiedMsg(true);
                }}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {copiedMsg ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedMsg ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
