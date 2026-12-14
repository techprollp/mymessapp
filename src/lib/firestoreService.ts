import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_MESS_RULES, DEFAULT_SETTINGS, getMessCycle, resolveCycleFromKey, toDateStr } from './cycles';
import { clampNum, clampStr, FIELD_LIMITS, sanitizeId } from './validation';
import {
  ActivityLog,
  AdminUser,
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
  PaymentRecord,
  UserProfile,
} from '../types/mess';

export async function logActivity(actorUid: string, actorEmail: string, action: string, details: string) {
  const path = 'activity_logs';
  try {
    const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, path, id), {
      action: clampStr(action, 80) || 'Action',
      details: clampStr(details, FIELD_LIMITS.NOTES_MAX),
      actorUid: sanitizeId(actorUid),
      actorEmail: clampStr(actorEmail, FIELD_LIMITS.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function getGlobalSettings(): Promise<GlobalSettings> {
  const path = 'settings/global';
  try {
    const snap = await getDoc(doc(db, 'settings', 'global'));
    if (snap.exists()) {
      const d = snap.data();
      return {
        roomName: d.roomName ?? DEFAULT_SETTINGS.roomName,
        appName: d.appName ?? DEFAULT_SETTINGS.appName,
        currency: d.currency ?? DEFAULT_SETTINGS.currency,
        defaultMealCost: Number(d.defaultMealCost ?? DEFAULT_SETTINGS.defaultMealCost),
        cycleStartDay: Number(d.cycleStartDay ?? DEFAULT_SETTINGS.cycleStartDay),
        cycleMode: d.cycleMode === 'manual' ? 'manual' : 'auto',
        autoCloseCycle: Boolean(d.autoCloseCycle ?? DEFAULT_SETTINGS.autoCloseCycle),
        whatsappPrefix: d.whatsappPrefix ?? DEFAULT_SETTINGS.whatsappPrefix,
        messRules: [...DEFAULT_MESS_RULES],
      };
    }
    return DEFAULT_SETTINGS;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveGlobalSettings(uid: string, settings: GlobalSettings) {
  const path = 'settings/global';
  try {
    await setDoc(doc(db, 'settings', 'global'), {
      roomName: clampStr(settings.roomName, 60) || 'Room 308',
      appName: clampStr(settings.appName, 80) || 'Room 308 Mess Manager',
      currency: clampStr(settings.currency, 10) || 'AED',
      defaultMealCost: clampNum(settings.defaultMealCost, 0),
      cycleStartDay: Math.min(28, Math.max(1, Math.floor(settings.cycleStartDay || 10))),
      cycleMode: settings.cycleMode === 'manual' ? 'manual' : 'auto',
      autoCloseCycle: Boolean(settings.autoCloseCycle),
      whatsappPrefix: clampStr(settings.whatsappPrefix, 10),
      updatedBy: sanitizeId(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function ensureUserDocuments(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isBootstrapAdmin: boolean;
}): Promise<{ profile: UserProfile; adminRecord: AdminUser | null }> {
  const { uid, displayName, email, photoURL, isBootstrapAdmin } = params;
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    let adminRecord: AdminUser | null = null;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (adminSnap.exists()) {
        adminRecord = { id: adminSnap.id, ...(adminSnap.data() as Omit<AdminUser, 'id'>) };
      }
    } catch {
      adminRecord = null;
    }

    let profile: UserProfile;
    if (!snap.exists()) {
      const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
        uid,
        displayName: clampStr(displayName || email.split('@')[0] || 'Room Member', FIELD_LIMITS.NAME_MAX),
        photoURL: clampStr(photoURL || '', 500),
        role: isBootstrapAdmin ? 'admin' : adminRecord?.isActive ? adminRecord.role : 'member',
        linkedMemberId: '',
      };
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = newProfile;
    } else {
      profile = snap.data() as UserProfile;
    }

    // Store private PII securely in users/{uid}/private/info
    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: clampStr(email, FIELD_LIMITS.EMAIL_MAX),
      phone: '',
      updatedAt: serverTimestamp(),
    });

    if (isBootstrapAdmin && !adminRecord) {
      const bootstrapAdmin: Omit<AdminUser, 'id' | 'createdAt' | 'updatedAt'> = {
        uid,
        email: clampStr(email, FIELD_LIMITS.EMAIL_MAX),
        fullName: clampStr(displayName || 'Room 308 Admin', FIELD_LIMITS.NAME_MAX),
        role: 'admin',
        panels: [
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
        ],
        isActive: true,
      };
      await setDoc(doc(db, 'admins', uid), {
        ...bootstrapAdmin,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      adminRecord = { id: uid, ...bootstrapAdmin };
    }

    return { profile, adminRecord };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function listMembers(isAdminView: boolean, uid: string): Promise<Member[]> {
  const path = 'members';
  try {
    const q = isAdminView
      ? query(collection(db, path), orderBy('name'), limit(100))
      : query(collection(db, path), where('linkedUid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getMemberContact(memberId: string): Promise<MemberContact | null> {
  const path = `members/${memberId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'members', memberId, 'private', 'contact'));
    return snap.exists() ? (snap.data() as MemberContact) : null;
  } catch {
    return null;
  }
}

export async function saveMember(
  memberId: string | null,
  data: {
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
): Promise<string> {
  const id = memberId ? sanitizeId(memberId) : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `members/${id}`;
  try {
    const ref = doc(db, 'members', id);
    const payload = {
      name: clampStr(data.name, FIELD_LIMITS.NAME_MAX),
      roomBed: clampStr(data.roomBed, FIELD_LIMITS.ROOM_BED_MAX),
      joinDate: clampStr(data.joinDate, 10) || toDateStr(new Date()),
      isActive: Boolean(data.isActive),
      notes: clampStr(data.notes, FIELD_LIMITS.NOTES_MAX),
      linkedUid: clampStr(data.linkedUid, FIELD_LIMITS.ID_MAX),
      updatedAt: serverTimestamp(),
    };

    if (memberId) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'members', id, 'private', 'contact'), {
      phone: clampStr(data.phone, FIELD_LIMITS.PHONE_MAX),
      email: clampStr(data.email, FIELD_LIMITS.EMAIL_MAX),
      pinCode: clampStr(data.pinCode, FIELD_LIMITS.PIN_MAX),
      linkedUid: clampStr(data.linkedUid, FIELD_LIMITS.ID_MAX),
      updatedAt: serverTimestamp(),
    });

    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMember(memberId: string) {
  const path = `members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listAttendance(isAdminView: boolean, uid: string): Promise<AttendanceRecord[]> {
  const path = 'attendance';
  try {
    const q = isAdminView
      ? query(collection(db, path), orderBy('attendDate', 'desc'), limit(400))
      : query(collection(db, path), where('linkedUid', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAttendance(params: {
  memberId: string;
  linkedUid: string;
  attendDate: string;
  lunch: boolean;
  dinner: boolean;
  updatedBy: string;
}) {
  const id = sanitizeId(`${params.attendDate}_${params.memberId}`);
  const path = `attendance/${id}`;
  try {
    const ref = doc(db, 'attendance', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        lunch: Boolean(params.lunch),
        dinner: Boolean(params.dinner),
        updatedBy: sanitizeId(params.updatedBy),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        memberId: sanitizeId(params.memberId),
        linkedUid: clampStr(params.linkedUid, FIELD_LIMITS.ID_MAX),
        attendDate: clampStr(params.attendDate, 10),
        lunch: Boolean(params.lunch),
        dinner: Boolean(params.dinner),
        updatedBy: sanitizeId(params.updatedBy),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listMenuItems(): Promise<MenuItem[]> {
  const path = 'menu_items';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'room'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMenuItem(
  uid: string,
  item: {
    dayOfWeek: number;
    mealType: 'lunch' | 'dinner';
    menuName: string;
    description: string;
    estimatedCost: number;
  }
) {
  const id = sanitizeId(`${item.dayOfWeek}_${item.mealType}`);
  const path = `menu_items/${id}`;
  try {
    const ref = doc(db, 'menu_items', id);
    const snap = await getDoc(ref);
    const payload = {
      dayOfWeek: Math.min(6, Math.max(0, Math.floor(item.dayOfWeek))),
      mealType: item.mealType,
      menuName: clampStr(item.menuName, FIELD_LIMITS.MENU_NAME_MAX),
      description: clampStr(item.description, FIELD_LIMITS.MENU_DESC_MAX),
      estimatedCost: clampNum(item.estimatedCost, 0),
      visibility: 'room' as const,
      updatedBy: sanitizeId(uid),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listBills(): Promise<Bill[]> {
  const path = 'bills';
  try {
    const q = query(collection(db, path), orderBy('billDate', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveBill(
  uid: string,
  billId: string | null,
  bill: Omit<Bill, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = billId ? sanitizeId(billId) : `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `bills/${id}`;
  try {
    const ref = doc(db, 'bills', id);
    const payload = {
      title: clampStr(bill.title, FIELD_LIMITS.TITLE_MAX),
      category: clampStr(bill.category, FIELD_LIMITS.CATEGORY_MAX),
      amount: clampNum(bill.amount, 0),
      billType: bill.billType,
      creditStatus: bill.creditStatus,
      creditPaidAmount: clampNum(bill.creditPaidAmount, 0),
      creditPaidDate: clampStr(bill.creditPaidDate, 10),
      isLocked: Boolean(bill.isLocked),
      billDate: clampStr(bill.billDate, 10),
      cycleKey: clampStr(bill.cycleKey, 7),
      paidBy: clampStr(bill.paidBy, FIELD_LIMITS.NAME_MAX),
      notes: clampStr(bill.notes, FIELD_LIMITS.NOTES_MAX),
      targetScope: bill.targetScope,
      targetMembers: bill.targetMembers.slice(0, FIELD_LIMITS.TARGET_MEMBERS_MAX).map(sanitizeId),
      updatedAt: serverTimestamp(),
    };

    if (billId) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdBy: sanitizeId(uid),
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBill(billId: string) {
  const path = `bills/${billId}`;
  try {
    await deleteDoc(doc(db, 'bills', billId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listPayments(isAdminView: boolean, uid: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = isAdminView
      ? query(collection(db, path), orderBy('cycleKey', 'desc'), limit(300))
      : query(collection(db, path), where('linkedUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function savePayment(payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'updatedAt'>) {
  const id = sanitizeId(`${payment.cycleKey}_${payment.memberId}`);
  const path = `payments/${id}`;
  try {
    const ref = doc(db, 'payments', id);
    const snap = await getDoc(ref);
    const payload = {
      memberId: sanitizeId(payment.memberId),
      linkedUid: clampStr(payment.linkedUid, FIELD_LIMITS.ID_MAX),
      cycleKey: clampStr(payment.cycleKey, 7),
      openingDue: Number(payment.openingDue.toFixed(2)),
      mealShare: Number(payment.mealShare.toFixed(2)),
      sharedExpenses: Number(payment.sharedExpenses.toFixed(2)),
      amountDue: Number(payment.amountDue.toFixed(2)),
      amountPaid: clampNum(payment.amountPaid, 0),
      advanceApplied: clampNum(payment.advanceApplied, 0),
      status: payment.status,
      paymentDate: clampStr(payment.paymentDate, 10),
      paymentMethod: clampStr(payment.paymentMethod, 40),
      transactionRef: clampStr(payment.transactionRef, FIELD_LIMITS.TX_REF_MAX),
      notes: clampStr(payment.notes, 400),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        linkedUid: payload.linkedUid,
        openingDue: payload.openingDue,
        mealShare: payload.mealShare,
        sharedExpenses: payload.sharedExpenses,
        amountDue: payload.amountDue,
        amountPaid: payload.amountPaid,
        advanceApplied: payload.advanceApplied,
        status: payload.status,
        paymentDate: payload.paymentDate,
        paymentMethod: payload.paymentMethod,
        transactionRef: payload.transactionRef,
        notes: payload.notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAdvances(isAdminView: boolean, uid: string): Promise<AdvanceRecord[]> {
  const path = 'advances';
  try {
    const q = isAdminView
      ? query(collection(db, path), orderBy('advanceDate', 'desc'), limit(200))
      : query(collection(db, path), where('linkedUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdvanceRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAdvance(
  uid: string,
  advance: Omit<AdvanceRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
) {
  const id = `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `advances/${id}`;
  try {
    await setDoc(doc(db, 'advances', id), {
      memberId: sanitizeId(advance.memberId),
      linkedUid: clampStr(advance.linkedUid, FIELD_LIMITS.ID_MAX),
      amount: clampNum(advance.amount, 0),
      advanceDate: clampStr(advance.advanceDate, 10),
      category: clampStr(advance.category, FIELD_LIMITS.CATEGORY_MAX) || 'Mess Advance',
      notes: clampStr(advance.notes, 400),
      createdBy: sanitizeId(uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAdvance(advanceId: string) {
  const path = `advances/${advanceId}`;
  try {
    await deleteDoc(doc(db, 'advances', advanceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listInventory(): Promise<InventoryItem[]> {
  const path = 'inventory';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'room'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveInventoryItem(
  uid: string,
  itemId: string | null,
  item: Omit<InventoryItem, 'id' | 'visibility' | 'updatedBy' | 'createdAt' | 'updatedAt'>
) {
  const id = itemId ? sanitizeId(itemId) : `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `inventory/${id}`;
  try {
    const payload = {
      name: clampStr(item.name, FIELD_LIMITS.NAME_MAX),
      category: clampStr(item.category, FIELD_LIMITS.CATEGORY_MAX),
      quantity: clampNum(item.quantity, 0),
      unit: clampStr(item.unit, FIELD_LIMITS.UNIT_MAX),
      minThreshold: clampNum(item.minThreshold, 0),
      status: item.status,
      notes: clampStr(item.notes, 300),
      visibility: 'room' as const,
      updatedBy: sanitizeId(uid),
      updatedAt: serverTimestamp(),
    };
    if (itemId) {
      await updateDoc(doc(db, 'inventory', id), payload);
    } else {
      await setDoc(doc(db, 'inventory', id), { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteInventoryItem(itemId: string) {
  const path = `inventory/${itemId}`;
  try {
    await deleteDoc(doc(db, 'inventory', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listNotices(): Promise<Notice[]> {
  const path = 'notices';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'room'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Notice, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveNotice(
  uid: string,
  authorName: string,
  noticeId: string | null,
  notice: {
    title: string;
    body: string;
    priority: 'normal' | 'important' | 'urgent';
    pinned: boolean;
    svgGraphic: string;
  }
) {
  const id = noticeId ? sanitizeId(noticeId) : `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `notices/${id}`;
  try {
    const payload = {
      title: clampStr(notice.title, FIELD_LIMITS.TITLE_MAX),
      body: clampStr(notice.body, FIELD_LIMITS.NOTICE_BODY_MAX),
      priority: notice.priority,
      pinned: Boolean(notice.pinned),
      visibility: 'room' as const,
      svgGraphic: clampStr(notice.svgGraphic, FIELD_LIMITS.SVG_MAX),
      authorName: clampStr(authorName, FIELD_LIMITS.NAME_MAX) || 'Room 308 Admin',
      updatedAt: serverTimestamp(),
    };
    if (noticeId) {
      await updateDoc(doc(db, 'notices', id), payload);
    } else {
      await setDoc(doc(db, 'notices', id), {
        ...payload,
        authorUid: sanitizeId(uid),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteNotice(noticeId: string) {
  const path = `notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'notices', noticeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listCycles(): Promise<MessCycle[]> {
  const path = 'cycles';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'room'), limit(24));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MessCycle);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCycleStatus(
  uid: string,
  cycle: Omit<MessCycle, 'visibility' | 'createdAt' | 'updatedAt'>
) {
  const id = sanitizeId(cycle.cycleKey);
  const path = `cycles/${id}`;
  try {
    const ref = doc(db, 'cycles', id);
    const snap = await getDoc(ref);
    const payload = {
      label: clampStr(cycle.label, 60),
      startDate: clampStr(cycle.startDate, 10),
      endDate: clampStr(cycle.endDate, 10),
      status: cycle.status,
      totalExpense: clampNum(cycle.totalExpense, 0),
      totalMeals: Math.max(0, Math.floor(cycle.totalMeals)),
      mealRate: clampNum(cycle.mealRate, 0),
      visibility: 'room' as const,
      closedBy: cycle.status === 'closed' ? sanitizeId(uid) : '',
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        cycleKey: id,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAdmins(): Promise<AdminUser[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserRoleAndLink(
  uid: string,
  updates: {
    role: UserProfile['role'];
    linkedMemberId: string;
    displayName: string;
    email?: string;
    panels?: string[];
  }
) {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role: updates.role,
      linkedMemberId: clampStr(updates.linkedMemberId, FIELD_LIMITS.ID_MAX),
      updatedAt: serverTimestamp(),
    });

    if (updates.linkedMemberId) {
      const mRef = doc(db, 'members', updates.linkedMemberId);
      const mSnap = await getDoc(mRef);
      if (mSnap.exists()) {
        await updateDoc(mRef, { linkedUid: uid, updatedAt: serverTimestamp() });
      }
    }

    if (updates.role !== 'member') {
      const aRef = doc(db, 'admins', uid);
      const aSnap = await getDoc(aRef);
      const panels = updates.panels ?? ['dashboard', 'attendance', 'menu', 'notices'];
      if (aSnap.exists()) {
        await updateDoc(aRef, {
          role: updates.role,
          panels: panels.slice(0, FIELD_LIMITS.PANELS_MAX),
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(aRef, {
          uid,
          email: clampStr(updates.email || `${uid}@room308.local`, FIELD_LIMITS.EMAIL_MAX),
          fullName: clampStr(updates.displayName || 'Staff Member', FIELD_LIMITS.NAME_MAX),
          role: updates.role,
          panels: panels.slice(0, FIELD_LIMITS.PANELS_MAX),
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      const aRef = doc(db, 'admins', uid);
      const aSnap = await getDoc(aRef);
      if (aSnap.exists()) {
        await updateDoc(aRef, { isActive: false, updatedAt: serverTimestamp() });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function listActivityLogs(): Promise<ActivityLog[]> {
  const path = 'activity_logs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) }));
  } catch {
    return [];
  }
}

/**
 * Explicitly user-triggered sample data loader for Room 308 (quota-efficient single batch).
 */
export async function seedSampleRoom308Data(uid: string, authorName: string) {
  const cycle = getMessCycle(new Date(), DEFAULT_SETTINGS.cycleStartDay);
  const today = toDateStr(new Date());
  const batch = writeBatch(db);

  // Settings
  batch.set(doc(db, 'settings', 'global'), {
    roomName: DEFAULT_SETTINGS.roomName,
    appName: DEFAULT_SETTINGS.appName,
    currency: DEFAULT_SETTINGS.currency,
    defaultMealCost: DEFAULT_SETTINGS.defaultMealCost,
    cycleStartDay: DEFAULT_SETTINGS.cycleStartDay,
    cycleMode: DEFAULT_SETTINGS.cycleMode,
    autoCloseCycle: DEFAULT_SETTINGS.autoCloseCycle,
    whatsappPrefix: DEFAULT_SETTINGS.whatsappPrefix,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  // Sample Members (6 active roommates)
  const sampleMembers = [
    { id: 'mem_r308_01', name: 'Tariq Al Mansoori', roomBed: 'Bed A1', joinDate: '2026-01-10', isActive: true },
    { id: 'mem_r308_02', name: 'Faisal Khan', roomBed: 'Bed A2', joinDate: '2026-01-10', isActive: true },
    { id: 'mem_r308_03', name: 'Arjun Menon', roomBed: 'Bed B1', joinDate: '2026-02-01', isActive: true },
    { id: 'mem_r308_04', name: 'Bilal Ahmed', roomBed: 'Bed B2', joinDate: '2026-02-15', isActive: true },
    { id: 'mem_r308_05', name: 'Rohan Nair', roomBed: 'Bed C1', joinDate: '2026-03-01', isActive: true },
    { id: 'mem_r308_06', name: 'Zaid Siddiqui', roomBed: 'Bed C2', joinDate: '2026-03-10', isActive: true },
  ];

  for (const m of sampleMembers) {
    batch.set(doc(db, 'members', m.id), {
      name: m.name,
      roomBed: m.roomBed,
      joinDate: m.joinDate,
      isActive: m.isActive,
      notes: 'Room 308 resident',
      linkedUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'members', m.id, 'private', 'contact'), {
      phone: '+971 50 000 0000',
      email: '',
      pinCode: '3080',
      linkedUid: '',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'attendance', `${today}_${m.id}`), {
      memberId: m.id,
      linkedUid: '',
      attendDate: today,
      lunch: true,
      dinner: true,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample Weekly Menu (Sunday-Saturday lunch/dinner)
  const menuSeed: Array<{ day: number; meal: 'lunch' | 'dinner'; name: string; desc: string; cost: number }> = [
    { day: 0, meal: 'lunch', name: 'Chicken Biryani & Raita', desc: 'Basmati rice with spiced chicken & mint yogurt', cost: 16 },
    { day: 0, meal: 'dinner', name: 'Dal Tadka & Chapati', desc: 'Yellow lentils, ghee tempering & wheat rotis', cost: 11 },
    { day: 1, meal: 'lunch', name: 'Grilled Fish & Steamed Rice', desc: 'Lemon-herb hammour fillet with greens', cost: 17 },
    { day: 1, meal: 'dinner', name: 'Chicken Karahi & Naan', desc: 'Wok-tossed tomato ginger chicken', cost: 15 },
    { day: 2, meal: 'lunch', name: 'Chana Masala & Jeera Rice', desc: 'Chickpea curry with cumin rice', cost: 12 },
    { day: 2, meal: 'dinner', name: 'Mutton Korma & Roti', desc: 'Slow-cooked yogurt gravy', cost: 18 },
  ];
  for (const item of menuSeed) {
    batch.set(doc(db, 'menu_items', `${item.day}_${item.meal}`), {
      dayOfWeek: item.day,
      mealType: item.meal,
      menuName: item.name,
      description: item.desc,
      estimatedCost: item.cost,
      visibility: 'room',
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample Bills
  const sampleBills = [
    { id: 'bill_r308_01', title: 'Carrefour Weekly Groceries', category: 'Groceries', amount: 640, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 640, paidBy: 'Tariq', notes: 'Rice, flour, oil, spices' },
    { id: 'bill_r308_02', title: 'Al Aweer Fresh Meat & Fish', category: 'Meat & Fish', amount: 420, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 420, paidBy: 'Faisal', notes: 'Chicken & kingfish supply' },
    { id: 'bill_r308_03', title: 'Local Baqala Credit Tab', category: 'Vegetables & Fruits', amount: 285, billType: 'credit', creditStatus: 'partial', creditPaidAmount: 120, paidBy: 'Credit Account', notes: 'Daily tomatoes, onions, greens' },
    { id: 'bill_r308_04', title: 'DEWA & High-Speed Fiber', category: 'Utilities & Internet', amount: 360, billType: 'debit', creditStatus: 'paid', creditPaidAmount: 360, paidBy: 'Tariq', notes: 'Monthly shared utilities' },
  ];
  for (const b of sampleBills) {
    batch.set(doc(db, 'bills', b.id), {
      title: b.title,
      category: b.category,
      amount: b.amount,
      billType: b.billType,
      creditStatus: b.creditStatus,
      creditPaidAmount: b.creditPaidAmount,
      creditPaidDate: b.creditStatus === 'paid' ? today : '',
      isLocked: false,
      billDate: today,
      cycleKey: cycle.cycleKey,
      paidBy: b.paidBy,
      notes: b.notes,
      targetScope: 'all',
      targetMembers: [],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample Inventory
  const sampleInv = [
    { id: 'inv_r308_01', name: 'Basmati Rice (India Gate)', category: 'Grains', quantity: 18, unit: 'kg', minThreshold: 5, status: 'ok' },
    { id: 'inv_r308_02', name: 'Cooking Gas Cylinder', category: 'Fuel', quantity: 1, unit: 'cyl', minThreshold: 2, status: 'low' },
    { id: 'inv_r308_03', name: 'Sunflower Cooking Oil', category: 'Oils', quantity: 4, unit: 'L', minThreshold: 2, status: 'ok' },
  ];
  for (const inv of sampleInv) {
    batch.set(doc(db, 'inventory', inv.id), {
      ...inv,
      notes: 'Pantry stock',
      visibility: 'room',
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample Notice
  batch.set(doc(db, 'notices', 'not_r308_welcome'), {
    title: `Cycle ${cycle.shortLabel} Open — Daily Attendance Reminder`,
    body: 'Welcome to Room 308 Mess Manager. Please confirm your daily Lunch and Dinner attendance before 10:00 AM so kitchen quantities and cycle shares stay accurate.',
    priority: 'important',
    pinned: true,
    visibility: 'room',
    svgGraphic: '',
    authorUid: uid,
    authorName: clampStr(authorName, FIELD_LIMITS.NAME_MAX) || 'Room 308 Admin',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Cycle summary doc
  const cycleResolved = resolveCycleFromKey(cycle.cycleKey, DEFAULT_SETTINGS.cycleStartDay);
  batch.set(doc(db, 'cycles', cycle.cycleKey), {
    cycleKey: cycle.cycleKey,
    label: cycleResolved.label,
    startDate: cycleResolved.startDate,
    endDate: cycleResolved.endDate,
    status: 'open',
    totalExpense: 1705,
    totalMeals: 12,
    mealRate: 112.08,
    visibility: 'room',
    closedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}
