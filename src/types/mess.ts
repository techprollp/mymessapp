export type UserRole = 'admin' | 'manager' | 'staff' | 'viewer' | 'member';

export type PanelId =
  | 'dashboard'
  | 'members'
  | 'attendance'
  | 'menu'
  | 'bills'
  | 'payments'
  | 'advances'
  | 'inventory'
  | 'notices'
  | 'reports'
  | 'studio'
  | 'settings';

export interface AdminUser {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'manager' | 'staff' | 'viewer';
  panels: PanelId[];
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  linkedMemberId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  panels: PanelId[];
  linkedMemberId: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SqlImportResult {
  totalInserted: number;
  tables: Record<string, number>;
  skipped: number;
  errors: string[];
}

export interface Member {
  id: string;
  name: string;
  roomBed: string;
  joinDate: string;
  isActive: boolean;
  notes: string;
  linkedUid: string;
  contact?: MemberContact;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberContact {
  phone: string;
  email: string;
  pinCode: string;
  linkedUid: string;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  memberId: string;
  linkedUid: string;
  attendDate: string;
  lunch: boolean;
  dinner: boolean;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MenuItem {
  id: string;
  dayOfWeek: number; // 0 (Sunday) - 6 (Saturday)
  mealType: 'lunch' | 'dinner';
  menuName: string;
  description: string;
  estimatedCost: number;
  visibility: 'room';
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Bill {
  id: string;
  title: string;
  category: string;
  amount: number;
  billType: 'debit' | 'credit';
  creditStatus: 'unpaid' | 'partial' | 'paid';
  creditPaidAmount: number;
  creditPaidDate: string;
  isLocked: boolean;
  billDate: string;
  cycleKey: string;
  paidBy: string;
  notes: string;
  targetScope: 'all' | 'specific';
  targetMembers: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  memberId: string;
  linkedUid: string;
  cycleKey: string;
  openingDue: number;
  mealShare: number;
  sharedExpenses: number;
  amountDue: number;
  amountPaid: number;
  advanceApplied: number;
  status: 'unpaid' | 'partial' | 'paid';
  paymentDate: string;
  paymentMethod: string;
  transactionRef: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  cycleKey: string;
  memberId: string;
  amountAdded: number;
  appliedToDue: number;
  overpayAmount: number;
  overpayAdvanceId: string;
  prevPaid: number;
  prevStatus: 'unpaid' | 'partial' | 'paid';
  prevPaymentDate: string;
  prevPaymentMethod: string;
  prevTransactionRef: string;
  prevNotes: string;
  paymentDate: string;
  paymentMethod: string;
  transactionRef: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface AdvanceRecord {
  id: string;
  memberId: string;
  linkedUid: string;
  amount: number;
  advanceDate: string;
  category: string;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  status: 'ok' | 'low' | 'out';
  notes: string;
  visibility: 'room';
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent';
  pinned: boolean;
  visibility: 'room';
  svgGraphic: string;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MessCycle {
  cycleKey: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'open' | 'closed';
  totalExpense: number;
  totalMeals: number;
  mealRate: number;
  visibility: 'room';
  closedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GlobalSettings {
  roomName: string;
  appName: string;
  currency: string;
  defaultMealCost: number;
  cycleStartDay: number;
  cycleMode: 'auto' | 'manual';
  autoCloseCycle: boolean;
  whatsappPrefix: string;
  messRules?: string[];
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  action: string;
  details: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface StoredUser {
  id: string;
  username: string;
  passwordHash: string;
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
