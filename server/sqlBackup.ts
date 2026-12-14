import type { Room308Database, StoredMember } from './store.ts';
import type {
  AdvanceRecord,
  AttendanceRecord,
  Bill,
  InventoryItem,
  MenuItem,
  Notice,
  PaymentRecord,
} from '../src/types/mess.ts';

function sqlVal(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '0';
  const str = String(v)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `'${str}'`;
}

export function generateSqlDump(db: Room308Database): string {
  const lines: string[] = [
    '-- Room 308 Mess Management System SQL Backup',
    `-- Generated at: ${new Date().toISOString()}`,
    '-- Compatible with MySQL 5.7+ / MariaDB and Room 308 SQL Import',
    '',
    'SET NAMES utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `settings` (`setting_key` VARCHAR(64) PRIMARY KEY, `setting_value` TEXT, `updated_at` VARCHAR(32));',
    'CREATE TABLE IF NOT EXISTS `members` (`id` VARCHAR(128) PRIMARY KEY, `name` VARCHAR(100) NOT NULL, `phone` VARCHAR(40), `email` VARCHAR(200), `pin_code` VARCHAR(16), `room_bed` VARCHAR(40), `join_date` VARCHAR(10), `is_active` TINYINT(1) DEFAULT 1, `notes` TEXT, `linked_uid` VARCHAR(128));',
    'CREATE TABLE IF NOT EXISTS `menu_items` (`id` VARCHAR(128) PRIMARY KEY, `day_of_week` INT NOT NULL, `meal_type` VARCHAR(16) NOT NULL, `menu_name` VARCHAR(120) NOT NULL, `description` TEXT, `estimated_cost` DECIMAL(10,2) DEFAULT 0);',
    'CREATE TABLE IF NOT EXISTS `bills` (`id` VARCHAR(128) PRIMARY KEY, `title` VARCHAR(140) NOT NULL, `category` VARCHAR(60), `amount` DECIMAL(10,2) NOT NULL, `bill_type` VARCHAR(16) DEFAULT \'debit\', `credit_status` VARCHAR(16) DEFAULT \'paid\', `credit_paid_amount` DECIMAL(10,2) DEFAULT 0, `credit_paid_date` VARCHAR(10), `is_locked` TINYINT(1) DEFAULT 0, `bill_date` VARCHAR(10) NOT NULL, `month_year` VARCHAR(7) NOT NULL, `paid_by` VARCHAR(100), `notes` TEXT, `target_scope` VARCHAR(16) DEFAULT \'all\', `target_members` TEXT);',
    'CREATE TABLE IF NOT EXISTS `payments` (`id` VARCHAR(128) PRIMARY KEY, `member_id` VARCHAR(128) NOT NULL, `month_year` VARCHAR(7) NOT NULL, `opening_due` DECIMAL(10,2) DEFAULT 0, `meal_share` DECIMAL(10,2) DEFAULT 0, `shared_expenses` DECIMAL(10,2) DEFAULT 0, `amount_due` DECIMAL(10,2) DEFAULT 0, `amount_paid` DECIMAL(10,2) DEFAULT 0, `advance_applied` DECIMAL(10,2) DEFAULT 0, `status` VARCHAR(16) DEFAULT \'unpaid\', `payment_date` VARCHAR(10), `payment_method` VARCHAR(40), `transaction_ref` VARCHAR(80), `notes` TEXT);',
    'CREATE TABLE IF NOT EXISTS `advances` (`id` VARCHAR(128) PRIMARY KEY, `member_id` VARCHAR(128) NOT NULL, `amount` DECIMAL(10,2) NOT NULL, `advance_date` VARCHAR(10) NOT NULL, `category` VARCHAR(60), `notes` TEXT);',
    'CREATE TABLE IF NOT EXISTS `attendance` (`id` VARCHAR(128) PRIMARY KEY, `member_id` VARCHAR(128) NOT NULL, `attend_date` VARCHAR(10) NOT NULL, `lunch` TINYINT(1) DEFAULT 0, `dinner` TINYINT(1) DEFAULT 0);',
    'CREATE TABLE IF NOT EXISTS `inventory` (`id` VARCHAR(128) PRIMARY KEY, `name` VARCHAR(100) NOT NULL, `category` VARCHAR(60), `quantity` DECIMAL(10,2) DEFAULT 0, `unit` VARCHAR(30), `min_threshold` DECIMAL(10,2) DEFAULT 0, `status` VARCHAR(16) DEFAULT \'ok\', `notes` TEXT);',
    'CREATE TABLE IF NOT EXISTS `notices` (`id` VARCHAR(128) PRIMARY KEY, `title` VARCHAR(140) NOT NULL, `body` TEXT, `priority` VARCHAR(16) DEFAULT \'normal\', `pinned` TINYINT(1) DEFAULT 0, `author_name` VARCHAR(100));',
    'CREATE TABLE IF NOT EXISTS `cycles` (`cycle_key` VARCHAR(7) PRIMARY KEY, `label` VARCHAR(60), `start_date` VARCHAR(10), `end_date` VARCHAR(10), `status` VARCHAR(16), `total_expense` DECIMAL(10,2) DEFAULT 0, `total_meals` INT DEFAULT 0, `meal_rate` DECIMAL(10,2) DEFAULT 0, `closed_by` VARCHAR(128));',
    '',
  ];

  // Settings
  const settingPairs: Array<[string, string | number | boolean]> = [
    ['room_name', db.settings.roomName],
    ['app_name', db.settings.appName],
    ['currency', db.settings.currency],
    ['default_meal_cost', db.settings.defaultMealCost],
    ['cycle_start_day', db.settings.cycleStartDay],
    ['cycle_mode', db.settings.cycleMode],
    ['auto_close_cycle', db.settings.autoCloseCycle ? '1' : '0'],
    ['whatsapp_prefix', db.settings.whatsappPrefix],
    ['mess_rules', JSON.stringify(db.settings.messRules ?? [])],
  ];
  for (const [k, v] of settingPairs) {
    lines.push(
      `INSERT INTO \`settings\` (\`setting_key\`, \`setting_value\`, \`updated_at\`) VALUES (${sqlVal(k)}, ${sqlVal(v)}, ${sqlVal(new Date().toISOString())});`
    );
  }
  lines.push('');

  // Members
  for (const m of db.members) {
    lines.push(
      `INSERT INTO \`members\` (\`id\`, \`name\`, \`phone\`, \`email\`, \`pin_code\`, \`room_bed\`, \`join_date\`, \`is_active\`, \`notes\`, \`linked_uid\`) VALUES (${sqlVal(m.id)}, ${sqlVal(m.name)}, ${sqlVal(m.contact?.phone ?? '')}, ${sqlVal(m.contact?.email ?? '')}, ${sqlVal(m.contact?.pinCode ?? '3080')}, ${sqlVal(m.roomBed)}, ${sqlVal(m.joinDate)}, ${sqlVal(m.isActive)}, ${sqlVal(m.notes)}, ${sqlVal(m.linkedUid)});`
    );
  }
  if (db.members.length) lines.push('');

  // Menu items
  for (const item of db.menu_items) {
    lines.push(
      `INSERT INTO \`menu_items\` (\`id\`, \`day_of_week\`, \`meal_type\`, \`menu_name\`, \`description\`, \`estimated_cost\`) VALUES (${sqlVal(item.id)}, ${sqlVal(item.dayOfWeek)}, ${sqlVal(item.mealType)}, ${sqlVal(item.menuName)}, ${sqlVal(item.description)}, ${sqlVal(item.estimatedCost)});`
    );
  }
  if (db.menu_items.length) lines.push('');

  // Bills
  for (const b of db.bills) {
    lines.push(
      `INSERT INTO \`bills\` (\`id\`, \`title\`, \`category\`, \`amount\`, \`bill_type\`, \`credit_status\`, \`credit_paid_amount\`, \`credit_paid_date\`, \`is_locked\`, \`bill_date\`, \`month_year\`, \`paid_by\`, \`notes\`, \`target_scope\`, \`target_members\`) VALUES (${sqlVal(b.id)}, ${sqlVal(b.title)}, ${sqlVal(b.category)}, ${sqlVal(b.amount)}, ${sqlVal(b.billType)}, ${sqlVal(b.creditStatus)}, ${sqlVal(b.creditPaidAmount)}, ${sqlVal(b.creditPaidDate)}, ${sqlVal(b.isLocked)}, ${sqlVal(b.billDate)}, ${sqlVal(b.cycleKey)}, ${sqlVal(b.paidBy)}, ${sqlVal(b.notes)}, ${sqlVal(b.targetScope)}, ${sqlVal(b.targetMembers.join(','))});`
    );
  }
  if (db.bills.length) lines.push('');

  // Payments
  for (const p of db.payments) {
    lines.push(
      `INSERT INTO \`payments\` (\`id\`, \`member_id\`, \`month_year\`, \`opening_due\`, \`meal_share\`, \`shared_expenses\`, \`amount_due\`, \`amount_paid\`, \`advance_applied\`, \`status\`, \`payment_date\`, \`payment_method\`, \`transaction_ref\`, \`notes\`) VALUES (${sqlVal(p.id)}, ${sqlVal(p.memberId)}, ${sqlVal(p.cycleKey)}, ${sqlVal(p.openingDue)}, ${sqlVal(p.mealShare)}, ${sqlVal(p.sharedExpenses)}, ${sqlVal(p.amountDue)}, ${sqlVal(p.amountPaid)}, ${sqlVal(p.advanceApplied)}, ${sqlVal(p.status)}, ${sqlVal(p.paymentDate)}, ${sqlVal(p.paymentMethod)}, ${sqlVal(p.transactionRef)}, ${sqlVal(p.notes)});`
    );
  }
  if (db.payments.length) lines.push('');

  // Advances
  for (const a of db.advances) {
    lines.push(
      `INSERT INTO \`advances\` (\`id\`, \`member_id\`, \`amount\`, \`advance_date\`, \`category\`, \`notes\`) VALUES (${sqlVal(a.id)}, ${sqlVal(a.memberId)}, ${sqlVal(a.amount)}, ${sqlVal(a.advanceDate)}, ${sqlVal(a.category)}, ${sqlVal(a.notes)});`
    );
  }
  if (db.advances.length) lines.push('');

  // Attendance
  for (const att of db.attendance) {
    lines.push(
      `INSERT INTO \`attendance\` (\`id\`, \`member_id\`, \`attend_date\`, \`lunch\`, \`dinner\`) VALUES (${sqlVal(att.id)}, ${sqlVal(att.memberId)}, ${sqlVal(att.attendDate)}, ${sqlVal(att.lunch)}, ${sqlVal(att.dinner)});`
    );
  }
  if (db.attendance.length) lines.push('');

  // Inventory
  for (const inv of db.inventory) {
    lines.push(
      `INSERT INTO \`inventory\` (\`id\`, \`name\`, \`category\`, \`quantity\`, \`unit\`, \`min_threshold\`, \`status\`, \`notes\`) VALUES (${sqlVal(inv.id)}, ${sqlVal(inv.name)}, ${sqlVal(inv.category)}, ${sqlVal(inv.quantity)}, ${sqlVal(inv.unit)}, ${sqlVal(inv.minThreshold)}, ${sqlVal(inv.status)}, ${sqlVal(inv.notes)});`
    );
  }
  if (db.inventory.length) lines.push('');

  // Notices
  for (const n of db.notices) {
    lines.push(
      `INSERT INTO \`notices\` (\`id\`, \`title\`, \`body\`, \`priority\`, \`pinned\`, \`author_name\`) VALUES (${sqlVal(n.id)}, ${sqlVal(n.title)}, ${sqlVal(n.body)}, ${sqlVal(n.priority)}, ${sqlVal(n.pinned)}, ${sqlVal(n.authorName)});`
    );
  }
  if (db.notices.length) lines.push('');

  // Cycles
  for (const c of db.cycles) {
    lines.push(
      `INSERT INTO \`cycles\` (\`cycle_key\`, \`label\`, \`start_date\`, \`end_date\`, \`status\`, \`total_expense\`, \`total_meals\`, \`meal_rate\`, \`closed_by\`) VALUES (${sqlVal(c.cycleKey)}, ${sqlVal(c.label)}, ${sqlVal(c.startDate)}, ${sqlVal(c.endDate)}, ${sqlVal(c.status)}, ${sqlVal(c.totalExpense)}, ${sqlVal(c.totalMeals)}, ${sqlVal(c.mealRate)}, ${sqlVal(c.closedBy)});`
    );
  }

  return lines.join('\n');
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (!inSingle && !inDouble) {
      if ((ch === '-' && next === '-') || ch === '#') {
        inLineComment = true;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
    }

    if (ch === "'" && !inDouble) {
      if (inSingle && next === "'") {
        current += "''";
        i++;
        continue;
      }
      const prev = sql[i - 1] ?? '';
      if (prev !== '\\') {
        inSingle = !inSingle;
      }
    } else if (ch === '"' && !inSingle) {
      const prev = sql[i - 1] ?? '';
      if (prev !== '\\') {
        inDouble = !inDouble;
      }
    }

    if (ch === ';' && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function parseTupleValues(tupleStr: string): Array<string | number | null> {
  const values: Array<string | number | null> = [];
  let i = 0;
  const len = tupleStr.length;

  while (i < len) {
    while (i < len && /\s/.test(tupleStr[i])) i++;
    if (i >= len) break;

    if (tupleStr[i] === "'") {
      i++;
      let out = '';
      while (i < len) {
        const ch = tupleStr[i];
        if (ch === '\\' && i + 1 < len) {
          const esc = tupleStr[i + 1];
          out += esc === 'n' ? '\n' : esc === 'r' ? '\r' : esc === 't' ? '\t' : esc;
          i += 2;
          continue;
        }
        if (ch === "'") {
          if (tupleStr[i + 1] === "'") {
            out += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        out += ch;
        i++;
      }
      values.push(out);
    } else {
      let token = '';
      while (i < len && tupleStr[i] !== ',') {
        token += tupleStr[i];
        i++;
      }
      const trimmed = token.trim();
      if (/^null$/i.test(trimmed)) {
        values.push(null);
      } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        values.push(Number(trimmed));
      } else {
        values.push(trimmed.replace(/^["`]|["`]$/g, ''));
      }
    }

    while (i < len && /\s/.test(tupleStr[i])) i++;
    if (tupleStr[i] === ',') i++;
  }
  return values;
}

function extractValueTuples(valuesClause: string): Array<Array<string | number | null>> {
  const tuples: Array<Array<string | number | null>> = [];
  let i = 0;
  const len = valuesClause.length;

  while (i < len) {
    while (i < len && valuesClause[i] !== '(') i++;
    if (i >= len) break;
    i++; // skip '('
    const start = i;
    let depth = 1;
    let inSingle = false;

    while (i < len && depth > 0) {
      const ch = valuesClause[i];
      if (ch === "'") {
        if (valuesClause[i - 1] !== '\\') {
          if (inSingle && valuesClause[i + 1] === "'") {
            i += 2;
            continue;
          }
          inSingle = !inSingle;
        }
      } else if (!inSingle) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      i++;
    }
    const inner = valuesClause.slice(start, i - 1);
    tuples.push(parseTupleValues(inner));
  }
  return tuples;
}

export interface SqlImportResult {
  tables: Record<string, number>;
  totalInserted: number;
  skipped: number;
  errors: string[];
}

export function importSqlDump(sqlText: string, db: Room308Database, actorUid: string): SqlImportResult {
  const statements = splitSqlStatements(sqlText);
  const tables: Record<string, number> = {};
  const errors: string[] = [];
  let totalInserted = 0;
  let skipped = 0;

  const bump = (t: string) => {
    tables[t] = (tables[t] ?? 0) + 1;
    totalInserted++;
  };

  for (const stmt of statements) {
    const match = stmt.match(
      /^INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?([a-zA-Z0-9_]+)[`"]?\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i
    );
    if (!match) continue;

    const table = match[1].toLowerCase();
    const colsRaw = match[2];
    const valuesClause = match[3];
    const cols = colsRaw
      ? colsRaw.split(',').map((c) => c.trim().replace(/^[`"]|[`"]$/g, '').toLowerCase())
      : null;

    const rows = extractValueTuples(valuesClause);
    for (const row of rows) {
      const rec: Record<string, string | number | null> = {};
      if (cols) {
        cols.forEach((c, idx) => {
          rec[c] = row[idx] ?? null;
        });
      } else {
        row.forEach((val, idx) => {
          rec[String(idx)] = val;
        });
      }

      try {
        const now = new Date().toISOString();
        if (table === 'settings') {
          const key = String(rec.setting_key ?? rec['0'] ?? '');
          const val = String(rec.setting_value ?? rec['1'] ?? '');
          if (!key) {
            skipped++;
            continue;
          }
          if (key === 'room_name' || key === 'roomNo') db.settings.roomName = val;
          else if (key === 'app_name') db.settings.appName = val;
          else if (key === 'currency') db.settings.currency = val;
          else if (key === 'default_meal_cost') db.settings.defaultMealCost = Number(val) || 15;
          else if (key === 'cycle_start_day') db.settings.cycleStartDay = Math.min(28, Math.max(1, Number(val) || 10));
          else if (key === 'cycle_mode') db.settings.cycleMode = val === 'manual' ? 'manual' : 'auto';
          else if (key === 'auto_close_cycle') db.settings.autoCloseCycle = val === '1' || val === 'true';
          else if (key === 'whatsapp_prefix') db.settings.whatsappPrefix = val;
          else if (key === 'mess_rules') {
            try {
              const parsed = JSON.parse(val);
              if (Array.isArray(parsed) && parsed.length > 0) db.settings.messRules = parsed.map(String);
            } catch {
              // ignore invalid JSON rule list
            }
          }
          bump('settings');
        } else if (table === 'members') {
          const id = String(rec.id ?? `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const name = String(rec.name ?? '').trim();
          if (!name) {
            skipped++;
            continue;
          }
          const memberObj: StoredMember = {
            id,
            name,
            roomBed: String(rec.room_bed ?? rec.roombed ?? ''),
            joinDate: String(rec.join_date ?? now.slice(0, 10)).slice(0, 10),
            isActive: rec.is_active === undefined ? true : Boolean(Number(rec.is_active)),
            notes: String(rec.notes ?? ''),
            linkedUid: String(rec.linked_uid ?? ''),
            createdAt: now,
            updatedAt: now,
            contact: {
              phone: String(rec.phone ?? ''),
              email: String(rec.email ?? ''),
              pinCode: String(rec.pin_code ?? '3080'),
              linkedUid: String(rec.linked_uid ?? ''),
              updatedAt: now,
            },
          };
          const idx = db.members.findIndex((m) => m.id === id || m.name.toLowerCase() === name.toLowerCase());
          if (idx >= 0) db.members[idx] = memberObj;
          else db.members.push(memberObj);
          bump('members');
        } else if (table === 'menu_items') {
          const day = Number(rec.day_of_week ?? 0);
          const mealType = String(rec.meal_type ?? 'lunch') === 'dinner' ? 'dinner' : 'lunch';
          const menuName = String(rec.menu_name ?? '').trim();
          if (!menuName) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `${day}_${mealType}`);
          const item: MenuItem = {
            id,
            dayOfWeek: Math.min(6, Math.max(0, day)),
            mealType,
            menuName,
            description: String(rec.description ?? ''),
            estimatedCost: Number(rec.estimated_cost ?? 0) || 0,
            visibility: 'room',
            updatedBy: actorUid,
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.menu_items.findIndex((m) => m.id === id);
          if (idx >= 0) db.menu_items[idx] = item;
          else db.menu_items.push(item);
          bump('menu_items');
        } else if (table === 'bills') {
          const title = String(rec.title ?? '').trim();
          if (!title) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const billDate = String(rec.bill_date ?? now.slice(0, 10)).slice(0, 10);
          const cycleKey = String(rec.month_year ?? rec.cycle_key ?? billDate.slice(0, 7)).slice(0, 7);
          const targetRaw = String(rec.target_members ?? '');
          const targetMembers = targetRaw
            ? targetRaw.split(',').map((s) => s.trim()).filter(Boolean)
            : [];
          const bill: Bill = {
            id,
            title,
            category: String(rec.category ?? 'Groceries'),
            amount: Number(rec.amount ?? 0) || 0,
            billType: String(rec.bill_type ?? 'debit') === 'credit' ? 'credit' : 'debit',
            creditStatus: (['unpaid', 'partial', 'paid'].includes(String(rec.credit_status))
              ? String(rec.credit_status)
              : 'paid') as Bill['creditStatus'],
            creditPaidAmount: Number(rec.credit_paid_amount ?? 0) || 0,
            creditPaidDate: String(rec.credit_paid_date ?? ''),
            isLocked: Boolean(Number(rec.is_locked ?? 0)),
            billDate,
            cycleKey,
            paidBy: String(rec.paid_by ?? ''),
            notes: String(rec.notes ?? ''),
            targetScope: String(rec.target_scope ?? 'all') === 'specific' ? 'specific' : 'all',
            targetMembers,
            createdBy: actorUid,
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.bills.findIndex((b) => b.id === id);
          if (idx >= 0) db.bills[idx] = bill;
          else db.bills.push(bill);
          bump('bills');
        } else if (table === 'payments') {
          const memberId = String(rec.member_id ?? '');
          const cycleKey = String(rec.month_year ?? rec.cycle_key ?? now.slice(0, 7)).slice(0, 7);
          if (!memberId) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `${cycleKey}_${memberId}`);
          const member = db.members.find((m) => m.id === memberId);
          const payment: PaymentRecord = {
            id,
            memberId,
            linkedUid: member?.linkedUid ?? '',
            cycleKey,
            openingDue: Number(rec.opening_due ?? 0) || 0,
            mealShare: Number(rec.meal_share ?? 0) || 0,
            sharedExpenses: Number(rec.shared_expenses ?? 0) || 0,
            amountDue: Number(rec.amount_due ?? 0) || 0,
            amountPaid: Number(rec.amount_paid ?? 0) || 0,
            advanceApplied: Number(rec.advance_applied ?? 0) || 0,
            status: (['unpaid', 'partial', 'paid'].includes(String(rec.status))
              ? String(rec.status)
              : 'unpaid') as PaymentRecord['status'],
            paymentDate: String(rec.payment_date ?? ''),
            paymentMethod: String(rec.payment_method ?? ''),
            transactionRef: String(rec.transaction_ref ?? ''),
            notes: String(rec.notes ?? ''),
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.payments.findIndex((p) => p.id === id);
          if (idx >= 0) db.payments[idx] = payment;
          else db.payments.push(payment);
          bump('payments');
        } else if (table === 'advances') {
          const memberId = String(rec.member_id ?? '');
          if (!memberId) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const member = db.members.find((m) => m.id === memberId);
          const adv: AdvanceRecord = {
            id,
            memberId,
            linkedUid: member?.linkedUid ?? '',
            amount: Number(rec.amount ?? 0) || 0,
            advanceDate: String(rec.advance_date ?? now.slice(0, 10)).slice(0, 10),
            category: String(rec.category ?? 'Mess Advance'),
            notes: String(rec.notes ?? ''),
            createdBy: actorUid,
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.advances.findIndex((a) => a.id === id);
          if (idx >= 0) db.advances[idx] = adv;
          else db.advances.push(adv);
          bump('advances');
        } else if (table === 'attendance') {
          const memberId = String(rec.member_id ?? '');
          const attendDate = String(rec.attend_date ?? '').slice(0, 10);
          if (!memberId || !attendDate) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `${attendDate}_${memberId}`);
          const member = db.members.find((m) => m.id === memberId);
          const att: AttendanceRecord = {
            id,
            memberId,
            linkedUid: member?.linkedUid ?? '',
            attendDate,
            lunch: Boolean(Number(rec.lunch ?? 0)),
            dinner: Boolean(Number(rec.dinner ?? 0)),
            updatedBy: actorUid,
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.attendance.findIndex((a) => a.id === id);
          if (idx >= 0) db.attendance[idx] = att;
          else db.attendance.push(att);
          bump('attendance');
        } else if (table === 'inventory') {
          const name = String(rec.name ?? '').trim();
          if (!name) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const item: InventoryItem = {
            id,
            name,
            category: String(rec.category ?? 'General'),
            quantity: Number(rec.quantity ?? 0) || 0,
            unit: String(rec.unit ?? 'pcs'),
            minThreshold: Number(rec.min_threshold ?? 1) || 0,
            status: (['ok', 'low', 'out'].includes(String(rec.status)) ? String(rec.status) : 'ok') as InventoryItem['status'],
            notes: String(rec.notes ?? ''),
            visibility: 'room',
            updatedBy: actorUid,
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.inventory.findIndex((i) => i.id === id);
          if (idx >= 0) db.inventory[idx] = item;
          else db.inventory.push(item);
          bump('inventory');
        } else if (table === 'notices') {
          const title = String(rec.title ?? '').trim();
          if (!title) {
            skipped++;
            continue;
          }
          const id = String(rec.id ?? `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const notice: Notice = {
            id,
            title,
            body: String(rec.body ?? ''),
            priority: (['normal', 'important', 'urgent'].includes(String(rec.priority))
              ? String(rec.priority)
              : 'normal') as Notice['priority'],
            pinned: Boolean(Number(rec.pinned ?? 0)),
            visibility: 'room',
            svgGraphic: '',
            authorUid: actorUid,
            authorName: String(rec.author_name ?? 'SQL Import'),
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.notices.findIndex((n) => n.id === id);
          if (idx >= 0) db.notices[idx] = notice;
          else db.notices.push(notice);
          bump('notices');
        } else if (table === 'cycles') {
          const cycleKey = String(rec.cycle_key ?? '').trim().slice(0, 7);
          if (!cycleKey) {
            skipped++;
            continue;
          }
          const recCycle = {
            cycleKey,
            label: String(rec.label ?? cycleKey),
            startDate: String(rec.start_date ?? ''),
            endDate: String(rec.end_date ?? ''),
            status: (String(rec.status) === 'closed' ? 'closed' : 'open') as 'open' | 'closed',
            totalExpense: Number(rec.total_expense ?? 0) || 0,
            totalMeals: Math.floor(Number(rec.total_meals ?? 0) || 0),
            mealRate: Number(rec.meal_rate ?? 0) || 0,
            visibility: 'room' as const,
            closedBy: String(rec.closed_by ?? ''),
            createdAt: now,
            updatedAt: now,
          };
          const idx = db.cycles.findIndex((c) => c.cycleKey === cycleKey);
          if (idx >= 0) db.cycles[idx] = recCycle;
          else db.cycles.push(recCycle);
          bump('cycles');
        } else {
          skipped++;
        }
      } catch (err) {
        errors.push(`${table}: ${err instanceof Error ? err.message : 'Row import error'}`);
      }
    }
  }

  return { tables, totalInserted, skipped, errors };
}
