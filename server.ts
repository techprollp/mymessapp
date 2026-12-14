import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ImageTask, ThinkingLevel } from '@google/genai';
import {
  ALL_PANELS,
  appendLog,
  hashPassword,
  loadDb,
  sanitizePublicUser,
  saveDb,
  type StoredUser,
  verifyPassword,
} from './server/store.ts';
import { computeServerCycleSummary, ensureCyclesUpToDate } from './server/messLogic.ts';
import { generateSqlDump, importSqlDump } from './server/sqlBackup.ts';
import { DEFAULT_MESS_RULES, getNextCycleKey, resolveCycleFromKey } from './src/lib/cycles.ts';
import type { AdvanceRecord, Bill, GlobalSettings, MessCycle, PaymentRecord, PaymentTransaction, UserRole } from './src/types/mess.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : null;

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const BOOTSTRAP_ADMIN_EMAIL = 'craftsnap2026@gmail.com';

interface SessionPayload {
  uid: string;
  username: string;
  role: UserRole;
  memberId?: string;
  exp: number;
}

function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as SessionPayload;
    if (!decoded?.uid || Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string; displayName: string; emailVerified: boolean } | null> {
  if (!idToken || !firebaseConfig?.apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: u.email ?? '',
      displayName: u.displayName ?? u.email?.split('@')[0] ?? 'Room Member',
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  sessionUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const db = loadDb();
  if (payload.memberId && payload.role === 'member') {
    const member = db.members.find((m) => m.id === payload.memberId && m.isActive);
    if (!member) {
      res.status(401).json({ error: 'Member profile inactive or not found.' });
      return;
    }
    req.sessionUser = {
      id: payload.uid,
      username: member.id,
      passwordHash: '',
      fullName: member.name,
      email: member.contact?.email || '',
      role: 'member',
      panels: ['dashboard'],
      linkedMemberId: member.id,
      isActive: true,
      createdAt: String(member.createdAt ?? ''),
      updatedAt: String(member.updatedAt ?? ''),
    };
    next();
    return;
  }
  const user = db.users.find((u) => u.id === payload.uid && u.isActive);
  if (!user) {
    res.status(401).json({ error: 'Account inactive or not found.' });
    return;
  }
  req.sessionUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.sessionUser || req.sessionUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

function requireStaffWrite(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.sessionUser || !['admin', 'manager', 'staff'].includes(req.sessionUser.role)) {
    res.status(403).json({ error: 'Staff or Administrator privileges required.' });
    return;
  }
  next();
}

function requireStaffRead(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.sessionUser || !['admin', 'manager', 'staff', 'viewer'].includes(req.sessionUser.role)) {
    res.status(403).json({ error: 'Staff access required.' });
    return;
  }
  next();
}

function clampStr(v: unknown, max: number): string {
  return String(v ?? '').trim().slice(0, max);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Ensure DB initializes with default admin account on boot & auto-updates cycles
  const bootDb = loadDb();
  if (ensureCyclesUpToDate(bootDb)) {
    saveDb(bootDb);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'room-308-mess-manager' });
  });

  // --- Auth Routes ---
  app.post('/api/auth/login', (req, res) => {
    const username = clampStr(req.body?.username, 80).toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signSessionToken({
      uid: user.id,
      username: user.username,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    });
    appendLog(db, user.id, user.email || user.username, 'Sign In', `Signed in via password (${user.username})`);
    saveDb(db);
    res.json({ token, user: sanitizePublicUser(user) });
  });

  app.post('/api/auth/member-pin', (req, res) => {
    const identifier = clampStr(req.body?.identifier, 120);
    const pinCode = clampStr(req.body?.pinCode, 20);
    if (!identifier || !pinCode) {
      res.status(400).json({ error: 'Member ID (or Name) and Portal PIN are required.' });
      return;
    }

    const db = loadDb();
    const idLower = identifier.toLowerCase();
    const member = db.members.find(
      (m) =>
        m.isActive &&
        (m.id.toLowerCase() === idLower || m.name.trim().toLowerCase() === idLower)
    );
    const expectedPin = (member?.contact?.pinCode || '').trim();
    if (!member || !expectedPin || expectedPin !== pinCode) {
      res.status(401).json({ error: 'Invalid Member ID / Name or PIN.' });
      return;
    }

    const sessionUser: StoredUser = {
      id: `mem_session_${member.id}`,
      username: member.id,
      passwordHash: '',
      fullName: member.name,
      email: member.contact?.email || '',
      role: 'member',
      panels: ['dashboard'],
      linkedMemberId: member.id,
      isActive: true,
      createdAt: String(member.createdAt ?? ''),
      updatedAt: String(member.updatedAt ?? ''),
    };

    const token = signSessionToken({
      uid: sessionUser.id,
      username: sessionUser.username,
      role: 'member',
      memberId: member.id,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    });
    appendLog(db, sessionUser.id, member.name, 'Member PIN Sign In', `${member.name} (${member.id})`);
    saveDb(db);
    res.json({ token, user: sanitizePublicUser(sessionUser) });
  });

  app.post('/api/auth/google', async (req, res) => {
    const idToken = clampStr(req.body?.idToken, 4096);
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'Google token verification failed.' });
      return;
    }

    const db = loadDb();
    const isBootstrap =
      verified.emailVerified && verified.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    let user = db.users.find(
      (u) => u.id === verified.uid || (verified.email && u.email.toLowerCase() === verified.email.toLowerCase())
    );
    const now = new Date().toISOString();

    if (!user) {
      user = {
        id: verified.uid,
        username: (verified.email.split('@')[0] || verified.uid).slice(0, 40).toLowerCase(),
        passwordHash: '',
        fullName: verified.displayName.slice(0, 100),
        email: verified.email.slice(0, 200),
        role: isBootstrap ? 'admin' : 'member',
        panels: isBootstrap ? ALL_PANELS : ['dashboard'],
        linkedMemberId: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveDb(db);
    } else if (isBootstrap && user.role !== 'admin') {
      user.role = 'admin';
      user.panels = ALL_PANELS;
      user.updatedAt = now;
      saveDb(db);
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Your account is currently disabled.' });
      return;
    }

    const token = signSessionToken({
      uid: user.id,
      username: user.username,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    });
    res.json({ token, user: sanitizePublicUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizePublicUser(req.sessionUser!) });
  });

  // --- Mess State Route (Role-Scoped) ---
  app.get('/api/mess/state', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (ensureCyclesUpToDate(db)) {
      saveDb(db);
    }
    const u = req.sessionUser!;
    const isStaff = ['admin', 'manager', 'staff', 'viewer'].includes(u.role);
    const canSeeContact = ['admin', 'manager', 'staff'].includes(u.role);

    if (isStaff) {
      res.json({
        user: sanitizePublicUser(u),
        users: u.role === 'admin' ? db.users.map(sanitizePublicUser) : [],
        members: db.members.map((m) => ({ ...m, contact: canSeeContact ? m.contact : undefined })),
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
        activityLogs: u.role === 'admin' ? db.activity_logs.slice(0, 50) : [],
      });
      return;
    }

    // Member role gets only their own linked member data + public room boards
    const linked = db.members.filter((m) => m.id === u.linkedMemberId || m.linkedUid === u.id);
    const linkedIds = new Set(linked.map((m) => m.id));
    res.json({
      user: sanitizePublicUser(u),
      users: [],
      members: linked.map(({ contact: _c, ...rest }) => rest),
      attendance: db.attendance.filter((a) => linkedIds.has(a.memberId)),
      menuItems: db.menu_items,
      bills: [],
      payments: db.payments.filter((p) => linkedIds.has(p.memberId)),
      paymentTransactions: (db.payment_transactions ?? []).filter((t) => linkedIds.has(t.memberId)),
      advances: db.advances.filter((a) => linkedIds.has(a.memberId)),
      inventory: db.inventory,
      notices: db.notices,
      cycles: db.cycles,
      settings: db.settings,
      activityLogs: [],
    });
  });

  // --- Admin User Management ---
  app.post('/api/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const username = clampStr(req.body?.username, 50).toLowerCase().replace(/[^a-z0-9_.\-]/g, '');
    const password = String(req.body?.password ?? '');
    const fullName = clampStr(req.body?.fullName, 100);
    const email = clampStr(req.body?.email, 200);
    const role: UserRole = ['admin', 'manager', 'staff', 'viewer', 'member'].includes(req.body?.role)
      ? req.body.role
      : 'member';
    const linkedMemberId = clampStr(req.body?.linkedMemberId, 128);

    if (!username || username.length < 2) {
      res.status(400).json({ error: 'Username must be at least 2 characters.' });
      return;
    }
    if (!password || password.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `Username "${username}" already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      username,
      passwordHash: hashPassword(password),
      fullName: fullName || username,
      email: email || `${username}@room308.local`,
      role,
      panels: role === 'admin' ? ALL_PANELS : Array.isArray(req.body?.panels) ? req.body.panels.slice(0, 15) : ['dashboard', 'attendance', 'menu', 'notices'],
      linkedMemberId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    if (linkedMemberId) {
      const m = db.members.find((mem) => mem.id === linkedMemberId);
      if (m) m.linkedUid = newUser.id;
    }

    db.users.push(newUser);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Create User', `${newUser.username} (${newUser.role})`);
    saveDb(db);
    res.json({ user: sanitizePublicUser(newUser) });
  });

  app.put('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (req.body?.fullName !== undefined) target.fullName = clampStr(req.body.fullName, 100);
    if (req.body?.email !== undefined) target.email = clampStr(req.body.email, 200);
    if (req.body?.role && ['admin', 'manager', 'staff', 'viewer', 'member'].includes(req.body.role)) {
      if (target.id !== req.sessionUser!.id) {
        target.role = req.body.role;
      }
    }
    if (req.body?.isActive !== undefined && target.id !== req.sessionUser!.id) {
      target.isActive = Boolean(req.body.isActive);
    }
    if (req.body?.linkedMemberId !== undefined) {
      target.linkedMemberId = clampStr(req.body.linkedMemberId, 128);
      if (target.linkedMemberId) {
        const m = db.members.find((mem) => mem.id === target.linkedMemberId);
        if (m) m.linkedUid = target.id;
      }
    }
    if (typeof req.body?.password === 'string' && req.body.password.length >= 4) {
      target.passwordHash = hashPassword(req.body.password);
    }
    target.updatedAt = new Date().toISOString();
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Update User', `${target.username} (${target.role})`);
    saveDb(db);
    res.json({ user: sanitizePublicUser(target) });
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (req.params.id === req.sessionUser!.id || req.params.id === 'usr_admin_root') {
      res.status(400).json({ error: 'Cannot delete the primary administrator account.' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== req.params.id);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Delete User', req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Members ---
  app.post('/api/members', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const id = req.body?.id ? clampStr(req.body.id, 128) : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const existingIdx = db.members.findIndex((m) => m.id === id);
    const member = {
      id,
      name: clampStr(req.body?.name, 100),
      roomBed: clampStr(req.body?.roomBed, 40),
      joinDate: clampStr(req.body?.joinDate, 10) || now.slice(0, 10),
      isActive: req.body?.isActive === undefined ? true : Boolean(req.body.isActive),
      notes: clampStr(req.body?.notes, 500),
      linkedUid: clampStr(req.body?.linkedUid, 128),
      createdAt: existingIdx >= 0 ? db.members[existingIdx].createdAt : now,
      updatedAt: now,
      contact: {
        phone: clampStr(req.body?.phone, 40),
        email: clampStr(req.body?.email, 200),
        pinCode: clampStr(req.body?.pinCode, 12) || '3080',
        linkedUid: clampStr(req.body?.linkedUid, 128),
        updatedAt: now,
      },
    };
    if (!member.name) {
      res.status(400).json({ error: 'Member name is required.' });
      return;
    }
    if (existingIdx >= 0) db.members[existingIdx] = member;
    else db.members.push(member);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, existingIdx >= 0 ? 'Update Member' : 'Add Member', member.name);
    saveDb(db);
    res.json({ member });
  });

  app.delete('/api/members/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    db.members = db.members.filter((m) => m.id !== req.params.id);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Delete Member', req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Attendance ---
  app.post('/api/attendance', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const u = req.sessionUser!;
    const memberId = clampStr(req.body?.memberId, 128);
    const attendDate = clampStr(req.body?.attendDate, 10);
    const isStaff = ['admin', 'manager', 'staff'].includes(u.role);
    const member = db.members.find((m) => m.id === memberId);

    if (!member || !attendDate) {
      res.status(400).json({ error: 'Valid member and date required.' });
      return;
    }
    if (!isStaff && member.id !== u.linkedMemberId && member.linkedUid !== u.id) {
      res.status(403).json({ error: 'You can only update your own meal attendance.' });
      return;
    }

    const now = new Date().toISOString();
    const id = `${attendDate}_${memberId}`;
    const idx = db.attendance.findIndex((a) => a.id === id);
    const record = {
      id,
      memberId,
      linkedUid: member.linkedUid,
      attendDate,
      lunch: Boolean(req.body?.lunch),
      dinner: Boolean(req.body?.dinner),
      updatedBy: u.id,
      createdAt: idx >= 0 ? db.attendance[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.attendance[idx] = record;
    else db.attendance.push(record);
    saveDb(db);
    res.json({ record });
  });

  app.post('/api/attendance/bulk', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const u = req.sessionUser!;
    const attendDate = clampStr(req.body?.attendDate, 10);
    const meal = req.body?.meal === 'dinner' ? 'dinner' : 'lunch';
    const value = Boolean(req.body?.value);
    const now = new Date().toISOString();

    for (const m of db.members.filter((mem) => mem.isActive)) {
      const id = `${attendDate}_${m.id}`;
      const idx = db.attendance.findIndex((a) => a.id === id);
      const prev = idx >= 0 ? db.attendance[idx] : null;
      const rec = {
        id,
        memberId: m.id,
        linkedUid: m.linkedUid,
        attendDate,
        lunch: meal === 'lunch' ? value : (prev?.lunch ?? false),
        dinner: meal === 'dinner' ? value : (prev?.dinner ?? false),
        updatedBy: u.id,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      if (idx >= 0) db.attendance[idx] = rec;
      else db.attendance.push(rec);
    }
    appendLog(db, u.id, u.username, 'Bulk Attendance', `${meal} = ${value} on ${attendDate}`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Menu ---
  app.post('/api/menu', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const dayOfWeek = Math.min(6, Math.max(0, Number(req.body?.dayOfWeek) || 0));
    const mealType = req.body?.mealType === 'dinner' ? 'dinner' : 'lunch';
    const id = `${dayOfWeek}_${mealType}`;
    const idx = db.menu_items.findIndex((m) => m.id === id);
    const item = {
      id,
      dayOfWeek,
      mealType: mealType as 'lunch' | 'dinner',
      menuName: clampStr(req.body?.menuName, 120),
      description: clampStr(req.body?.description, 400),
      estimatedCost: Math.max(0, Number(req.body?.estimatedCost) || 0),
      visibility: 'room' as const,
      updatedBy: req.sessionUser!.id,
      createdAt: idx >= 0 ? db.menu_items[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.menu_items[idx] = item;
    else db.menu_items.push(item);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Update Menu', `${id}: ${item.menuName}`);
    saveDb(db);
    res.json({ item });
  });

  // --- Bills ---
  app.post('/api/bills', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const id = req.body?.id ? clampStr(req.body.id, 128) : `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.bills.findIndex((b) => b.id === id);
    if (idx >= 0 && db.bills[idx].isLocked && req.sessionUser!.role !== 'admin') {
      res.status(403).json({ error: 'This bill is locked. Only an Administrator can edit it.' });
      return;
    }
    const bill: Bill = {
      id,
      title: clampStr(req.body?.title, 140),
      category: clampStr(req.body?.category, 60) || 'Groceries',
      amount: Math.max(0, Number(req.body?.amount) || 0),
      billType: req.body?.billType === 'credit' ? 'credit' : 'debit',
      creditStatus: ['unpaid', 'partial', 'paid'].includes(req.body?.creditStatus) ? req.body.creditStatus : 'paid',
      creditPaidAmount: Math.max(0, Number(req.body?.creditPaidAmount) || 0),
      creditPaidDate: clampStr(req.body?.creditPaidDate, 10),
      isLocked: req.sessionUser!.role === 'admin' ? Boolean(req.body?.isLocked) : (idx >= 0 ? db.bills[idx].isLocked : false),
      billDate: clampStr(req.body?.billDate, 10) || now.slice(0, 10),
      cycleKey: clampStr(req.body?.cycleKey, 7) || now.slice(0, 7),
      paidBy: clampStr(req.body?.paidBy, 100),
      notes: clampStr(req.body?.notes, 500),
      targetScope: req.body?.targetScope === 'specific' ? 'specific' : 'all',
      targetMembers: Array.isArray(req.body?.targetMembers) ? req.body.targetMembers.slice(0, 50) : [],
      createdBy: idx >= 0 ? db.bills[idx].createdBy : req.sessionUser!.id,
      createdAt: idx >= 0 ? db.bills[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.bills[idx] = bill;
    else db.bills.unshift(bill);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, idx >= 0 ? 'Update Bill' : 'Create Bill', `${bill.title} (${bill.amount})`);
    saveDb(db);
    res.json({ bill });
  });

  app.delete('/api/bills/:id', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const bill = db.bills.find((b) => b.id === req.params.id);
    if (bill?.isLocked && req.sessionUser!.role !== 'admin') {
      res.status(403).json({ error: 'Locked bill can only be deleted by Admin.' });
      return;
    }
    db.bills = db.bills.filter((b) => b.id !== req.params.id);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Delete Bill', bill?.title || req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Payments & Advances ---
  app.post('/api/payments', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const items: Array<Omit<PaymentRecord, 'id'>> = Array.isArray(req.body?.items) ? req.body.items : [req.body];
    for (const p of items) {
      const id = `${p.cycleKey}_${p.memberId}`;
      const idx = db.payments.findIndex((x) => x.id === id);
      const rec: PaymentRecord = {
        id,
        memberId: clampStr(p.memberId, 128),
        linkedUid: clampStr(p.linkedUid, 128),
        cycleKey: clampStr(p.cycleKey, 7),
        openingDue: Number(p.openingDue) || 0,
        mealShare: Number(p.mealShare) || 0,
        sharedExpenses: Number(p.sharedExpenses) || 0,
        amountDue: Number(p.amountDue) || 0,
        amountPaid: Math.max(0, Number(p.amountPaid) || 0),
        advanceApplied: Math.max(0, Number(p.advanceApplied) || 0),
        status: ['unpaid', 'partial', 'paid'].includes(p.status) ? p.status : 'unpaid',
        paymentDate: clampStr(p.paymentDate, 10),
        paymentMethod: clampStr(p.paymentMethod, 40),
        transactionRef: clampStr(p.transactionRef, 80),
        notes: clampStr(p.notes, 400),
        createdAt: idx >= 0 ? db.payments[idx].createdAt : now,
        updatedAt: now,
      };
      if (idx >= 0) db.payments[idx] = rec;
      else db.payments.push(rec);
    }
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Save Payment', `${items.length} ledger row(s) updated`);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/payments/record', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const cycleKey = clampStr(req.body?.cycleKey, 7);
    const memberId = clampStr(req.body?.memberId, 128);
    const amountReceived = Math.max(0, Number(req.body?.amountReceived) || 0);
    const paymentDate = clampStr(req.body?.paymentDate, 10) || now.slice(0, 10);
    const paymentMethod = clampStr(req.body?.paymentMethod, 40) || 'Cash';
    const transactionRef = clampStr(req.body?.transactionRef, 80);
    const notes = clampStr(req.body?.notes, 400);

    if (!cycleKey || !memberId || amountReceived <= 0) {
      res.status(400).json({ error: 'Valid cycleKey, memberId, and positive amountReceived are required.' });
      return;
    }

    const member = db.members.find((m) => m.id === memberId);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const summary = computeServerCycleSummary(db, cycleKey);
    const share = summary.shares.find((s) => s.memberId === memberId);
    if (!share) {
      res.status(404).json({ error: 'Member ledger share not found for this cycle.' });
      return;
    }

    const payId = `${cycleKey}_${memberId}`;
    const existingIdx = db.payments.findIndex((p) => p.id === payId);
    const existing = existingIdx >= 0 ? db.payments[existingIdx] : null;
    const prevPaid = existing?.amountPaid ?? 0;
    const prevStatus: PaymentRecord['status'] = existing?.status ?? (share.amountDue <= 0 ? 'paid' : 'unpaid');
    const prevPaymentDate = existing?.paymentDate ?? '';
    const prevPaymentMethod = existing?.paymentMethod ?? '';
    const prevTransactionRef = existing?.transactionRef ?? '';
    const prevNotes = existing?.notes ?? '';

    const remainingDue = Math.max(0, Number((share.amountDue - prevPaid).toFixed(2)));
    const appliedToDue = Number(Math.min(amountReceived, remainingDue).toFixed(2));
    const overpayAmount = Number(Math.max(0, amountReceived - appliedToDue).toFixed(2));
    const newPaid = Number((prevPaid + appliedToDue).toFixed(2));
    const newStatus: PaymentRecord['status'] =
      share.amountDue <= 0 || newPaid >= share.amountDue - 0.01
        ? 'paid'
        : newPaid > 0
          ? 'partial'
          : 'unpaid';

    const nextCycleKey = getNextCycleKey(cycleKey);
    const nextCycleInfo = resolveCycleFromKey(nextCycleKey, db.settings.cycleStartDay);
    let overpayAdvance: AdvanceRecord | null = null;

    if (overpayAmount > 0.009) {
      overpayAdvance = {
        id: `adv_ovp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        memberId,
        linkedUid: member.linkedUid,
        amount: overpayAmount,
        advanceDate: nextCycleInfo.startDate,
        category: 'Overpay Carryover',
        notes: `Auto-carried overpayment from ${cycleKey} (Paid ${amountReceived}, Bill ${remainingDue})`,
        createdBy: req.sessionUser!.id,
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
      paymentDate,
      paymentMethod,
      transactionRef,
      notes,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (existingIdx >= 0) db.payments[existingIdx] = updatedPayment;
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
      prevStatus,
      prevPaymentDate,
      prevPaymentMethod,
      prevTransactionRef,
      prevNotes,
      paymentDate,
      paymentMethod,
      transactionRef,
      notes,
      createdBy: req.sessionUser!.id,
      createdAt: now,
    };
    db.payment_transactions = db.payment_transactions || [];
    db.payment_transactions.unshift(tx);

    appendLog(
      db,
      req.sessionUser!.id,
      req.sessionUser!.username,
      'Record Payment',
      `${member.name} (${cycleKey}): received ${amountReceived}, applied ${appliedToDue}${overpayAmount > 0 ? `, overpay advance ${overpayAmount} -> ${nextCycleKey}` : ''}`
    );
    saveDb(db);
    res.json({ payment: updatedPayment, transaction: tx, overpayAdvance, nextCycleKey });
  });

  app.post('/api/payments/undo', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const cycleKey = clampStr(req.body?.cycleKey, 7);
    const memberId = clampStr(req.body?.memberId, 128);
    if (!cycleKey || !memberId) {
      res.status(400).json({ error: 'cycleKey and memberId are required.' });
      return;
    }

    db.payment_transactions = db.payment_transactions || [];
    const txIdx = db.payment_transactions.findIndex(
      (t) => t.cycleKey === cycleKey && t.memberId === memberId
    );
    const payId = `${cycleKey}_${memberId}`;
    const payIdx = db.payments.findIndex((p) => p.id === payId);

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
      if (tx.overpayAdvanceId) {
        db.advances = db.advances.filter((a) => a.id !== tx.overpayAdvanceId);
      }
      db.payment_transactions.splice(txIdx, 1);
      appendLog(
        db,
        req.sessionUser!.id,
        req.sessionUser!.username,
        'Undo Payment',
        `Reverted ${tx.amountAdded} for ${memberId} (${cycleKey})${tx.overpayAdvanceId ? ' + removed overpay advance' : ''}`
      );
      saveDb(db);
      res.json({ ok: true, payment: payIdx >= 0 ? db.payments[payIdx] : null, undoneTransaction: tx });
      return;
    }

    if (payIdx >= 0 && db.payments[payIdx].amountPaid > 0) {
      const prevAmt = db.payments[payIdx].amountPaid;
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
      appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Undo Payment', `Reset ${prevAmt} for ${memberId} (${cycleKey})`);
      saveDb(db);
      res.json({ ok: true, payment: db.payments[payIdx] });
      return;
    }

    res.status(404).json({ error: 'No payment found to undo for this member in this cycle.' });
  });

  app.post('/api/advances', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const adv = {
      id: `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      memberId: clampStr(req.body?.memberId, 128),
      linkedUid: clampStr(req.body?.linkedUid, 128),
      amount: Math.max(0, Number(req.body?.amount) || 0),
      advanceDate: clampStr(req.body?.advanceDate, 10) || now.slice(0, 10),
      category: clampStr(req.body?.category, 60) || 'Mess Advance',
      notes: clampStr(req.body?.notes, 400),
      createdBy: req.sessionUser!.id,
      createdAt: now,
      updatedAt: now,
    };
    db.advances.unshift(adv);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Record Advance', `${adv.amount} (${adv.memberId})`);
    saveDb(db);
    res.json({ advance: adv });
  });

  app.delete('/api/advances/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    db.advances = db.advances.filter((a) => a.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Inventory ---
  app.post('/api/inventory', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const id = req.body?.id ? clampStr(req.body.id, 128) : `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.inventory.findIndex((i) => i.id === id);
    const qty = Math.max(0, Number(req.body?.quantity) || 0);
    const min = Math.max(0, Number(req.body?.minThreshold) || 0);
    const item = {
      id,
      name: clampStr(req.body?.name, 100),
      category: clampStr(req.body?.category, 60) || 'General',
      quantity: qty,
      unit: clampStr(req.body?.unit, 30) || 'kg',
      minThreshold: min,
      status: (qty <= 0 ? 'out' : qty <= min ? 'low' : 'ok') as 'ok' | 'low' | 'out',
      notes: clampStr(req.body?.notes, 300),
      visibility: 'room' as const,
      updatedBy: req.sessionUser!.id,
      createdAt: idx >= 0 ? db.inventory[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.inventory[idx] = item;
    else db.inventory.push(item);
    saveDb(db);
    res.json({ item });
  });

  app.delete('/api/inventory/:id', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    db.inventory = db.inventory.filter((i) => i.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Notices ---
  app.post('/api/notices', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const id = req.body?.id ? clampStr(req.body.id, 128) : `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idx = db.notices.findIndex((n) => n.id === id);
    const notice = {
      id,
      title: clampStr(req.body?.title, 140),
      body: clampStr(req.body?.body, 2000),
      priority: (['normal', 'important', 'urgent'].includes(req.body?.priority) ? req.body.priority : 'normal') as 'normal' | 'important' | 'urgent',
      pinned: Boolean(req.body?.pinned),
      visibility: 'room' as const,
      svgGraphic: clampStr(req.body?.svgGraphic, 60000),
      authorUid: req.sessionUser!.id,
      authorName: req.sessionUser!.fullName || req.sessionUser!.username,
      createdAt: idx >= 0 ? db.notices[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.notices[idx] = notice;
    else db.notices.unshift(notice);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Publish Notice', notice.title);
    saveDb(db);
    res.json({ notice });
  });

  app.delete('/api/notices/:id', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    db.notices = db.notices.filter((n) => n.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Cycles & Settings ---
  app.post('/api/cycles', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const cycleKey = clampStr(req.body?.cycleKey, 7);
    const idx = db.cycles.findIndex((c) => c.cycleKey === cycleKey);
    if (idx >= 0 && db.cycles[idx].status === 'closed' && req.body?.status === 'open' && req.sessionUser!.role !== 'admin') {
      res.status(403).json({ error: 'Only Administrator can reopen a closed cycle.' });
      return;
    }
    const rec: MessCycle = {
      cycleKey,
      label: clampStr(req.body?.label, 60),
      startDate: clampStr(req.body?.startDate, 10),
      endDate: clampStr(req.body?.endDate, 10),
      status: req.body?.status === 'closed' ? 'closed' : 'open',
      totalExpense: Math.max(0, Number(req.body?.totalExpense) || 0),
      totalMeals: Math.max(0, Math.floor(Number(req.body?.totalMeals) || 0)),
      mealRate: Math.max(0, Number(req.body?.mealRate) || 0),
      visibility: 'room',
      closedBy: req.body?.status === 'closed' ? req.sessionUser!.id : '',
      createdAt: idx >= 0 ? db.cycles[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) db.cycles[idx] = rec;
    else db.cycles.push(rec);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Update Cycle', `${cycleKey} -> ${rec.status}`);
    saveDb(db);
    res.json({ cycle: rec });
  });

  app.post('/api/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const s = req.body as Partial<GlobalSettings>;
    const cleanRules = Array.isArray(s.messRules)
      ? s.messRules.map((r) => clampStr(r, 240)).filter(Boolean).slice(0, 12)
      : (db.settings.messRules && db.settings.messRules.length > 0 ? db.settings.messRules : DEFAULT_MESS_RULES);
    db.settings = {
      roomName: clampStr(s.roomName, 60) || 'Room 308',
      appName: clampStr(s.appName, 80) || 'Room 308 Mess Manager',
      currency: clampStr(s.currency, 10) || 'AED',
      defaultMealCost: Math.max(0, Number(s.defaultMealCost ?? db.settings.defaultMealCost)),
      cycleStartDay: Math.min(28, Math.max(1, Math.floor(Number(s.cycleStartDay ?? db.settings.cycleStartDay)))),
      cycleMode: s.cycleMode === 'manual' ? 'manual' : 'auto',
      autoCloseCycle: s.autoCloseCycle !== undefined ? Boolean(s.autoCloseCycle) : db.settings.autoCloseCycle,
      whatsappPrefix: clampStr(s.whatsappPrefix, 10),
      messRules: cleanRules.length > 0 ? cleanRules : [...DEFAULT_MESS_RULES],
      updatedBy: req.sessionUser!.id,
      updatedAt: new Date().toISOString(),
    };
    ensureCyclesUpToDate(db);
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Update Settings', `${db.settings.roomName} · ${db.settings.currency}`);
    saveDb(db);
    res.json({ settings: db.settings });
  });

  // --- Sample Seeder ---
  app.post('/api/seed', requireAuth, requireStaffWrite, (req: AuthedRequest, res) => {
    const db = loadDb();
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const d = new Date();
    let y = d.getFullYear();
    let m = d.getMonth();
    if (d.getDate() < db.settings.cycleStartDay) {
      m -= 1;
      if (m < 0) { m = 11; y -= 1; }
    }
    const cycleKey = `${y}-${String(m + 1).padStart(2, '0')}`;

    const sampleMembers = [
      { id: 'mem_r308_01', name: 'Tariq Al Mansoori', roomBed: 'Bed A1', joinDate: '2026-01-10' },
      { id: 'mem_r308_02', name: 'Faisal Khan', roomBed: 'Bed A2', joinDate: '2026-01-10' },
      { id: 'mem_r308_03', name: 'Arjun Menon', roomBed: 'Bed B1', joinDate: '2026-02-01' },
      { id: 'mem_r308_04', name: 'Bilal Ahmed', roomBed: 'Bed B2', joinDate: '2026-02-15' },
      { id: 'mem_r308_05', name: 'Rohan Nair', roomBed: 'Bed C1', joinDate: '2026-03-01' },
      { id: 'mem_r308_06', name: 'Zaid Siddiqui', roomBed: 'Bed C2', joinDate: '2026-03-10' },
    ];

    for (const sm of sampleMembers) {
      if (!db.members.some((x) => x.id === sm.id)) {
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
          updatedBy: req.sessionUser!.id,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const menuSeed: Array<{ day: number; meal: 'lunch' | 'dinner'; name: string; desc: string; cost: number }> = [
      { day: 0, meal: 'lunch', name: 'Chicken Biryani & Raita', desc: 'Basmati rice with spiced chicken & mint yogurt', cost: 16 },
      { day: 0, meal: 'dinner', name: 'Dal Tadka & Chapati', desc: 'Yellow lentils, ghee tempering & wheat rotis', cost: 11 },
      { day: 1, meal: 'lunch', name: 'Grilled Fish & Steamed Rice', desc: 'Lemon-herb hammour fillet with greens', cost: 17 },
      { day: 1, meal: 'dinner', name: 'Chicken Karahi & Naan', desc: 'Wok-tossed tomato ginger chicken', cost: 15 },
      { day: 2, meal: 'lunch', name: 'Chana Masala & Jeera Rice', desc: 'Chickpea curry with cumin rice', cost: 12 },
      { day: 2, meal: 'dinner', name: 'Mutton Korma & Roti', desc: 'Slow-cooked yogurt gravy', cost: 18 },
    ];
    for (const item of menuSeed) {
      const id = `${item.day}_${item.meal}`;
      if (!db.menu_items.some((x) => x.id === id)) {
        db.menu_items.push({
          id,
          dayOfWeek: item.day,
          mealType: item.meal,
          menuName: item.name,
          description: item.desc,
          estimatedCost: item.cost,
          visibility: 'room',
          updatedBy: req.sessionUser!.id,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const sampleBills: Array<Partial<Bill> & { id: string; title: string; amount: number }> = [
      { id: 'bill_r308_01', title: 'Carrefour Weekly Groceries', category: 'Groceries', amount: 640, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 640, paidBy: 'Tariq', notes: 'Rice, flour, oil, spices' },
      { id: 'bill_r308_02', title: 'Al Aweer Fresh Meat & Fish', category: 'Meat & Fish', amount: 420, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 420, paidBy: 'Faisal', notes: 'Chicken & kingfish supply' },
      { id: 'bill_r308_03', title: 'Local Baqala Credit Tab', category: 'Vegetables & Fruits', amount: 285, billType: 'credit', creditStatus: 'partial', creditPaidAmount: 120, paidBy: 'Credit Account', notes: 'Daily tomatoes, onions, greens' },
      { id: 'bill_r308_04', title: 'DEWA & High-Speed Fiber', category: 'Utilities & Internet', amount: 360, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 360, paidBy: 'Tariq', notes: 'Monthly shared utilities' },
    ];
    for (const b of sampleBills) {
      if (!db.bills.some((x) => x.id === b.id)) {
        db.bills.push({
          id: b.id,
          title: b.title,
          category: b.category || 'Groceries',
          amount: b.amount,
          billType: b.billType || 'debit',
          creditStatus: b.creditStatus || 'paid',
          creditPaidAmount: b.creditPaidAmount ?? 0,
          creditPaidDate: b.creditStatus === 'paid' ? today : '',
          isLocked: false,
          billDate: today,
          cycleKey,
          paidBy: b.paidBy || '',
          notes: b.notes || '',
          targetScope: 'all',
          targetMembers: [],
          createdBy: req.sessionUser!.id,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (db.inventory.length === 0) {
      db.inventory.push(
        { id: 'inv_r308_01', name: 'Basmati Rice (India Gate)', category: 'Grains', quantity: 18, unit: 'kg', minThreshold: 5, status: 'ok', notes: 'Pantry stock', visibility: 'room', updatedBy: req.sessionUser!.id, createdAt: now, updatedAt: now },
        { id: 'inv_r308_02', name: 'Cooking Gas Cylinder', category: 'Fuel', quantity: 1, unit: 'cyl', minThreshold: 2, status: 'low', notes: 'Order backup soon', visibility: 'room', updatedBy: req.sessionUser!.id, createdAt: now, updatedAt: now },
        { id: 'inv_r308_03', name: 'Sunflower Cooking Oil', category: 'Oils', quantity: 4, unit: 'L', minThreshold: 2, status: 'ok', notes: 'Pantry stock', visibility: 'room', updatedBy: req.sessionUser!.id, createdAt: now, updatedAt: now }
      );
    }

    if (db.notices.length === 0) {
      db.notices.push({
        id: 'not_r308_welcome',
        title: 'Daily Lunch & Dinner Attendance Reminder',
        body: 'Welcome to Room 308 Mess Manager. Please mark your daily Lunch and Dinner attendance before 10:00 AM to keep cycle shares accurate.',
        priority: 'important',
        pinned: true,
        visibility: 'room',
        svgGraphic: '',
        authorUid: req.sessionUser!.id,
        authorName: req.sessionUser!.fullName,
        createdAt: now,
        updatedAt: now,
      });
    }

    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Load Sample Data', 'Seeded Room 308 sample records');
    saveDb(db);
    res.json({ ok: true });
  });

  // --- SQL & JSON Backup Export / Upload ---
  app.get('/api/backup/sql', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sql = generateSqlDump(db);
    const filename = `room308-backup-${new Date().toISOString().slice(0, 10)}.sql`;
    appendLog(db, req.sessionUser!.id, req.sessionUser!.username, 'Export SQL Backup', filename);
    saveDb(db);
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(sql);
  });

  app.post('/api/backup/import-sql', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const sqlText = typeof req.body?.sql === 'string' ? req.body.sql : '';
    if (!sqlText.trim()) {
      res.status(400).json({ error: 'SQL file content is empty.' });
      return;
    }
    const db = loadDb();
    const result = importSqlDump(sqlText, db, req.sessionUser!.id);
    appendLog(
      db,
      req.sessionUser!.id,
      req.sessionUser!.username,
      'Import SQL Backup',
      `Imported ${result.totalInserted} row(s), skipped ${result.skipped}`
    );
    saveDb(db);
    res.json(result);
  });

  app.get('/api/backup/json', requireAuth, requireAdmin, (_req, res) => {
    const db = loadDb();
    const safeBackup = {
      settings: db.settings,
      members: db.members,
      bills: db.bills,
      menu: db.menu_items,
      payments: db.payments,
      advances: db.advances,
      attendance: db.attendance,
      inventory: db.inventory,
      notices: db.notices,
      exported_at: new Date().toISOString(),
      source: 'Room 308 Mess Manager',
    };
    res.json(safeBackup);
  });

  // --- Editable Layered SVG Generation ---
  app.post('/api/layers/generate', requireAuth, requireStaffRead, async (req: AuthedRequest, res) => {
    try {
      const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!rawPrompt || rawPrompt.length > 500) {
        res.status(400).json({ error: 'Prompt must be between 1 and 500 characters.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(400).json({
          error:
            'No Gemini API key is configured. Add a billing-enabled GEMINI_API_KEY in Settings > Secrets, or use the built-in Room 308 layered SVG templates.',
        });
        return;
      }

      const imageBetaAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion: 'v1beta',
          timeout: 300_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const response = await imageBetaAi.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: {
          parts: [
            {
              text: `Clean blue and white layered vector SVG graphic for Room 308 Mess Manager: ${rawPrompt}. Organize visual elements into clean named <g> layers with crisp editable <text> labels.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          imageConfig: {
            task: ImageTask.SVG_LAYERING,
            aspectRatio: '4:3',
          },
        },
      });

      let svgMarkup = '';
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.thought) continue;
        if (part.inlineData?.data && part.inlineData.mimeType === 'image/svg+xml') {
          svgMarkup = Buffer.from(part.inlineData.data, 'base64').toString('utf-8');
        }
      }

      if (!svgMarkup) {
        res.status(502).json({ error: 'The model did not return an SVG graphic.' });
        return;
      }

      res.json({ svg: svgMarkup });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate layered SVG.';
      const status = message.includes('403') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  const httpServer = http.createServer(app);
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useStaticDist =
    (process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start') &&
    fs.existsSync(distIndex);

  if (!useStaticDist) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Room 308 Mess Manager server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
