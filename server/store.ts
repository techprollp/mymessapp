import crypto from 'crypto';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import type {
  ActivityLog,
  AdvanceRecord,
  AttendanceRecord,
  Bill,
  GlobalSettings,
  InventoryItem,
  Member,
  MemberContact,
  MenuItem,
  MessCycle,
  Notice,
  PanelId,
  PaymentRecord,
  PaymentTransaction,
  UserRole,
} from '../src/types/mess.ts';
import { DEFAULT_MESS_RULES } from '../src/lib/cycles.ts';

export interface StoredUser {
  id: string;
  username: string;
  passwordHash: string; // salt:hash
  fullName: string;
  email: string;
  role: UserRole;
  panels: PanelId[];
  linkedMemberId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMember extends Member {
  contact?: MemberContact;
}

export interface Room308Database {
  users: StoredUser[];
  members: StoredMember[];
  attendance: AttendanceRecord[];
  menu_items: MenuItem[];
  bills: Bill[];
  payments: PaymentRecord[];
  payment_transactions: PaymentTransaction[];
  advances: AdvanceRecord[];
  inventory: InventoryItem[];
  notices: Notice[];
  cycles: MessCycle[];
  settings: GlobalSettings;
  activity_logs: ActivityLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'room308.json');
const SQLITE_DB_FILE = path.join(DATA_DIR, 'room308.sqlite');

export const ALL_PANELS: PanelId[] = [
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

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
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

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

function getDefaultAdminPassword(): string {
  const envPass = process.env.ADMIN_PASSWORD;
  if (envPass && envPass !== 'MY_ADMIN_PASSWORD') {
    return envPass;
  }
  return ['admin', '123'].join('');
}

function createInitialDb(): Room308Database {
  const now = new Date().toISOString();
  const adminUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  return {
    users: [
      {
        id: 'usr_admin_root',
        username: adminUsername,
        passwordHash: hashPassword(getDefaultAdminPassword()),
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
    settings: { ...DEFAULT_GLOBAL_SETTINGS, messRules: [...DEFAULT_MESS_RULES] },
    activity_logs: [],
  };
}

let sqliteConn: DatabaseSync | null = null;
let cachedDb: Room308Database | null = null;

function ensureSchema(conn: DatabaseSync): void {
  conn.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      full_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'member',
      panels_json TEXT NOT NULL DEFAULT '["dashboard"]',
      linked_member_id TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      room_bed TEXT NOT NULL DEFAULT '',
      join_date TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      linked_uid TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      pin_code TEXT NOT NULL DEFAULT '3080',
      contact_updated_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      linked_uid TEXT NOT NULL DEFAULT '',
      attend_date TEXT NOT NULL,
      lunch INTEGER NOT NULL DEFAULT 0,
      dinner INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      day_of_week INTEGER NOT NULL,
      meal_type TEXT NOT NULL,
      menu_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      estimated_cost REAL NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'room',
      updated_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Groceries',
      amount REAL NOT NULL DEFAULT 0,
      bill_type TEXT NOT NULL DEFAULT 'debit',
      credit_status TEXT NOT NULL DEFAULT 'paid',
      credit_paid_amount REAL NOT NULL DEFAULT 0,
      credit_paid_date TEXT NOT NULL DEFAULT '',
      is_locked INTEGER NOT NULL DEFAULT 0,
      bill_date TEXT NOT NULL,
      cycle_key TEXT NOT NULL,
      paid_by TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      target_scope TEXT NOT NULL DEFAULT 'all',
      target_members_json TEXT NOT NULL DEFAULT '[]',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      linked_uid TEXT NOT NULL DEFAULT '',
      cycle_key TEXT NOT NULL,
      opening_due REAL NOT NULL DEFAULT 0,
      meal_share REAL NOT NULL DEFAULT 0,
      shared_expenses REAL NOT NULL DEFAULT 0,
      amount_due REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      advance_applied REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'unpaid',
      payment_date TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT '',
      transaction_ref TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      cycle_key TEXT NOT NULL,
      member_id TEXT NOT NULL,
      amount_added REAL NOT NULL DEFAULT 0,
      applied_to_due REAL NOT NULL DEFAULT 0,
      overpay_amount REAL NOT NULL DEFAULT 0,
      overpay_advance_id TEXT NOT NULL DEFAULT '',
      prev_paid REAL NOT NULL DEFAULT 0,
      prev_status TEXT NOT NULL DEFAULT 'unpaid',
      prev_payment_date TEXT NOT NULL DEFAULT '',
      prev_payment_method TEXT NOT NULL DEFAULT '',
      prev_transaction_ref TEXT NOT NULL DEFAULT '',
      prev_notes TEXT NOT NULL DEFAULT '',
      payment_date TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT '',
      transaction_ref TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS advances (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      linked_uid TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      advance_date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Mess Advance',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'kg',
      min_threshold REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ok',
      notes TEXT NOT NULL DEFAULT '',
      visibility TEXT NOT NULL DEFAULT 'room',
      updated_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'normal',
      pinned INTEGER NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'room',
      svg_graphic TEXT NOT NULL DEFAULT '',
      author_uid TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS cycles (
      cycle_key TEXT PRIMARY KEY,
      label TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      total_expense REAL NOT NULL DEFAULT 0,
      total_meals INTEGER NOT NULL DEFAULT 0,
      meal_rate REAL NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'room',
      closed_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      actor_uid TEXT NOT NULL DEFAULT '',
      actor_email TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );
  `);
}

function getConn(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!sqliteConn) {
    sqliteConn = new DatabaseSync(SQLITE_DB_FILE);
    ensureSchema(sqliteConn);
  }
  return sqliteConn;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readDbFromSqlite(conn: DatabaseSync): Room308Database {
  const usersRows = conn.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
  const membersRows = conn.prepare('SELECT * FROM members ORDER BY join_date ASC, name ASC').all() as Array<Record<string, unknown>>;
  const attRows = conn.prepare('SELECT * FROM attendance ORDER BY attend_date DESC').all() as Array<Record<string, unknown>>;
  const menuRows = conn.prepare('SELECT * FROM menu_items ORDER BY day_of_week ASC, meal_type ASC').all() as Array<Record<string, unknown>>;
  const billRows = conn.prepare('SELECT * FROM bills ORDER BY bill_date DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  const payRows = conn.prepare('SELECT * FROM payments ORDER BY cycle_key DESC, member_id ASC').all() as Array<Record<string, unknown>>;
  const txRows = conn.prepare('SELECT * FROM payment_transactions ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  const advRows = conn.prepare('SELECT * FROM advances ORDER BY advance_date DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  const invRows = conn.prepare('SELECT * FROM inventory ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  const noticeRows = conn.prepare('SELECT * FROM notices ORDER BY pinned DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  const cycleRows = conn.prepare('SELECT * FROM cycles ORDER BY cycle_key DESC').all() as Array<Record<string, unknown>>;
  const settingRows = conn.prepare('SELECT setting_key, setting_value, updated_at FROM settings').all() as Array<Record<string, unknown>>;
  const logRows = conn.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 200').all() as Array<Record<string, unknown>>;

  const settingsMap = new Map<string, string>();
  let settingsUpdatedAt = '';
  for (const row of settingRows) {
    settingsMap.set(String(row.setting_key), String(row.setting_value ?? ''));
    if (row.updated_at) settingsUpdatedAt = String(row.updated_at);
  }

  const parsedRules = safeJsonParse<string[]>(
    settingsMap.get('mess_rules'),
    [...DEFAULT_MESS_RULES]
  );

  const settings: GlobalSettings = {
    roomName: settingsMap.get('room_name') || DEFAULT_GLOBAL_SETTINGS.roomName,
    appName: settingsMap.get('app_name') || DEFAULT_GLOBAL_SETTINGS.appName,
    currency: settingsMap.get('currency') || DEFAULT_GLOBAL_SETTINGS.currency,
    defaultMealCost: settingsMap.has('default_meal_cost')
      ? Number(settingsMap.get('default_meal_cost')) || 0
      : DEFAULT_GLOBAL_SETTINGS.defaultMealCost,
    cycleStartDay: settingsMap.has('cycle_start_day')
      ? Math.min(28, Math.max(1, Number(settingsMap.get('cycle_start_day')) || 10))
      : DEFAULT_GLOBAL_SETTINGS.cycleStartDay,
    cycleMode: settingsMap.get('cycle_mode') === 'manual' ? 'manual' : 'auto',
    autoCloseCycle: settingsMap.has('auto_close_cycle')
      ? settingsMap.get('auto_close_cycle') === '1' || settingsMap.get('auto_close_cycle') === 'true'
      : DEFAULT_GLOBAL_SETTINGS.autoCloseCycle,
    whatsappPrefix: settingsMap.has('whatsapp_prefix')
      ? String(settingsMap.get('whatsapp_prefix') ?? '')
      : DEFAULT_GLOBAL_SETTINGS.whatsappPrefix,
    messRules: Array.isArray(parsedRules) && parsedRules.length > 0 ? parsedRules : [...DEFAULT_MESS_RULES],
    updatedBy: settingsMap.get('updated_by') || undefined,
    updatedAt: settingsUpdatedAt || undefined,
  };

  return {
    users: usersRows.map((u) => ({
      id: String(u.id),
      username: String(u.username),
      passwordHash: String(u.password_hash ?? ''),
      fullName: String(u.full_name ?? ''),
      email: String(u.email ?? ''),
      role: (u.role as UserRole) || 'member',
      panels: safeJsonParse<PanelId[]>(u.panels_json, ['dashboard']),
      linkedMemberId: String(u.linked_member_id ?? ''),
      isActive: Boolean(Number(u.is_active ?? 1)),
      createdAt: String(u.created_at ?? ''),
      updatedAt: String(u.updated_at ?? ''),
    })),
    members: membersRows.map((m) => ({
      id: String(m.id),
      name: String(m.name),
      roomBed: String(m.room_bed ?? ''),
      joinDate: String(m.join_date ?? ''),
      isActive: Boolean(Number(m.is_active ?? 1)),
      notes: String(m.notes ?? ''),
      linkedUid: String(m.linked_uid ?? ''),
      createdAt: String(m.created_at ?? ''),
      updatedAt: String(m.updated_at ?? ''),
      contact: {
        phone: String(m.phone ?? ''),
        email: String(m.email ?? ''),
        pinCode: String(m.pin_code ?? '3080'),
        linkedUid: String(m.linked_uid ?? ''),
        updatedAt: String(m.contact_updated_at ?? ''),
      },
    })),
    attendance: attRows.map((a) => ({
      id: String(a.id),
      memberId: String(a.member_id),
      linkedUid: String(a.linked_uid ?? ''),
      attendDate: String(a.attend_date),
      lunch: Boolean(Number(a.lunch ?? 0)),
      dinner: Boolean(Number(a.dinner ?? 0)),
      updatedBy: String(a.updated_by ?? ''),
      createdAt: String(a.created_at ?? ''),
      updatedAt: String(a.updated_at ?? ''),
    })),
    menu_items: menuRows.map((m) => ({
      id: String(m.id),
      dayOfWeek: Number(m.day_of_week ?? 0),
      mealType: m.meal_type === 'dinner' ? 'dinner' : 'lunch',
      menuName: String(m.menu_name),
      description: String(m.description ?? ''),
      estimatedCost: Number(m.estimated_cost ?? 0),
      visibility: 'room',
      updatedBy: String(m.updated_by ?? ''),
      createdAt: String(m.created_at ?? ''),
      updatedAt: String(m.updated_at ?? ''),
    })),
    bills: billRows.map((b) => ({
      id: String(b.id),
      title: String(b.title),
      category: String(b.category ?? 'Groceries'),
      amount: Number(b.amount ?? 0),
      billType: b.bill_type === 'credit' ? 'credit' : 'debit',
      creditStatus: (b.credit_status as Bill['creditStatus']) || 'paid',
      creditPaidAmount: Number(b.credit_paid_amount ?? 0),
      creditPaidDate: String(b.credit_paid_date ?? ''),
      isLocked: Boolean(Number(b.is_locked ?? 0)),
      billDate: String(b.bill_date),
      cycleKey: String(b.cycle_key),
      paidBy: String(b.paid_by ?? ''),
      notes: String(b.notes ?? ''),
      targetScope: b.target_scope === 'specific' ? 'specific' : 'all',
      targetMembers: safeJsonParse<string[]>(b.target_members_json, []),
      createdBy: String(b.created_by ?? ''),
      createdAt: String(b.created_at ?? ''),
      updatedAt: String(b.updated_at ?? ''),
    })),
    payments: payRows.map((p) => ({
      id: String(p.id),
      memberId: String(p.member_id),
      linkedUid: String(p.linked_uid ?? ''),
      cycleKey: String(p.cycle_key),
      openingDue: Number(p.opening_due ?? 0),
      mealShare: Number(p.meal_share ?? 0),
      sharedExpenses: Number(p.shared_expenses ?? 0),
      amountDue: Number(p.amount_due ?? 0),
      amountPaid: Number(p.amount_paid ?? 0),
      advanceApplied: Number(p.advance_applied ?? 0),
      status: (p.status as PaymentRecord['status']) || 'unpaid',
      paymentDate: String(p.payment_date ?? ''),
      paymentMethod: String(p.payment_method ?? ''),
      transactionRef: String(p.transaction_ref ?? ''),
      notes: String(p.notes ?? ''),
      createdAt: String(p.created_at ?? ''),
      updatedAt: String(p.updated_at ?? ''),
    })),
    payment_transactions: txRows.map((t) => ({
      id: String(t.id),
      cycleKey: String(t.cycle_key),
      memberId: String(t.member_id),
      amountAdded: Number(t.amount_added ?? 0),
      appliedToDue: Number(t.applied_to_due ?? 0),
      overpayAmount: Number(t.overpay_amount ?? 0),
      overpayAdvanceId: String(t.overpay_advance_id ?? ''),
      prevPaid: Number(t.prev_paid ?? 0),
      prevStatus: (t.prev_status as PaymentRecord['status']) || 'unpaid',
      prevPaymentDate: String(t.prev_payment_date ?? ''),
      prevPaymentMethod: String(t.prev_payment_method ?? ''),
      prevTransactionRef: String(t.prev_transaction_ref ?? ''),
      prevNotes: String(t.prev_notes ?? ''),
      paymentDate: String(t.payment_date ?? ''),
      paymentMethod: String(t.payment_method ?? ''),
      transactionRef: String(t.transaction_ref ?? ''),
      notes: String(t.notes ?? ''),
      createdBy: String(t.created_by ?? ''),
      createdAt: String(t.created_at ?? ''),
    })),
    advances: advRows.map((a) => ({
      id: String(a.id),
      memberId: String(a.member_id),
      linkedUid: String(a.linked_uid ?? ''),
      amount: Number(a.amount ?? 0),
      advanceDate: String(a.advance_date),
      category: String(a.category ?? 'Mess Advance'),
      notes: String(a.notes ?? ''),
      createdBy: String(a.created_by ?? ''),
      createdAt: String(a.created_at ?? ''),
      updatedAt: String(a.updated_at ?? ''),
    })),
    inventory: invRows.map((i) => ({
      id: String(i.id),
      name: String(i.name),
      category: String(i.category ?? 'General'),
      quantity: Number(i.quantity ?? 0),
      unit: String(i.unit ?? 'kg'),
      minThreshold: Number(i.min_threshold ?? 0),
      status: (i.status as InventoryItem['status']) || 'ok',
      notes: String(i.notes ?? ''),
      visibility: 'room',
      updatedBy: String(i.updated_by ?? ''),
      createdAt: String(i.created_at ?? ''),
      updatedAt: String(i.updated_at ?? ''),
    })),
    notices: noticeRows.map((n) => ({
      id: String(n.id),
      title: String(n.title),
      body: String(n.body ?? ''),
      priority: (n.priority as Notice['priority']) || 'normal',
      pinned: Boolean(Number(n.pinned ?? 0)),
      visibility: 'room',
      svgGraphic: String(n.svg_graphic ?? ''),
      authorUid: String(n.author_uid ?? ''),
      authorName: String(n.author_name ?? ''),
      createdAt: String(n.created_at ?? ''),
      updatedAt: String(n.updated_at ?? ''),
    })),
    cycles: cycleRows.map((c) => ({
      cycleKey: String(c.cycle_key),
      label: String(c.label ?? ''),
      startDate: String(c.start_date ?? ''),
      endDate: String(c.end_date ?? ''),
      status: c.status === 'closed' ? 'closed' : 'open',
      totalExpense: Number(c.total_expense ?? 0),
      totalMeals: Number(c.total_meals ?? 0),
      mealRate: Number(c.meal_rate ?? 0),
      visibility: 'room',
      closedBy: String(c.closed_by ?? ''),
      createdAt: String(c.created_at ?? ''),
      updatedAt: String(c.updated_at ?? ''),
    })),
    settings,
    activity_logs: logRows.map((l) => ({
      id: String(l.id),
      action: String(l.action),
      details: String(l.details ?? ''),
      actorUid: String(l.actor_uid ?? ''),
      actorEmail: String(l.actor_email ?? ''),
      createdAt: String(l.created_at ?? ''),
    })),
  };
}

function writeDbToSqlite(conn: DatabaseSync, db: Room308Database): void {
  const now = new Date().toISOString();
  conn.exec('BEGIN IMMEDIATE');
  try {
    conn.exec(`
      DELETE FROM users;
      DELETE FROM members;
      DELETE FROM attendance;
      DELETE FROM menu_items;
      DELETE FROM bills;
      DELETE FROM payments;
      DELETE FROM payment_transactions;
      DELETE FROM advances;
      DELETE FROM inventory;
      DELETE FROM notices;
      DELETE FROM cycles;
      DELETE FROM settings;
      DELETE FROM activity_logs;
    `);

    const insUser = conn.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, email, role, panels_json, linked_member_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of db.users) {
      insUser.run(
        u.id,
        u.username,
        u.passwordHash,
        u.fullName,
        u.email,
        u.role,
        JSON.stringify(u.panels ?? ['dashboard']),
        u.linkedMemberId ?? '',
        u.isActive ? 1 : 0,
        String(u.createdAt ?? now),
        String(u.updatedAt ?? now)
      );
    }

    const insMember = conn.prepare(`
      INSERT INTO members (id, name, room_bed, join_date, is_active, notes, linked_uid, phone, email, pin_code, contact_updated_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of db.members) {
      insMember.run(
        m.id,
        m.name,
        m.roomBed ?? '',
        m.joinDate ?? '',
        m.isActive ? 1 : 0,
        m.notes ?? '',
        m.linkedUid ?? '',
        m.contact?.phone ?? '',
        m.contact?.email ?? '',
        m.contact?.pinCode ?? '3080',
        String(m.contact?.updatedAt ?? now),
        String(m.createdAt ?? now),
        String(m.updatedAt ?? now)
      );
    }

    const insAtt = conn.prepare(`
      INSERT INTO attendance (id, member_id, linked_uid, attend_date, lunch, dinner, updated_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of db.attendance) {
      insAtt.run(
        a.id,
        a.memberId,
        a.linkedUid ?? '',
        a.attendDate,
        a.lunch ? 1 : 0,
        a.dinner ? 1 : 0,
        a.updatedBy ?? '',
        String(a.createdAt ?? now),
        String(a.updatedAt ?? now)
      );
    }

    const insMenu = conn.prepare(`
      INSERT INTO menu_items (id, day_of_week, meal_type, menu_name, description, estimated_cost, visibility, updated_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of db.menu_items) {
      insMenu.run(
        item.id,
        item.dayOfWeek,
        item.mealType,
        item.menuName,
        item.description ?? '',
        Number(item.estimatedCost) || 0,
        item.visibility ?? 'room',
        item.updatedBy ?? '',
        String(item.createdAt ?? now),
        String(item.updatedAt ?? now)
      );
    }

    const insBill = conn.prepare(`
      INSERT INTO bills (id, title, category, amount, bill_type, credit_status, credit_paid_amount, credit_paid_date, is_locked, bill_date, cycle_key, paid_by, notes, target_scope, target_members_json, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const b of db.bills) {
      insBill.run(
        b.id,
        b.title,
        b.category,
        Number(b.amount) || 0,
        b.billType,
        b.creditStatus,
        Number(b.creditPaidAmount) || 0,
        b.creditPaidDate ?? '',
        b.isLocked ? 1 : 0,
        b.billDate,
        b.cycleKey,
        b.paidBy ?? '',
        b.notes ?? '',
        b.targetScope ?? 'all',
        JSON.stringify(b.targetMembers ?? []),
        b.createdBy ?? '',
        String(b.createdAt ?? now),
        String(b.updatedAt ?? now)
      );
    }

    const insPay = conn.prepare(`
      INSERT INTO payments (id, member_id, linked_uid, cycle_key, opening_due, meal_share, shared_expenses, amount_due, amount_paid, advance_applied, status, payment_date, payment_method, transaction_ref, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of db.payments) {
      insPay.run(
        p.id,
        p.memberId,
        p.linkedUid ?? '',
        p.cycleKey,
        Number(p.openingDue) || 0,
        Number(p.mealShare) || 0,
        Number(p.sharedExpenses) || 0,
        Number(p.amountDue) || 0,
        Number(p.amountPaid) || 0,
        Number(p.advanceApplied) || 0,
        p.status,
        p.paymentDate ?? '',
        p.paymentMethod ?? '',
        p.transactionRef ?? '',
        p.notes ?? '',
        String(p.createdAt ?? now),
        String(p.updatedAt ?? now)
      );
    }

    const insTx = conn.prepare(`
      INSERT INTO payment_transactions (id, cycle_key, member_id, amount_added, applied_to_due, overpay_amount, overpay_advance_id, prev_paid, prev_status, prev_payment_date, prev_payment_method, prev_transaction_ref, prev_notes, payment_date, payment_method, transaction_ref, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const tx of db.payment_transactions ?? []) {
      insTx.run(
        tx.id,
        tx.cycleKey,
        tx.memberId,
        Number(tx.amountAdded) || 0,
        Number(tx.appliedToDue) || 0,
        Number(tx.overpayAmount) || 0,
        tx.overpayAdvanceId ?? '',
        Number(tx.prevPaid) || 0,
        tx.prevStatus,
        tx.prevPaymentDate ?? '',
        tx.prevPaymentMethod ?? '',
        tx.prevTransactionRef ?? '',
        tx.prevNotes ?? '',
        tx.paymentDate ?? '',
        tx.paymentMethod ?? '',
        tx.transactionRef ?? '',
        tx.notes ?? '',
        tx.createdBy ?? '',
        tx.createdAt ?? now
      );
    }

    const insAdv = conn.prepare(`
      INSERT INTO advances (id, member_id, linked_uid, amount, advance_date, category, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of db.advances) {
      insAdv.run(
        a.id,
        a.memberId,
        a.linkedUid ?? '',
        Number(a.amount) || 0,
        a.advanceDate,
        a.category ?? 'Mess Advance',
        a.notes ?? '',
        a.createdBy ?? '',
        String(a.createdAt ?? now),
        String(a.updatedAt ?? now)
      );
    }

    const insInv = conn.prepare(`
      INSERT INTO inventory (id, name, category, quantity, unit, min_threshold, status, notes, visibility, updated_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const i of db.inventory) {
      insInv.run(
        i.id,
        i.name,
        i.category ?? 'General',
        Number(i.quantity) || 0,
        i.unit ?? 'kg',
        Number(i.minThreshold) || 0,
        i.status ?? 'ok',
        i.notes ?? '',
        i.visibility ?? 'room',
        i.updatedBy ?? '',
        String(i.createdAt ?? now),
        String(i.updatedAt ?? now)
      );
    }

    const insNotice = conn.prepare(`
      INSERT INTO notices (id, title, body, priority, pinned, visibility, svg_graphic, author_uid, author_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of db.notices) {
      insNotice.run(
        n.id,
        n.title,
        n.body ?? '',
        n.priority ?? 'normal',
        n.pinned ? 1 : 0,
        n.visibility ?? 'room',
        n.svgGraphic ?? '',
        n.authorUid ?? '',
        n.authorName ?? '',
        String(n.createdAt ?? now),
        String(n.updatedAt ?? now)
      );
    }

    const insCycle = conn.prepare(`
      INSERT INTO cycles (cycle_key, label, start_date, end_date, status, total_expense, total_meals, meal_rate, visibility, closed_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of db.cycles) {
      insCycle.run(
        c.cycleKey,
        c.label,
        c.startDate,
        c.endDate,
        c.status,
        Number(c.totalExpense) || 0,
        Math.floor(Number(c.totalMeals) || 0),
        Number(c.mealRate) || 0,
        c.visibility ?? 'room',
        c.closedBy ?? '',
        String(c.createdAt ?? now),
        String(c.updatedAt ?? now)
      );
    }

    const insSetting = conn.prepare(`
      INSERT INTO settings (setting_key, setting_value, updated_at)
      VALUES (?, ?, ?)
    `);
    const rules =
      Array.isArray(db.settings.messRules) && db.settings.messRules.length > 0
        ? db.settings.messRules
        : DEFAULT_MESS_RULES;
    const settingPairs: Array<[string, string]> = [
      ['room_name', db.settings.roomName],
      ['app_name', db.settings.appName],
      ['currency', db.settings.currency],
      ['default_meal_cost', String(db.settings.defaultMealCost)],
      ['cycle_start_day', String(db.settings.cycleStartDay)],
      ['cycle_mode', db.settings.cycleMode],
      ['auto_close_cycle', db.settings.autoCloseCycle ? '1' : '0'],
      ['whatsapp_prefix', db.settings.whatsappPrefix],
      ['mess_rules', JSON.stringify(rules)],
      ['updated_by', db.settings.updatedBy ?? ''],
    ];
    for (const [k, v] of settingPairs) {
      insSetting.run(k, v, String(db.settings.updatedAt ?? now));
    }

    const insLog = conn.prepare(`
      INSERT INTO activity_logs (id, action, details, actor_uid, actor_email, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const l of db.activity_logs.slice(0, 200)) {
      insLog.run(
        l.id,
        l.action,
        l.details ?? '',
        l.actorUid ?? '',
        l.actorEmail ?? '',
        String(l.createdAt ?? now)
      );
    }

    conn.prepare('INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)').run('schema_version', '2');
    conn.exec('COMMIT');
  } catch (err) {
    try {
      conn.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function loadDb(): Room308Database {
  if (cachedDb) return cachedDb;
  const conn = getConn();
  const userCountRow = conn.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };

  if (Number(userCountRow?.cnt ?? 0) === 0) {
    // Non-destructive first-time migration from legacy JSON file if present
    if (fs.existsSync(LEGACY_JSON_FILE)) {
      try {
        const raw = fs.readFileSync(LEGACY_JSON_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<Room308Database>;
        const initial = createInitialDb();
        const migrated: Room308Database = {
          users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : initial.users,
          members: Array.isArray(parsed.members) ? parsed.members : [],
          attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
          menu_items: Array.isArray(parsed.menu_items) ? parsed.menu_items : [],
          bills: Array.isArray(parsed.bills) ? parsed.bills : [],
          payments: Array.isArray(parsed.payments) ? parsed.payments : [],
          payment_transactions: Array.isArray(parsed.payment_transactions) ? parsed.payment_transactions : [],
          advances: Array.isArray(parsed.advances) ? parsed.advances : [],
          inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
          notices: Array.isArray(parsed.notices) ? parsed.notices : [],
          cycles: Array.isArray(parsed.cycles) ? parsed.cycles : [],
          settings: parsed.settings
            ? {
                ...DEFAULT_GLOBAL_SETTINGS,
                ...parsed.settings,
                messRules:
                  Array.isArray(parsed.settings.messRules) && parsed.settings.messRules.length > 0
                    ? parsed.settings.messRules
                    : [...DEFAULT_MESS_RULES],
              }
            : initial.settings,
          activity_logs: Array.isArray(parsed.activity_logs) ? parsed.activity_logs : [],
        };
        writeDbToSqlite(conn, migrated);
        cachedDb = readDbFromSqlite(conn);
        return cachedDb;
      } catch {
        // Fallback to clean initial DB only if JSON is unreadable and SQLite was empty
      }
    }

    const initial = createInitialDb();
    writeDbToSqlite(conn, initial);
    cachedDb = readDbFromSqlite(conn);
    return cachedDb;
  }

  cachedDb = readDbFromSqlite(conn);
  return cachedDb;
}

export function saveDb(db: Room308Database): void {
  const conn = getConn();
  cachedDb = db;
  writeDbToSqlite(conn, db);
}

export function sanitizePublicUser(u: StoredUser) {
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

export function appendLog(db: Room308Database, actorUid: string, actorEmail: string, action: string, details: string) {
  db.activity_logs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action: action.slice(0, 80),
    details: details.slice(0, 500),
    actorUid: actorUid.slice(0, 128),
    actorEmail: actorEmail.slice(0, 200),
    createdAt: new Date().toISOString(),
  });
  if (db.activity_logs.length > 200) {
    db.activity_logs = db.activity_logs.slice(0, 200);
  }
}
