import type {
  ActivityLog,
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
  SqlImportResult,
  UserRole,
} from '../types/mess';

import { standaloneRequest } from './standaloneFallback';

// Keep auth token strictly in JS memory (never localStorage/sessionStorage).
let memoryAuthToken: string | null = null;
let standaloneMode = false;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  if (!token) {
    standaloneMode = false;
  } else if (token.startsWith('standalone_')) {
    standaloneMode = true;
  }
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export interface MessStateResponse {
  user: AppUser;
  users: AppUser[];
  members: Member[];
  attendance: AttendanceRecord[];
  menuItems: MenuItem[];
  bills: Bill[];
  payments: PaymentRecord[];
  paymentTransactions: PaymentTransaction[];
  advances: AdvanceRecord[];
  inventory: InventoryItem[];
  notices: Notice[];
  cycles: MessCycle[];
  settings: GlobalSettings;
  activityLogs: ActivityLog[];
}

async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  if (standaloneMode || memoryAuthToken?.startsWith('standalone_')) {
    return standaloneRequest<T>(url, init, memoryAuthToken);
  }

  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const contentType = res.headers.get('content-type') || '';

  if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
    standaloneMode = true;
    return standaloneRequest<T>(url, init, memoryAuthToken);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData?.error) message = errData.error;
      } catch {
        // ignore parse failure
      }
    }
    throw new Error(message);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

// --- Auth ---
export async function loginWithPassword(
  username: string,
  password: string
): Promise<{ token: string; user: AppUser }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function loginWithGoogleToken(
  idToken: string
): Promise<{ token: string; user: AppUser }> {
  return apiRequest('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export async function loginWithMemberPin(
  identifier: string,
  pinCode: string
): Promise<{ token: string; user: AppUser }> {
  return apiRequest('/api/auth/member-pin', {
    method: 'POST',
    body: JSON.stringify({ identifier, pinCode }),
  });
}

export async function fetchMessState(): Promise<MessStateResponse> {
  return apiRequest('/api/mess/state');
}

// --- Admin Users ---
export async function createUserAccount(payload: {
  username: string;
  password: string;
  fullName: string;
  email: string;
  role: UserRole;
  linkedMemberId: string;
  panels?: PanelId[];
}): Promise<{ user: AppUser }> {
  return apiRequest('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateUserAccount(
  id: string,
  payload: {
    fullName?: string;
    email?: string;
    role?: UserRole;
    isActive?: boolean;
    linkedMemberId?: string;
    password?: string;
  }
): Promise<{ user: AppUser }> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteUserAccount(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Members ---
export async function saveMemberApi(
  id: string | null,
  payload: {
    name: string;
    roomBed: string;
    joinDate: string;
    isActive: boolean;
    notes: string;
    linkedUid: string;
    phone: string;
    email: string;
    pinCode: string;
  }
): Promise<{ member: Member }> {
  return apiRequest('/api/members', {
    method: 'POST',
    body: JSON.stringify({ ...(id ? { id } : {}), ...payload }),
  });
}

export async function deleteMemberApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/members/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Attendance ---
export async function saveAttendanceApi(payload: {
  memberId: string;
  attendDate: string;
  lunch: boolean;
  dinner: boolean;
}): Promise<{ record: AttendanceRecord }> {
  return apiRequest('/api/attendance', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function bulkAttendanceApi(
  attendDate: string,
  meal: 'lunch' | 'dinner',
  value: boolean
): Promise<{ ok: boolean }> {
  return apiRequest('/api/attendance/bulk', {
    method: 'POST',
    body: JSON.stringify({ attendDate, meal, value }),
  });
}

// --- Menu ---
export async function saveMenuItemApi(payload: {
  dayOfWeek: number;
  mealType: 'lunch' | 'dinner';
  menuName: string;
  description: string;
  estimatedCost: number;
}): Promise<{ item: MenuItem }> {
  return apiRequest('/api/menu', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Bills ---
export async function saveBillApi(
  id: string | null,
  payload: Partial<Bill>
): Promise<{ bill: Bill }> {
  return apiRequest('/api/bills', {
    method: 'POST',
    body: JSON.stringify({ ...(id ? { id } : {}), ...payload }),
  });
}

export async function deleteBillApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/bills/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Payments & Advances ---
export async function savePaymentsApi(
  items: Array<Omit<PaymentRecord, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<{ ok: boolean }> {
  return apiRequest('/api/payments', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export async function recordPaymentApi(payload: {
  cycleKey: string;
  memberId: string;
  amountReceived: number;
  paymentDate: string;
  paymentMethod: string;
  transactionRef: string;
  notes: string;
}): Promise<{
  payment: PaymentRecord;
  transaction: PaymentTransaction;
  overpayAdvance: AdvanceRecord | null;
  nextCycleKey: string;
}> {
  return apiRequest('/api/payments/record', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function undoPaymentApi(payload: {
  cycleKey: string;
  memberId: string;
}): Promise<{ ok: boolean; payment: PaymentRecord | null }> {
  return apiRequest('/api/payments/undo', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveAdvanceApi(payload: {
  memberId: string;
  linkedUid: string;
  amount: number;
  advanceDate: string;
  category: string;
  notes: string;
}): Promise<{ advance: AdvanceRecord }> {
  return apiRequest('/api/advances', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdvanceApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/advances/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Inventory ---
export async function saveInventoryApi(
  id: string | null,
  payload: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    minThreshold: number;
    notes: string;
  }
): Promise<{ item: InventoryItem }> {
  return apiRequest('/api/inventory', {
    method: 'POST',
    body: JSON.stringify({ ...(id ? { id } : {}), ...payload }),
  });
}

export async function deleteInventoryApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/inventory/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Notices ---
export async function saveNoticeApi(
  id: string | null,
  payload: {
    title: string;
    body: string;
    priority: Notice['priority'];
    pinned: boolean;
    svgGraphic: string;
  }
): Promise<{ notice: Notice }> {
  return apiRequest('/api/notices', {
    method: 'POST',
    body: JSON.stringify({ ...(id ? { id } : {}), ...payload }),
  });
}

export async function deleteNoticeApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/notices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Cycles & Settings & Seed ---
export async function saveCycleApi(
  payload: Omit<MessCycle, 'visibility' | 'createdAt' | 'updatedAt'>
): Promise<{ cycle: MessCycle }> {
  return apiRequest('/api/cycles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveSettingsApi(
  payload: Partial<GlobalSettings>
): Promise<{ settings: GlobalSettings }> {
  return apiRequest('/api/settings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function seedSampleApi(): Promise<{ ok: boolean }> {
  return apiRequest('/api/seed', { method: 'POST' });
}

// --- Backups (.sql & .json) ---
export async function downloadSqlBackup(): Promise<void> {
  const sqlText = await apiRequest<string>('/api/backup/sql');
  const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `room308-backup-${new Date().toISOString().slice(0, 10)}.sql`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function importSqlBackup(sql: string): Promise<SqlImportResult> {
  return apiRequest('/api/backup/import-sql', {
    method: 'POST',
    body: JSON.stringify({ sql }),
  });
}

export async function downloadJsonBackup(): Promise<void> {
  const data = await apiRequest<Record<string, unknown>>('/api/backup/json');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `room308-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// --- SVG Layers ---
export async function generateSvgLayers(prompt: string): Promise<{ svg: string }> {
  return apiRequest('/api/layers/generate', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  });
}
