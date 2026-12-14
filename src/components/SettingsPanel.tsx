import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  KeyRound,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { AppIcon } from './AppIcon';
import {
  createUserAccount,
  deleteUserAccount,
  downloadJsonBackup,
  downloadSqlBackup,
  importSqlBackup,
  saveSettingsApi,
  updateUserAccount,
} from '../lib/apiClient';
import {
  AppUser,
  GlobalSettings,
  Member,
  SqlImportResult,
  UserRole,
} from '../types/mess';

interface SettingsPanelProps {
  settings: GlobalSettings;
  users: AppUser[];
  members: Member[];
  currentUserId: string;
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  onSeedSample: () => Promise<void>;
  seeding: boolean;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  users,
  members,
  currentUserId,
  isSuperAdmin,
  onRefresh,
  onSeedSample,
  seeding,
}) => {
  const [form, setForm] = useState<GlobalSettings>(settings);
  useEffect(() => {
    setForm(settings);
  }, [settings]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Create User Modal State
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('member');
  const [newLinkedMemberId, setNewLinkedMemberId] = useState('');
  const [userError, setUserError] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  // Reset Password Modal
  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // SQL Backup / Upload State
  const sqlInputRef = useRef<HTMLInputElement | null>(null);
  const [sqlBusy, setSqlBusy] = useState(false);
  const [sqlImportResult, setSqlImportResult] = useState<SqlImportResult | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      await saveSettingsApi(form);
      setSavedNotice('Settings saved.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setCreatingUser(true);
    setUserError(null);
    try {
      await createUserAccount({
        username: newUsername,
        password: newPassword,
        fullName: newFullName,
        email: newEmail,
        role: newRole,
        linkedMemberId: newLinkedMemberId,
      });
      setCreateUserOpen(false);
      setNewUsername('');
      setNewPassword('');
      setNewFullName('');
      setNewEmail('');
      setNewRole('member');
      setNewLinkedMemberId('');
      await onRefresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Unable to create user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateUser = async (
    target: AppUser,
    patch: { role?: UserRole; linkedMemberId?: string; isActive?: boolean; password?: string }
  ) => {
    if (!isSuperAdmin) return;
    await updateUserAccount(target.id, patch);
    await onRefresh();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser || resetPasswordVal.length < 4) return;
    await handleUpdateUser(resetUser, { password: resetPasswordVal });
    setResetUser(null);
    setResetPasswordVal('');
  };

  const handleDeleteUser = async (target: AppUser) => {
    if (!isSuperAdmin) return;
    await deleteUserAccount(target.id);
    await onRefresh();
  };

  const handleDownloadSql = async () => {
    setSqlBusy(true);
    setSqlError(null);
    try {
      await downloadSqlBackup();
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Failed to export .sql backup.');
    } finally {
      setSqlBusy(false);
    }
  };

  const handleDownloadJson = async () => {
    setSqlBusy(true);
    setSqlError(null);
    try {
      await downloadJsonBackup();
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Failed to export .json backup.');
    } finally {
      setSqlBusy(false);
    }
  };

  const handleUploadSqlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSqlBusy(true);
    setSqlError(null);
    setSqlImportResult(null);
    try {
      const sqlText = await file.text();
      const result = await importSqlBackup(sqlText);
      setSqlImportResult(result);
      await onRefresh();
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Failed to import .sql file.');
    } finally {
      setSqlBusy(false);
      if (sqlInputRef.current) sqlInputRef.current.value = '';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Settings, Users &amp; SQL Backup
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create user accounts, manage privileges, configure cycles, and export/upload .sql files
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedSample}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 whitespace-nowrap shrink-0"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Loading Sample...' : 'Load Sample Data'}
          </button>
        )}
      </div>

      {/* SQL & JSON Backup / Upload Card */}
      {isSuperAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Database Backup &amp; .SQL Upload
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Download a complete Room 308 .sql dump or upload an existing .sql backup file
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={sqlBusy}
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Backup .SQL
            </button>

            <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-4 h-4" />
              <span>{sqlBusy ? 'Processing...' : 'Upload .SQL File'}</span>
              <input
                ref={sqlInputRef}
                type="file"
                accept=".sql,.txt"
                disabled={sqlBusy}
                onChange={handleUploadSqlFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={sqlBusy}
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Backup .JSON
            </button>
          </div>

          {sqlError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {sqlError}
            </div>
          )}

          {sqlImportResult && (
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  SQL Import Complete: {sqlImportResult.totalInserted} row(s) imported
                  {sqlImportResult.skipped > 0 ? `, ${sqlImportResult.skipped} skipped` : ''}
                </span>
              </div>
              {Object.keys(sqlImportResult.tables).length > 0 && (
                <p className="text-slate-600 dark:text-slate-300 font-mono">
                  {Object.entries(sqlImportResult.tables)
                    .map(([tbl, cnt]) => `${tbl}: ${cnt}`)
                    .join(' · ')}
                </p>
              )}
              {sqlImportResult.errors.length > 0 && (
                <p className="text-amber-700 dark:text-amber-400">
                  {sqlImportResult.errors.join(' | ')}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Admin User Creation & Roles */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                User Accounts &amp; Privileges
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create username/password accounts, assign admin or member roles, and link roommates
              </p>
            </div>
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setUserError(null);
                setCreateUserOpen(true);
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <UserPlus className="w-4 h-4" />
              Create User
            </button>
          )}
        </div>

        {users.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No user accounts loaded.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Account</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Roommate Link</th>
                  <th className="py-3 pr-4">Status</th>
                  {isSuperAdmin && <th className="py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {users.map((u) => {
                  const isSelfOrRoot = u.id === currentUserId || u.id === 'usr_admin_root';
                  return (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{u.fullName}</div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          @{u.username}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={!isSuperAdmin || isSelfOrRoot}
                          value={u.role}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value as UserRole })}
                          className="min-h-[38px] px-2.5 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          <option value="admin">Admin (All Privileges)</option>
                          <option value="manager">Manager</option>
                          <option value="staff">Staff</option>
                          <option value="viewer">Viewer</option>
                          <option value="member">Member (Portal)</option>
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={!isSuperAdmin}
                          value={u.linkedMemberId}
                          onChange={(e) => handleUpdateUser(u, { linkedMemberId: e.target.value })}
                          className="min-h-[38px] px-2.5 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          <option value="">Not linked</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.roomBed || 'Room 308'})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <button
                          type="button"
                          disabled={!isSuperAdmin || isSelfOrRoot}
                          onClick={() => handleUpdateUser(u, { isActive: !u.isActive })}
                          className={`font-semibold ${
                            u.isActive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          } disabled:opacity-70`}
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setResetUser(u);
                                setResetPasswordVal('');
                              }}
                              title="Reset Password"
                              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-600"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            {!isSelfOrRoot && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                title="Delete User"
                                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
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
      </section>

      {/* Room & Cycle Configuration */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AppIcon size={40} roomName={form.roomName} />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Room, Cycle &amp; Mess Rules
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Changing room name updates the number inside the app icon automatically
              </p>
            </div>
          </div>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {savedNotice}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Room Name / Number
            </label>
            <input
              type="text"
              maxLength={60}
              disabled={!isSuperAdmin}
              value={form.roomName}
              onChange={(e) => setForm({ ...form, roomName: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Application Title
            </label>
            <input
              type="text"
              maxLength={80}
              disabled={!isSuperAdmin}
              value={form.appName}
              onChange={(e) => setForm({ ...form, appName: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Currency Code
            </label>
            <input
              type="text"
              maxLength={10}
              disabled={!isSuperAdmin}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Cycle Start Day (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              disabled={!isSuperAdmin}
              value={form.cycleStartDay}
              onChange={(e) => setForm({ ...form, cycleStartDay: Number(e.target.value) || 10 })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Meal Cost ({form.currency})
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              disabled={!isSuperAdmin}
              value={form.defaultMealCost}
              onChange={(e) => setForm({ ...form, defaultMealCost: Number(e.target.value) || 0 })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              WhatsApp Prefix
            </label>
            <input
              type="text"
              maxLength={10}
              disabled={!isSuperAdmin}
              value={form.whatsappPrefix}
              onChange={(e) => setForm({ ...form, whatsappPrefix: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 pt-1">
          <input
            type="checkbox"
            disabled={!isSuperAdmin}
            checked={form.autoCloseCycle}
            onChange={(e) => setForm({ ...form, autoCloseCycle: e.target.checked })}
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          Auto-close cycle when end date passes and open the new billing cycle automatically
        </label>

        {/* Mess Rules Editor */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Mess Rules (Included in Member WhatsApp Welcome &amp; Reports)
            </label>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    messRules: [...(form.messRules ?? []), `${(form.messRules?.length ?? 0) + 1}. `],
                  })
                }
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                + Add Rule
              </button>
            )}
          </div>
          {(form.messRules ?? []).map((rule, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={240}
                disabled={!isSuperAdmin}
                value={rule}
                onChange={(e) => {
                  const next = [...(form.messRules ?? [])];
                  next[idx] = e.target.value;
                  setForm({ ...form, messRules: next });
                }}
                className="flex-1 min-h-[40px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              {isSuperAdmin && (form.messRules?.length ?? 0) > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = (form.messRules ?? []).filter((_, i) => i !== idx);
                    setForm({ ...form, messRules: next });
                  }}
                  aria-label="Remove rule"
                  className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        {isSuperAdmin && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        )}
      </form>

      {/* Create User Modal */}
      {createUserOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create User Account</h2>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {userError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="e.g. tariq"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 4 chars"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Tariq Al Mansoori"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="member">Member (Portal Only)</option>
                    <option value="staff">Staff</option>
                    <option value="manager">Manager</option>
                    <option value="viewer">Viewer</option>
                    <option value="admin">Admin (All Privileges)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Link Roommate
                  </label>
                  <select
                    value={newLinkedMemberId}
                    onChange={(e) => setNewLinkedMemberId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">None</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  maxLength={200}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="member@room308.local"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  {creatingUser ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Reset Password · @{resetUser.username}
              </h2>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  New Password (min 4 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
};
