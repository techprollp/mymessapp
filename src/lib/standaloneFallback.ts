import { auth, BOOTSTRAP_ADMIN_EMAIL } from './firebase';
import {
  deleteAdvance as fsDeleteAdvance,
  deleteBill as fsDeleteBill,
  deleteInventoryItem as fsDeleteInventoryItem,
  deleteMember as fsDeleteMember,
  deleteNotice as fsDeleteNotice,
  ensureUserDocuments,
  getGlobalSettings,
  getMemberContact,
  listActivityLogs,
  listAdmins,
  listAdvances,
  listAttendance,
  listBills,
  listCycles,
  listInventory,
  listMembers,
  listMenuItems,
  listNotices,
  listPayments,
  listUsers,
  logActivity,
  saveAdvance as fsSaveAdvance,
  saveAttendance as fsSaveAttendance,
  saveBill as fsSaveBill,
  saveCycleStatus as fsSaveCycleStatus,
  saveGlobalSettings,
  saveInventoryItem as fsSaveInventoryItem,
  saveMember as fsSaveMember,
  saveMenuItem as fsSaveMenuItem,
  saveNotice as fsSaveNotice,
  savePayment as fsSavePayment,
  seedSampleRoom308Data,
  updateUserRoleAndLink,
} from './firestoreService';
import {
  calculateCycleShares,
  DEFAULT_MESS_RULES,
  DEFAULT_SETTINGS,
  getMessCycle,
  getNextCycleKey,
  getPreviousCycleKey,
  resolveCycleFromKey,
  toDateStr,
} from './cycles';
import { generateSqlDump, importSqlDump } from './sqlPortable';
import type {
  AdvanceRecord,
  AppUser,
  AttendanceRecord,
  Bill,
  GlobalSettings,
  InventoryItem,
  Member,
  MenuItem,
  MessCycle,
  Notice,
  PanelId,
  PaymentRecord,
  PaymentTransaction,
  Room308Database,
  SqlImportResult,
  StoredUser,
  UserRole,
} from '../types/mess';
import type { MessStateResponse } from './apiClient';

const LOCAL_DB_KEY = 'r308_standalone_db_v1';
const FS_EXTRAS_KEY = 'r308_firestore_extras_v1';

const ALL_PANELS: PanelId[] = [
  'dashboard',
  'members',
  'attendance',
  'menu',
  'bills',
  'payments',
  'advances',
  'inventory',
  'notices',
  'reports',
  'studio',
  'settings',
];

interface StandaloneSession {
  mode: 'local' | 'firestore';
  userId: string;
  role: UserRole;
  linkedMemberId?: string;
}

let activeSession: StandaloneSession | null = null;

function parseSessionToken(token: string | null): StandaloneSession | null {
  if (!token) return activeSession;
  if (token.startsWith('standalone_fs:')) {
    return {
      mode: 'firestore',
      userId: token.slice('standalone_fs:'.length),
      role: activeSession?.role ?? 'member',
      linkedMemberId: activeSession?.linkedMemberId,
    };
  }
  if (token.startsWith('standalone_local:')) {
    const userId = token.slice('standalone_local:'.length);
    if (userId.startsWith('mem_session_')) {
      return {
        mode: 'local',
        userId,
        role: 'member',
        linkedMemberId: userId.slice('mem_session_'.length),
      };
    }
    return {
      mode: 'local',
      userId,
      role: activeSession?.userId === userId ? activeSession.role : 'member',
      linkedMemberId: activeSession?.userId === userId ? activeSession.linkedMemberId : undefined,
    };
  }
  return activeSession;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const buf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if WebCrypto unavailable
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function hashLocalPassword(password: string): Promise<string> {
  const salt = Math.random().toString(36).slice(2, 14);
  const digest = await sha256Hex(`${salt}:${password}`);
  return `sha256:${salt}:${digest}`;
}

async function verifyLocalPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('sha256:')) return false;
  const [, salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const actual = await sha256Hex(`${salt}:${password}`);
  return actual === expected;
}

async function createInitialLocalDb(): Promise<Room308Database> {
  const now = new Date().toISOString();
  const defaultPass = ['admin', '123'].join('');
  return {
    users: [
      {
        id: 'usr_admin_root',
        username: 'admin',
        passwordHash: await hashLocalPassword(defaultPass),
        fullName: 'Room 308 Administrator',
        email: 'admin@room308.local',
        role: 'admin',
        panels: ALL_PANELS,
        linkedMemberId: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    members: [],
    attendance: [],
    menu_items: [],
    bills: [],
    payments: [],
    payment_transactions: [],
    advances: [],
    inventory: [],
    notices: [],
    cycles: [],
    settings: { ...DEFAULT_SETTINGS, messRules: [...DEFAULT_MESS_RULES] },
    activity_logs: [],
  };
}

async function loadLocalDb(): Promise<Room308Database> {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Room308Database>;
      if (Array.isArray(parsed.users) && parsed.users.length > 0) {
        return {
          users: parsed.users,
          members: parsed.members ?? [],
          attendance: parsed.attendance ?? [],
          menu_items: parsed.menu_items ?? [],
          bills: parsed.bills ?? [],
          payments: parsed.payments ?? [],
          payment_transactions: parsed.payment_transactions ?? [],
          advances: parsed.advances ?? [],
          inventory: parsed.inventory ?? [],
          notices: parsed.notices ?? [],
          cycles: parsed.cycles ?? [],
          settings: {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings ?? {}),
            messRules:
              parsed.settings?.messRules && parsed.settings.messRules.length > 0
                ? parsed.settings.messRules
                : [...DEFAULT_MESS_RULES],
          },
          activity_logs: parsed.activity_logs ?? [],
        };
      }
    }
  } catch {
    // fallback to clean initial DB
  }
  const initial = await createInitialLocalDb();
  saveLocalDb(initial);
  return initial;
}

function saveLocalDb(db: Room308Database): void {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
}

function loadFirestoreExtras(): { messRules?: string[]; transactions: PaymentTransaction[] } {
  try {
    const raw = localStorage.getItem(FS_EXTRAS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { messRules?: string[]; transactions?: PaymentTransaction[] };
      return {
        messRules: parsed.messRules,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      };
    }
  } catch {
    // ignore
  }
  return { transactions: [] };
}

function saveFirestoreExtras(extras: { messRules?: string[]; transactions: PaymentTransaction[] }): void {
  localStorage.setItem(FS_EXTRAS_KEY, JSON.stringify(extras));
}

function sanitizeUser(u: StoredUser): AppUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    panels: u.panels,
    linkedMemberId: u.linkedMemberId,
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function appendLocalLog(db: Room308Database, actorUid: string, actorEmail: string, action: string, details: string) {
  db.activity_logs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action: action.slice(0, 80),
    details: details.slice(0, 500),
    actorUid,
    actorEmail,
    createdAt: new Date().toISOString(),
  });
  if (db.activity_logs.length > 200) db.activity_logs = db.activity_logs.slice(0, 200);
}

function ensureCyclesLocal(db: Room308Database): boolean {
  const todayStr = toDateStr(new Date());
  const nowIso = new Date().toISOString();
  const startDay = db.settings.cycleStartDay;
  const current = getMessCycle(todayStr, startDay);
  let changed = false;

  if (!db.cycles.some((c) => c.cycleKey === current.cycleKey)) {
    db.cycles.unshift({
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
    });
    changed = true;
  }

  if (!db.settings.autoCloseCycle) return changed;

  const pastOpen = db.cycles
    .filter((c) => c.status === 'open' && c.endDate && c.endDate < todayStr)
    .sort((a, b) => a.cycleKey.localeCompare(b.cycleKey));

  for (const cycle of pastOpen) {
    const prevKey = getPreviousCycleKey(cycle.cycleKey);
    const summary = calculateCycleShares({
      cycleKey: cycle.cycleKey,
      cycleStartDay: startDay,
      members: db.members,
      bills: db.bills,
      attendance: db.attendance,
      advances: db.advances,
      existingPayments: db.payments.filter((p) => p.cycleKey === cycle.cycleKey),
      previousPayments: db.payments.filter((p) => p.cycleKey === prevKey),
      defaultMealCost: db.settings.defaultMealCost,
      asOfDate: cycle.endDate,
    });

    for (const share of summary.shares) {
      const payId = `${cycle.cycleKey}_${share.memberId}`;
      const idx = db.payments.findIndex((p) => p.id === payId);
      const existing = idx >= 0 ? db.payments[idx] : null;
      const rec: PaymentRecord = {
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
      if (idx >= 0) db.payments[idx] = rec;
      else db.payments.push(rec);
    }

    cycle.status = 'closed';
    cycle.totalExpense = summary.totalExpense;
    cycle.totalMeals = summary.totalMeals;
    cycle.mealRate = summary.mealRate;
    cycle.closedBy = 'auto-cycle';
    cycle.updatedAt = nowIso;
    changed = true;
  }

  return changed;
}

async function resolveCurrentFirestoreUser(): Promise<AppUser> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Authentication required.');
  }
  const email = fbUser.email ?? '';
  const displayName = fbUser.displayName ?? email.split('@')[0] ?? 'Room Member';
  const isBootstrap = Boolean(
    fbUser.emailVerified && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
  const { profile, adminRecord } = await ensureUserDocuments({
    uid: fbUser.uid,
    displayName,
    email,
    photoURL: fbUser.photoURL ?? '',
    isBootstrapAdmin: isBootstrap,
  });
  const role: UserRole = isBootstrap
    ? 'admin'
    : adminRecord?.isActive
      ? adminRecord.role
      : profile.role;
  const appUser: AppUser = {
    id: fbUser.uid,
    username: (email.split('@')[0] || fbUser.uid).slice(0, 40),
    fullName: profile.displayName || displayName,
    email,
    role,
    panels: role === 'admin' ? ALL_PANELS : (adminRecord?.panels ?? ['dashboard']),
    linkedMemberId: profile.linkedMemberId || '',
    isActive: adminRecord ? adminRecord.isActive : true,
  };
  activeSession = {
    mode: 'firestore',
    userId: appUser.id,
    role: appUser.role,
    linkedMemberId: appUser.linkedMemberId,
  };
  return appUser;
}

async function fetchFirestoreState(): Promise<MessStateResponse> {
  const user = await resolveCurrentFirestoreUser();
  const isStaff = ['admin', 'manager', 'staff', 'viewer'].includes(user.role);
  const canSeeContact = ['admin', 'manager', 'staff'].includes(user.role);
  const isSuperAdmin = user.role === 'admin';

  const [
    rawSettings,
    membersList,
    attendance,
    menuItems,
    bills,
    payments,
    advances,
    inventory,
    notices,
    cycles,
    usersProfiles,
    adminRecords,
    activityLogs,
  ] = await Promise.all([
    getGlobalSettings(),
    listMembers(isStaff, user.id),
    listAttendance(isStaff, user.id),
    listMenuItems(),
    isStaff ? listBills() : Promise.resolve([] as Bill[]),
    listPayments(isStaff, user.id),
    listAdvances(isStaff, user.id),
    listInventory(),
    listNotices(),
    listCycles(),
    isSuperAdmin ? listUsers() : Promise.resolve([]),
    isSuperAdmin ? listAdmins() : Promise.resolve([]),
    isSuperAdmin ? listActivityLogs() : Promise.resolve([]),
  ]);

  const membersWithContact: Member[] = await Promise.all(
    membersList.map(async (m) => ({
      ...m,
      contact: canSeeContact ? (await getMemberContact(m.id)) ?? undefined : undefined,
    }))
  );

  const adminMap = new Map(adminRecords.map((a) => [a.uid, a]));
  const users: AppUser[] = usersProfiles.map((p) => {
    const adm = adminMap.get(p.uid);
    return {
      id: p.uid,
      username: p.displayName.toLowerCase().replace(/\s+/g, '_'),
      fullName: p.displayName,
      email: adm?.email ?? '',
      role: adm?.isActive ? adm.role : p.role,
      panels: adm?.panels ?? ['dashboard'],
      linkedMemberId: p.linkedMemberId,
      isActive: adm ? adm.isActive : true,
    };
  });

  const extras = loadFirestoreExtras();
  const settings: GlobalSettings = {
    ...rawSettings,
    messRules: extras.messRules && extras.messRules.length > 0 ? extras.messRules : [...DEFAULT_MESS_RULES],
  };

  return {
    user,
    users,
    members: membersWithContact,
    attendance,
    menuItems,
    bills,
    payments,
    paymentTransactions: extras.transactions,
    advances,
    inventory,
    notices,
    cycles,
    settings,
    activityLogs,
  };
}

export async function standaloneRequest<T>(
  url: string,
  init: RequestInit = {},
  token: string | null = null
): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : {};
  const session = parseSessionToken(token);

  // --- Auth Endpoints ---
  if (url === '/api/auth/login' && method === 'POST') {
    const username = String(body.username ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const db = await loadLocalDb();
    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !user.isActive || !(await verifyLocalPassword(password, user.passwordHash))) {
      throw new Error('Invalid username or password.');
    }
    activeSession = { mode: 'local', userId: user.id, role: user.role, linkedMemberId: user.linkedMemberId };
    appendLocalLog(db, user.id, user.email || user.username, 'Sign In', `Signed in (${user.username})`);
    saveLocalDb(db);
    return { token: `standalone_local:${user.id}`, user: sanitizeUser(user) } as T;
  }

  if (url === '/api/auth/member-pin' && method === 'POST') {
    const identifier = String(body.identifier ?? '').trim().toLowerCase();
    const pinCode = String(body.pinCode ?? '').trim();
    const db = await loadLocalDb();
    const member = db.members.find(
      (m) => m.isActive && (m.id.toLowerCase() === identifier || m.name.trim().toLowerCase() === identifier)
    );
    const expectedPin = (member?.contact?.pinCode || '').trim();
    if (!member || !expectedPin || expectedPin !== pinCode) {
      throw new Error('Invalid Member ID / Name or PIN.');
    }
    const memUser: AppUser = {
      id: `mem_session_${member.id}`,
      username: member.id,
      fullName: member.name,
      email: member.contact?.email || '',
      role: 'member',
      panels: ['dashboard'],
      linkedMemberId: member.id,
      isActive: true,
    };
    activeSession = { mode: 'local', userId: memUser.id, role: 'member', linkedMemberId: member.id };
    return { token: `standalone_local:${memUser.id}`, user: memUser } as T;
  }

  if (url === '/api/auth/google' && method === 'POST') {
    const user = await resolveCurrentFirestoreUser();
    return { token: `standalone_fs:${user.id}`, user } as T;
  }

  // Determine whether we are in Firestore mode or Local mode
  const useFirestore = Boolean(
    session?.mode === 'firestore' || (auth.currentUser && token?.startsWith('standalone_fs:'))
  );

  if (useFirestore) {
    const state = await fetchFirestoreState();
    const uid = state.user.id;
    const isAdmin = state.user.role === 'admin';
    const isStaff = ['admin', 'manager', 'staff'].includes(state.user.role);

    if (url === '/api/mess/state' && method === 'GET') {
      return state as T;
    }

    if (url === '/api/members' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const savedId = await fsSaveMember(body.id ?? null, body);
      await logActivity(uid, state.user.email, body.id ? 'Update Member' : 'Add Member', String(body.name ?? savedId));
      const updated = (await fetchFirestoreState()).members.find((m) => m.id === savedId);
      return { member: updated ?? { id: savedId, ...body } } as T;
    }

    if (url.startsWith('/api/members/') && method === 'DELETE') {
      if (!isAdmin) throw new Error('Admin privileges required.');
      await fsDeleteMember(decodeURIComponent(url.slice('/api/members/'.length)));
      return { ok: true } as T;
    }

    if (url === '/api/attendance' && method === 'POST') {
      const m = state.members.find((x) => x.id === body.memberId);
      await fsSaveAttendance({
        memberId: body.memberId,
        linkedUid: m?.linkedUid ?? '',
        attendDate: body.attendDate,
        lunch: Boolean(body.lunch),
        dinner: Boolean(body.dinner),
        updatedBy: uid,
      });
      return {
        record: {
          id: `${body.attendDate}_${body.memberId}`,
          memberId: body.memberId,
          linkedUid: m?.linkedUid ?? '',
          attendDate: body.attendDate,
          lunch: Boolean(body.lunch),
          dinner: Boolean(body.dinner),
          updatedBy: uid,
        },
      } as T;
    }

    if (url === '/api/attendance/bulk' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const attendDate = String(body.attendDate ?? toDateStr(new Date()));
      const meal = body.meal === 'dinner' ? 'dinner' : 'lunch';
      const val = Boolean(body.value);
      for (const m of state.members.filter((x) => x.isActive)) {
        const prev = state.attendance.find((a) => a.memberId === m.id && a.attendDate === attendDate);
        await fsSaveAttendance({
          memberId: m.id,
          linkedUid: m.linkedUid ?? '',
          attendDate,
          lunch: meal === 'lunch' ? val : Boolean(prev?.lunch),
          dinner: meal === 'dinner' ? val : Boolean(prev?.dinner),
          updatedBy: uid,
        });
      }
      return { ok: true } as T;
    }

    if (url === '/api/menu' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsSaveMenuItem(uid, body);
      return { item: { id: `${body.dayOfWeek}_${body.mealType}`, ...body } } as T;
    }

    if (url === '/api/bills' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const id = await fsSaveBill(uid, body.id ?? null, body);
      return { bill: { id, ...body } } as T;
    }

    if (url.startsWith('/api/bills/') && method === 'DELETE') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsDeleteBill(decodeURIComponent(url.slice('/api/bills/'.length)));
      return { ok: true } as T;
    }

    if (url === '/api/payments' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const items = Array.isArray(body.items) ? body.items : [body];
      for (const p of items) await fsSavePayment(p);
      return { ok: true } as T;
    }

    if (url === '/api/payments/record' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const cycleKey = String(body.cycleKey ?? '');
      const memberId = String(body.memberId ?? '');
      const amountReceived = Math.max(0, Number(body.amountReceived) || 0);
      const member = state.members.find((m) => m.id === memberId);
      if (!member) throw new Error('Member not found.');
      const prevKey = getPreviousCycleKey(cycleKey);
      const summary = calculateCycleShares({
        cycleKey,
        cycleStartDay: state.settings.cycleStartDay,
        members: state.members,
        bills: state.bills,
        attendance: state.attendance,
        advances: state.advances,
        existingPayments: state.payments.filter((p) => p.cycleKey === cycleKey),
        previousPayments: state.payments.filter((p) => p.cycleKey === prevKey),
        defaultMealCost: state.settings.defaultMealCost,
      });
      const share = summary.shares.find((s) => s.memberId === memberId);
      if (!share) throw new Error('Member ledger share not found.');
      const existing = state.payments.find((p) => p.cycleKey === cycleKey && p.memberId === memberId);
      const prevPaid = existing?.amountPaid ?? 0;
      const remainingDue = Math.max(0, Number((share.amountDue - prevPaid).toFixed(2)));
      const appliedToDue = Number(Math.min(amountReceived, remainingDue).toFixed(2));
      const overpayAmount = Number(Math.max(0, amountReceived - appliedToDue).toFixed(2));
      const newPaid = Number((prevPaid + appliedToDue).toFixed(2));
      const newStatus: PaymentRecord['status'] =
        share.amountDue <= 0 || newPaid >= share.amountDue - 0.01 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

      const nextCycleKey = getNextCycleKey(cycleKey);
      const nextInfo = resolveCycleFromKey(nextCycleKey, state.settings.cycleStartDay);
      let overpayAdvance: AdvanceRecord | null = null;
      if (overpayAmount > 0.009) {
        const advPayload = {
          memberId,
          linkedUid: member.linkedUid,
          amount: overpayAmount,
          advanceDate: nextInfo.startDate,
          category: 'Overpay Carryover',
          notes: `Auto-carried overpayment from ${cycleKey}`,
        };
        await fsSaveAdvance(uid, advPayload);
        const refreshedAdvs = await listAdvances(true, uid);
        overpayAdvance =
          refreshedAdvs.find((a) => a.memberId === memberId && a.advanceDate === nextInfo.startDate && a.amount === overpayAmount) ??
          { id: `adv_ovp_${Date.now()}`, ...advPayload, createdBy: uid };
      }

      const payRec = {
        memberId,
        linkedUid: member.linkedUid,
        cycleKey,
        openingDue: share.openingDue,
        mealShare: share.mealShare,
        sharedExpenses: share.sharedExpenses,
        amountDue: share.amountDue,
        amountPaid: newPaid,
        advanceApplied: share.advanceTotal,
        status: newStatus,
        paymentDate: String(body.paymentDate ?? toDateStr(new Date())),
        paymentMethod: String(body.paymentMethod ?? 'Cash'),
        transactionRef: String(body.transactionRef ?? ''),
        notes: String(body.notes ?? ''),
      };
      await fsSavePayment(payRec);

      const extras = loadFirestoreExtras();
      const tx: PaymentTransaction = {
        id: `ptx_${Date.now()}`,
        cycleKey,
        memberId,
        amountAdded: amountReceived,
        appliedToDue,
        overpayAmount,
        overpayAdvanceId: overpayAdvance?.id ?? '',
        prevPaid,
        prevStatus: existing?.status ?? (share.amountDue <= 0 ? 'paid' : 'unpaid'),
        prevPaymentDate: existing?.paymentDate ?? '',
        prevPaymentMethod: existing?.paymentMethod ?? '',
        prevTransactionRef: existing?.transactionRef ?? '',
        prevNotes: existing?.notes ?? '',
        paymentDate: payRec.paymentDate,
        paymentMethod: payRec.paymentMethod,
        transactionRef: payRec.transactionRef,
        notes: payRec.notes,
        createdBy: uid,
        createdAt: new Date().toISOString(),
      };
      extras.transactions.unshift(tx);
      saveFirestoreExtras(extras);
      return { payment: { id: `${cycleKey}_${memberId}`, ...payRec }, transaction: tx, overpayAdvance, nextCycleKey } as T;
    }

    if (url === '/api/payments/undo' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const cycleKey = String(body.cycleKey ?? '');
      const memberId = String(body.memberId ?? '');
      const existing = state.payments.find((p) => p.cycleKey === cycleKey && p.memberId === memberId);
      if (!existing) throw new Error('No payment found to undo.');
      const extras = loadFirestoreExtras();
      const txIdx = extras.transactions.findIndex((t) => t.cycleKey === cycleKey && t.memberId === memberId);
      const tx = txIdx >= 0 ? extras.transactions[txIdx] : null;
      await fsSavePayment({
        ...existing,
        amountPaid: tx ? tx.prevPaid : 0,
        status: tx ? tx.prevStatus : existing.amountDue <= 0 ? 'paid' : 'unpaid',
        paymentDate: tx ? tx.prevPaymentDate : '',
        paymentMethod: tx ? tx.prevPaymentMethod : '',
        transactionRef: tx ? tx.prevTransactionRef : '',
        notes: tx ? tx.prevNotes : '',
      });
      if (tx?.overpayAdvanceId) {
        try {
          await fsDeleteAdvance(tx.overpayAdvanceId);
        } catch {
          // ignore if already removed
        }
      }
      if (txIdx >= 0) {
        extras.transactions.splice(txIdx, 1);
        saveFirestoreExtras(extras);
      }
      return { ok: true, payment: existing } as T;
    }

    if (url === '/api/advances' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsSaveAdvance(uid, body);
      return { advance: { id: `adv_${Date.now()}`, ...body, createdBy: uid } } as T;
    }

    if (url.startsWith('/api/advances/') && method === 'DELETE') {
      if (!isAdmin) throw new Error('Admin privileges required.');
      await fsDeleteAdvance(decodeURIComponent(url.slice('/api/advances/'.length)));
      return { ok: true } as T;
    }

    if (url === '/api/inventory' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      const qty = Math.max(0, Number(body.quantity) || 0);
      const min = Math.max(0, Number(body.minThreshold) || 0);
      const status = qty <= 0 ? 'out' : qty <= min ? 'low' : 'ok';
      await fsSaveInventoryItem(uid, body.id ?? null, { ...body, status });
      return { item: { id: body.id ?? `inv_${Date.now()}`, ...body, status } } as T;
    }

    if (url.startsWith('/api/inventory/') && method === 'DELETE') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsDeleteInventoryItem(decodeURIComponent(url.slice('/api/inventory/'.length)));
      return { ok: true } as T;
    }

    if (url === '/api/notices' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsSaveNotice(uid, state.user.fullName, body.id ?? null, body);
      return { notice: { id: body.id ?? `not_${Date.now()}`, ...body } } as T;
    }

    if (url.startsWith('/api/notices/') && method === 'DELETE') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsDeleteNotice(decodeURIComponent(url.slice('/api/notices/'.length)));
      return { ok: true } as T;
    }

    if (url === '/api/cycles' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await fsSaveCycleStatus(uid, body);
      return { cycle: body } as T;
    }

    if (url === '/api/settings' && method === 'POST') {
      if (!isAdmin) throw new Error('Admin privileges required.');
      await saveGlobalSettings(uid, body);
      const extras = loadFirestoreExtras();
      if (Array.isArray(body.messRules) && body.messRules.length > 0) {
        extras.messRules = body.messRules;
        saveFirestoreExtras(extras);
      }
      return { settings: { ...body, messRules: extras.messRules ?? DEFAULT_MESS_RULES } } as T;
    }

    if (url === '/api/seed' && method === 'POST') {
      if (!isStaff) throw new Error('Staff privileges required.');
      await seedSampleRoom308Data(uid, state.user.fullName);
      return { ok: true } as T;
    }

    if (url.startsWith('/api/users/') && method === 'PUT') {
      if (!isAdmin) throw new Error('Admin privileges required.');
      const targetId = decodeURIComponent(url.slice('/api/users/'.length));
      await updateUserRoleAndLink(targetId, {
        role: body.role ?? 'member',
        linkedMemberId: body.linkedMemberId ?? '',
        displayName: body.fullName ?? 'Room Member',
        email: body.email,
      });
      return { user: { id: targetId, ...body } } as T;
    }

    if (url === '/api/backup/sql' && method === 'GET') {
      const dbSnap: Room308Database = {
        users: [],
        members: state.members,
        attendance: state.attendance,
        menu_items: state.menuItems,
        bills: state.bills,
        payments: state.payments,
        payment_transactions: state.paymentTransactions,
        advances: state.advances,
        inventory: state.inventory,
        notices: state.notices,
        cycles: state.cycles,
        settings: state.settings,
        activity_logs: state.activityLogs,
      };
      return generateSqlDump(dbSnap) as T;
    }

    if (url === '/api/backup/json' && method === 'GET') {
      return {
        settings: state.settings,
        members: state.members,
        bills: state.bills,
        menu: state.menuItems,
        payments: state.payments,
        advances: state.advances,
        attendance: state.attendance,
        inventory: state.inventory,
        notices: state.notices,
        exported_at: new Date().toISOString(),
      } as T;
    }

    if (url === '/api/layers/generate' && method === 'POST') {
      throw new Error('AI SVG generation requires the server API. Please use the built-in Room 308 layered SVG templates.');
    }

    throw new Error(`This action (${url}) requires the backend server.`);
  }

  // --- Local Persistent Store Mode (Admin/Staff & Member PIN on static host) ---
  const db = await loadLocalDb();
  if (ensureCyclesLocal(db)) saveLocalDb(db);

  const actor =
    db.users.find((u) => u.id === session?.userId) ??
    (session?.role === 'member' && session.linkedMemberId
      ? ({
          id: session.userId,
          username: session.linkedMemberId,
          passwordHash: '',
          fullName: db.members.find((m) => m.id === session.linkedMemberId)?.name ?? 'Member',
          email: '',
          role: 'member',
          panels: ['dashboard'],
          linkedMemberId: session.linkedMemberId,
          isActive: true,
          createdAt: '',
          updatedAt: '',
        } as StoredUser)
      : null);

  if (!actor) {
    throw new Error('Session expired. Please sign in again.');
  }

  const isAdmin = actor.role === 'admin';
  const isStaff = ['admin', 'manager', 'staff'].includes(actor.role);
  const canSeeRead = ['admin', 'manager', 'staff', 'viewer'].includes(actor.role);
  const now = new Date().toISOString();

  if (url === '/api/mess/state' && method === 'GET') {
    if (canSeeRead) {
      return {
        user: sanitizeUser(actor),
        users: isAdmin ? db.users.map(sanitizeUser) : [],
        members: db.members.map((m) => ({ ...m, contact: isStaff ? m.contact : undefined })),
        attendance: db.attendance,
        menuItems: db.menu_items,
        bills: db.bills,
        payments: db.payments,
        paymentTransactions: db.payment_transactions ?? [],
        advances: db.advances,
        inventory: db.inventory,
        notices: db.notices,
        cycles: db.cycles,
        settings: db.settings,
        activityLogs: isAdmin ? db.activity_logs.slice(0, 50) : [],
      } as T;
    }
    const linked = db.members.filter((m) => m.id === actor.linkedMemberId || m.linkedUid === actor.id);
    const ids = new Set(linked.map((m) => m.id));
    return {
      user: sanitizeUser(actor),
      users: [],
      members: linked.map(({ contact: _c, ...rest }) => rest),
      attendance: db.attendance.filter((a) => ids.has(a.memberId)),
      menuItems: db.menu_items,
      bills: [],
      payments: db.payments.filter((p) => ids.has(p.memberId)),
      paymentTransactions: db.payment_transactions.filter((t) => ids.has(t.memberId)),
      advances: db.advances.filter((a) => ids.has(a.memberId)),
      inventory: db.inventory,
      notices: db.notices,
      cycles: db.cycles,
      settings: db.settings,
      activityLogs: [],
    } as T;
  }

  if (url === '/api/users' && method === 'POST') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    const username = String(body.username ?? '').trim().toLowerCase().replace(/[^a-z0-9_.\-]/g, '');
    if (username.length < 2) throw new Error('Username must be at least 2 characters.');
    if (String(body.password ?? '').length < 4) throw new Error('Password must be at least 4 characters.');
    if (db.users.some((u) => u.username.toLowerCase() === username)) throw new Error(`Username "${username}" already exists.`);
    const role: UserRole = ['admin', 'manager', 'staff', 'viewer', 'member'].includes(body.role) ? body.role : 'member';
    const newUser: StoredUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      username,
      passwordHash: await hashLocalPassword(String(body.password)),
      fullName: String(body.fullName ?? username),
      email: String(body.email ?? `${username}@room308.local`),
      role,
      panels: role === 'admin' ? ALL_PANELS : ['dashboard', 'attendance', 'menu', 'notices'],
      linkedMemberId: String(body.linkedMemberId ?? ''),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newUser);
    saveLocalDb(db);
    return { user: sanitizeUser(newUser) } as T;
  }

  if (url.startsWith('/api/users/') && method === 'PUT') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    const id = decodeURIComponent(url.slice('/api/users/'.length));
    const target = db.users.find((u) => u.id === id);
    if (!target) throw new Error('User not found.');
    if (body.fullName !== undefined) target.fullName = String(body.fullName);
    if (body.email !== undefined) target.email = String(body.email);
    if (body.role && target.id !== actor.id) target.role = body.role;
    if (body.isActive !== undefined && target.id !== actor.id) target.isActive = Boolean(body.isActive);
    if (body.linkedMemberId !== undefined) target.linkedMemberId = String(body.linkedMemberId);
    if (typeof body.password === 'string' && body.password.length >= 4) {
      target.passwordHash = await hashLocalPassword(body.password);
    }
    target.updatedAt = now;
    saveLocalDb(db);
    return { user: sanitizeUser(target) } as T;
  }

  if (url.startsWith('/api/users/') && method === 'DELETE') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    const id = decodeURIComponent(url.slice('/api/users/'.length));
    db.users = db.users.filter((u) => u.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/members' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = body.id ? String(body.id) : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.members.findIndex((m) => m.id === id);
    const member = {
      id,
      name: String(body.name ?? '').trim(),
      roomBed: String(body.roomBed ?? ''),
      joinDate: String(body.joinDate ?? now.slice(0, 10)),
      isActive: body.isActive === undefined ? true : Boolean(body.isActive),
      notes: String(body.notes ?? ''),
      linkedUid: String(body.linkedUid ?? ''),
      createdAt: idx >= 0 ? db.members[idx].createdAt : now,
      updatedAt: now,
      contact: {
        phone: String(body.phone ?? ''),
        email: String(body.email ?? ''),
        pinCode: String(body.pinCode ?? '3080') || '3080',
        linkedUid: String(body.linkedUid ?? ''),
        updatedAt: now,
      },
    };
    if (!member.name) throw new Error('Member name is required.');
    if (idx >= 0) db.members[idx] = member;
    else db.members.push(member);
    appendLocalLog(db, actor.id, actor.username, idx >= 0 ? 'Update Member' : 'Add Member', member.name);
    saveLocalDb(db);
    return { member } as T;
  }

  if (url.startsWith('/api/members/') && method === 'DELETE') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    const id = decodeURIComponent(url.slice('/api/members/'.length));
    db.members = db.members.filter((m) => m.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/attendance' && method === 'POST') {
    const id = `${body.attendDate}_${body.memberId}`;
    const idx = db.attendance.findIndex((a) => a.id === id);
    const rec: AttendanceRecord = {
      id,
      memberId: String(body.memberId),
      linkedUid: db.members.find((m) => m.id === body.memberId)?.linkedUid ?? '',
      attendDate: String(body.attendDate),
      lunch: Boolean(body.lunch),
      dinner: Boolean(body.dinner),
      updatedBy: actor.id,
      createdAt: idx >= 0 ? db.attendance[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.attendance[idx] = rec;
    else db.attendance.push(rec);
    saveLocalDb(db);
    return { record: rec } as T;
  }

  if (url === '/api/attendance/bulk' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const attendDate = String(body.attendDate);
    const meal = body.meal === 'dinner' ? 'dinner' : 'lunch';
    const val = Boolean(body.value);
    for (const m of db.members.filter((x) => x.isActive)) {
      const id = `${attendDate}_${m.id}`;
      const idx = db.attendance.findIndex((a) => a.id === id);
      const prev = idx >= 0 ? db.attendance[idx] : null;
      const rec: AttendanceRecord = {
        id,
        memberId: m.id,
        linkedUid: m.linkedUid,
        attendDate,
        lunch: meal === 'lunch' ? val : (prev?.lunch ?? false),
        dinner: meal === 'dinner' ? val : (prev?.dinner ?? false),
        updatedBy: actor.id,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      if (idx >= 0) db.attendance[idx] = rec;
      else db.attendance.push(rec);
    }
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/menu' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const dayOfWeek = Math.min(6, Math.max(0, Number(body.dayOfWeek) || 0));
    const mealType = body.mealType === 'dinner' ? 'dinner' : 'lunch';
    const id = `${dayOfWeek}_${mealType}`;
    const idx = db.menu_items.findIndex((m) => m.id === id);
    const item: MenuItem = {
      id,
      dayOfWeek,
      mealType,
      menuName: String(body.menuName ?? ''),
      description: String(body.description ?? ''),
      estimatedCost: Math.max(0, Number(body.estimatedCost) || 0),
      visibility: 'room',
      updatedBy: actor.id,
      createdAt: idx >= 0 ? db.menu_items[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.menu_items[idx] = item;
    else db.menu_items.push(item);
    saveLocalDb(db);
    return { item } as T;
  }

  if (url === '/api/bills' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = body.id ? String(body.id) : `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.bills.findIndex((b) => b.id === id);
    const bill: Bill = {
      id,
      title: String(body.title ?? ''),
      category: String(body.category ?? 'Groceries'),
      amount: Math.max(0, Number(body.amount) || 0),
      billType: body.billType === 'credit' ? 'credit' : 'debit',
      creditStatus: body.creditStatus ?? 'paid',
      creditPaidAmount: Math.max(0, Number(body.creditPaidAmount) || 0),
      creditPaidDate: String(body.creditPaidDate ?? ''),
      isLocked: isAdmin ? Boolean(body.isLocked) : idx >= 0 ? db.bills[idx].isLocked : false,
      billDate: String(body.billDate ?? now.slice(0, 10)),
      cycleKey: String(body.cycleKey ?? now.slice(0, 7)),
      paidBy: String(body.paidBy ?? ''),
      notes: String(body.notes ?? ''),
      targetScope: body.targetScope === 'specific' ? 'specific' : 'all',
      targetMembers: Array.isArray(body.targetMembers) ? body.targetMembers : [],
      createdBy: idx >= 0 ? db.bills[idx].createdBy : actor.id,
      createdAt: idx >= 0 ? db.bills[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.bills[idx] = bill;
    else db.bills.unshift(bill);
    saveLocalDb(db);
    return { bill } as T;
  }

  if (url.startsWith('/api/bills/') && method === 'DELETE') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = decodeURIComponent(url.slice('/api/bills/'.length));
    db.bills = db.bills.filter((b) => b.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/payments' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const items = Array.isArray(body.items) ? body.items : [body];
    for (const p of items) {
      const id = `${p.cycleKey}_${p.memberId}`;
      const idx = db.payments.findIndex((x) => x.id === id);
      const rec: PaymentRecord = { ...p, id, createdAt: idx >= 0 ? db.payments[idx].createdAt : now, updatedAt: now };
      if (idx >= 0) db.payments[idx] = rec;
      else db.payments.push(rec);
    }
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/payments/record' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const cycleKey = String(body.cycleKey ?? '');
    const memberId = String(body.memberId ?? '');
    const amountReceived = Math.max(0, Number(body.amountReceived) || 0);
    const member = db.members.find((m) => m.id === memberId);
    if (!member) throw new Error('Member not found.');
    const prevKey = getPreviousCycleKey(cycleKey);
    const summary = calculateCycleShares({
      cycleKey,
      cycleStartDay: db.settings.cycleStartDay,
      members: db.members,
      bills: db.bills,
      attendance: db.attendance,
      advances: db.advances,
      existingPayments: db.payments.filter((p) => p.cycleKey === cycleKey),
      previousPayments: db.payments.filter((p) => p.cycleKey === prevKey),
      defaultMealCost: db.settings.defaultMealCost,
    });
    const share = summary.shares.find((s) => s.memberId === memberId);
    if (!share) throw new Error('Member ledger share not found.');

    const payId = `${cycleKey}_${memberId}`;
    const idx = db.payments.findIndex((p) => p.id === payId);
    const existing = idx >= 0 ? db.payments[idx] : null;
    const prevPaid = existing?.amountPaid ?? 0;
    const remainingDue = Math.max(0, Number((share.amountDue - prevPaid).toFixed(2)));
    const appliedToDue = Number(Math.min(amountReceived, remainingDue).toFixed(2));
    const overpayAmount = Number(Math.max(0, amountReceived - appliedToDue).toFixed(2));
    const newPaid = Number((prevPaid + appliedToDue).toFixed(2));
    const newStatus: PaymentRecord['status'] =
      share.amountDue <= 0 || newPaid >= share.amountDue - 0.01 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

    const nextCycleKey = getNextCycleKey(cycleKey);
    const nextInfo = resolveCycleFromKey(nextCycleKey, db.settings.cycleStartDay);
    let overpayAdvance: AdvanceRecord | null = null;
    if (overpayAmount > 0.009) {
      overpayAdvance = {
        id: `adv_ovp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        memberId,
        linkedUid: member.linkedUid,
        amount: overpayAmount,
        advanceDate: nextInfo.startDate,
        category: 'Overpay Carryover',
        notes: `Auto-carried overpayment from ${cycleKey}`,
        createdBy: actor.id,
        createdAt: now,
        updatedAt: now,
      };
      db.advances.unshift(overpayAdvance);
    }

    const updatedPayment: PaymentRecord = {
      id: payId,
      memberId,
      linkedUid: member.linkedUid,
      cycleKey,
      openingDue: share.openingDue,
      mealShare: share.mealShare,
      sharedExpenses: share.sharedExpenses,
      amountDue: share.amountDue,
      amountPaid: newPaid,
      advanceApplied: share.advanceTotal,
      status: newStatus,
      paymentDate: String(body.paymentDate ?? now.slice(0, 10)),
      paymentMethod: String(body.paymentMethod ?? 'Cash'),
      transactionRef: String(body.transactionRef ?? ''),
      notes: String(body.notes ?? ''),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (idx >= 0) db.payments[idx] = updatedPayment;
    else db.payments.push(updatedPayment);

    const tx: PaymentTransaction = {
      id: `ptx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      cycleKey,
      memberId,
      amountAdded: amountReceived,
      appliedToDue,
      overpayAmount,
      overpayAdvanceId: overpayAdvance?.id ?? '',
      prevPaid,
      prevStatus: existing?.status ?? (share.amountDue <= 0 ? 'paid' : 'unpaid'),
      prevPaymentDate: existing?.paymentDate ?? '',
      prevPaymentMethod: existing?.paymentMethod ?? '',
      prevTransactionRef: existing?.transactionRef ?? '',
      prevNotes: existing?.notes ?? '',
      paymentDate: updatedPayment.paymentDate,
      paymentMethod: updatedPayment.paymentMethod,
      transactionRef: updatedPayment.transactionRef,
      notes: updatedPayment.notes,
      createdBy: actor.id,
      createdAt: now,
    };
    db.payment_transactions.unshift(tx);
    saveLocalDb(db);
    return { payment: updatedPayment, transaction: tx, overpayAdvance, nextCycleKey } as T;
  }

  if (url === '/api/payments/undo' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const cycleKey = String(body.cycleKey ?? '');
    const memberId = String(body.memberId ?? '');
    const txIdx = db.payment_transactions.findIndex((t) => t.cycleKey === cycleKey && t.memberId === memberId);
    const payIdx = db.payments.findIndex((p) => p.id === `${cycleKey}_${memberId}`);
    if (txIdx >= 0) {
      const tx = db.payment_transactions[txIdx];
      if (payIdx >= 0) {
        db.payments[payIdx] = {
          ...db.payments[payIdx],
          amountPaid: tx.prevPaid,
          status: tx.prevStatus,
          paymentDate: tx.prevPaymentDate,
          paymentMethod: tx.prevPaymentMethod,
          transactionRef: tx.prevTransactionRef,
          notes: tx.prevNotes,
          updatedAt: now,
        };
      }
      if (tx.overpayAdvanceId) db.advances = db.advances.filter((a) => a.id !== tx.overpayAdvanceId);
      db.payment_transactions.splice(txIdx, 1);
      saveLocalDb(db);
      return { ok: true, payment: payIdx >= 0 ? db.payments[payIdx] : null } as T;
    }
    if (payIdx >= 0 && db.payments[payIdx].amountPaid > 0) {
      db.payments[payIdx] = {
        ...db.payments[payIdx],
        amountPaid: 0,
        status: db.payments[payIdx].amountDue <= 0 ? 'paid' : 'unpaid',
        paymentDate: '',
        paymentMethod: '',
        transactionRef: '',
        notes: '',
        updatedAt: now,
      };
      saveLocalDb(db);
      return { ok: true, payment: db.payments[payIdx] } as T;
    }
    throw new Error('No payment found to undo.');
  }

  if (url === '/api/advances' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const adv: AdvanceRecord = {
      id: `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      memberId: String(body.memberId),
      linkedUid: String(body.linkedUid ?? ''),
      amount: Math.max(0, Number(body.amount) || 0),
      advanceDate: String(body.advanceDate ?? now.slice(0, 10)),
      category: String(body.category ?? 'Mess Advance'),
      notes: String(body.notes ?? ''),
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    };
    db.advances.unshift(adv);
    saveLocalDb(db);
    return { advance: adv } as T;
  }

  if (url.startsWith('/api/advances/') && method === 'DELETE') {
    if (!isAdmin) throw new Error('Admin privileges required.');
    const id = decodeURIComponent(url.slice('/api/advances/'.length));
    db.advances = db.advances.filter((a) => a.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/inventory' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = body.id ? String(body.id) : `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.inventory.findIndex((i) => i.id === id);
    const qty = Math.max(0, Number(body.quantity) || 0);
    const min = Math.max(0, Number(body.minThreshold) || 0);
    const item: InventoryItem = {
      id,
      name: String(body.name ?? ''),
      category: String(body.category ?? 'General'),
      quantity: qty,
      unit: String(body.unit ?? 'kg'),
      minThreshold: min,
      status: qty <= 0 ? 'out' : qty <= min ? 'low' : 'ok',
      notes: String(body.notes ?? ''),
      visibility: 'room',
      updatedBy: actor.id,
      createdAt: idx >= 0 ? db.inventory[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.inventory[idx] = item;
    else db.inventory.push(item);
    saveLocalDb(db);
    return { item } as T;
  }

  if (url.startsWith('/api/inventory/') && method === 'DELETE') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = decodeURIComponent(url.slice('/api/inventory/'.length));
    db.inventory = db.inventory.filter((i) => i.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/notices' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = body.id ? String(body.id) : `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.notices.findIndex((n) => n.id === id);
    const notice: Notice = {
      id,
      title: String(body.title ?? ''),
      body: String(body.body ?? ''),
      priority: body.priority ?? 'normal',
      pinned: Boolean(body.pinned),
      visibility: 'room',
      svgGraphic: String(body.svgGraphic ?? ''),
      authorUid: actor.id,
      authorName: actor.fullName || actor.username,
      createdAt: idx >= 0 ? db.notices[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.notices[idx] = notice;
    else db.notices.unshift(notice);
    saveLocalDb(db);
    return { notice } as T;
  }

  if (url.startsWith('/api/notices/') && method === 'DELETE') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const id = decodeURIComponent(url.slice('/api/notices/'.length));
    db.notices = db.notices.filter((n) => n.id !== id);
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/cycles' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const idx = db.cycles.findIndex((c) => c.cycleKey === body.cycleKey);
    const rec: MessCycle = {
      cycleKey: String(body.cycleKey),
      label: String(body.label ?? ''),
      startDate: String(body.startDate ?? ''),
      endDate: String(body.endDate ?? ''),
      status: body.status === 'closed' ? 'closed' : 'open',
      totalExpense: Math.max(0, Number(body.totalExpense) || 0),
      totalMeals: Math.max(0, Math.floor(Number(body.totalMeals) || 0)),
      mealRate: Math.max(0, Number(body.mealRate) || 0),
      visibility: 'room',
      closedBy: body.status === 'closed' ? actor.id : '',
      createdAt: idx >= 0 ? db.cycles[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.cycles[idx] = rec;
    else db.cycles.push(rec);
    saveLocalDb(db);
    return { cycle: rec } as T;
  }

  if (url === '/api/settings' && method === 'POST') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    db.settings = {
      ...db.settings,
      ...body,
      messRules:
        Array.isArray(body.messRules) && body.messRules.length > 0
          ? body.messRules.map(String).filter(Boolean)
          : db.settings.messRules ?? [...DEFAULT_MESS_RULES],
      updatedBy: actor.id,
      updatedAt: now,
    };
    ensureCyclesLocal(db);
    saveLocalDb(db);
    return { settings: db.settings } as T;
  }

  if (url === '/api/seed' && method === 'POST') {
    if (!isStaff) throw new Error('Staff privileges required.');
    const today = toDateStr(new Date());
    const cycleKey = getMessCycle(new Date(), db.settings.cycleStartDay).cycleKey;
    const sampleMembers = [
      { id: 'mem_r308_01', name: 'Tariq Al Mansoori', roomBed: 'Bed A1', joinDate: '2026-01-10' },
      { id: 'mem_r308_02', name: 'Faisal Khan', roomBed: 'Bed A2', joinDate: '2026-01-10' },
      { id: 'mem_r308_03', name: 'Arjun Menon', roomBed: 'Bed B1', joinDate: '2026-02-01' },
      { id: 'mem_r308_04', name: 'Bilal Ahmed', roomBed: 'Bed B2', joinDate: '2026-02-15' },
    ];
    for (const sm of sampleMembers) {
      if (!db.members.some((m) => m.id === sm.id)) {
        db.members.push({
          ...sm,
          isActive: true,
          notes: 'Room 308 resident',
          linkedUid: '',
          createdAt: now,
          updatedAt: now,
          contact: { phone: '+971 50 000 0000', email: '', pinCode: '3080', linkedUid: '', updatedAt: now },
        });
      }
      const attId = `${today}_${sm.id}`;
      if (!db.attendance.some((a) => a.id === attId)) {
        db.attendance.push({
          id: attId,
          memberId: sm.id,
          linkedUid: '',
          attendDate: today,
          lunch: true,
          dinner: true,
          updatedBy: actor.id,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    if (db.bills.length === 0) {
      db.bills.push({
        id: 'bill_r308_01',
        title: 'Carrefour Weekly Groceries',
        category: 'Groceries',
        amount: 640,
        billType: 'debit',
        creditStatus: 'paid',
        creditPaidAmount: 640,
        creditPaidDate: today,
        isLocked: false,
        billDate: today,
        cycleKey,
        paidBy: 'Tariq',
        notes: 'Rice, flour, oil, spices',
        targetScope: 'all',
        targetMembers: [],
        createdBy: actor.id,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveLocalDb(db);
    return { ok: true } as T;
  }

  if (url === '/api/backup/sql' && method === 'GET') {
    return generateSqlDump(db) as T;
  }

  if (url === '/api/backup/import-sql' && method === 'POST') {
    if (!isAdmin) throw new Error('Administrator privileges required.');
    const result: SqlImportResult = importSqlDump(String(body.sql ?? ''), db, actor.id);
    saveLocalDb(db);
    return result as T;
  }

  if (url === '/api/backup/json' && method === 'GET') {
    return {
      settings: db.settings,
      members: db.members,
      bills: db.bills,
      menu: db.menu_items,
      payments: db.payments,
      advances: db.advances,
      attendance: db.attendance,
      inventory: db.inventory,
      notices: db.notices,
      exported_at: now,
    } as T;
  }

  if (url === '/api/layers/generate' && method === 'POST') {
    throw new Error('AI SVG generation requires the live server API. Please use the built-in Room 308 layered SVG templates.');
  }

  throw new Error(`Unsupported local action: ${url}`);
}
