# Security Specification & Payload TDD — Room 308 Mess Manager

## 1. Data Invariants

1. **Identity & Privilege Escalation Prevention**: Only a verified administrator (`craftsnap2026@gmail.com` or an active `admin` document in `/admins/{uid}`) may create, update, or delete `/admins/{uid}`, `/settings/{settingId}`, `/cycles/{cycleKey}`, or elevate any `/users/{uid}` role beyond `'member'`.
2. **PII Isolation**: User email/phone (`/users/{uid}/private/{docId}`) and member phone/email/PIN (`/members/{memberId}/private/{docId}`) are readable only by the owning/linked user or active admin/staff.
3. **Attendance Integrity**: Attendance documents require a valid existing member (`/members/{memberId}`) or admin creation, valid `YYYY-MM-DD` date, and strict boolean `lunch`/`dinner` fields.
4. **Bill Locking & Financial Integrity**: Once a bill has `isLocked == true`, non-super-admins cannot modify or delete it. Only `admin` / `manager` / `staff` roles can write bills, payments, advances, inventory, or notices.
5. **Temporal & Immutable Integrity**: All `createdAt` fields must equal `request.time` on creation and remain immutable on updates; all `updatedAt` fields must equal `request.time` on writes.
6. **Query Enforcement**: No blanket `allow list: if isSignedIn();`. List queries for members, attendance, payments, and advances enforce `isStaffAdmin() || resource.data.linkedUid == request.auth.uid`. Shared room boards (`menu_items`, `notices`, `cycles`, `inventory`) enforce `isStaffAdmin() || (isSignedIn() && resource.data.visibility == 'room')`.

## 2. Adversarial "Dirty Dozen" Payloads (Must All Return PERMISSION_DENIED)

1. **Self-Privilege Escalation**: Non-admin user writes `{ uid: auth.uid, role: "admin", ... }` to `/users/{auth.uid}`.
2. **Shadow Field Injection**: User creates `/users/{auth.uid}` with extra field `isSuperAdmin: true`.
3. **Admin Collection Tampering**: Non-admin creates `/admins/{auth.uid}` with `{ role: "admin", isActive: true }`.
4. **Unverified Email Spoof**: Caller with `email == "craftsnap2026@gmail.com"` and `email_verified == false` attempts admin write.
5. **ID Poisoning**: Caller attempts `create` at `/members/{1500-char-id}` or `/members/bad$id`.
6. **PII Cross-Read**: Member A attempts `get` on `/members/{memberB}/private/contact` or `/users/{memberB}/private/info`.
7. **Unbounded String / Denial of Wallet**: Caller writes a 10KB `name` string to `/members/{id}` or 100KB `body` to `/notices/{id}`.
8. **Unbounded Array**: Staff writes `targetMembers` with 60 entries or non-string first entry to `/bills/{billId}`.
9. **Immutable Timestamp Forgery**: Caller creates `/bills/{billId}` with `createdAt: "2020-01-01T00:00:00Z"` instead of server timestamp.
10. **Bill Lock Bypass**: Staff attempts to `update` or `delete` a `/bills/{billId}` document where `existing().isLocked == true`.
11. **Member Ledger Tampering**: Regular member attempts to `update` `/payments/{paymentId}` to set `amountPaid: 99999, status: "paid"`.
12. **Blanket Collection Scraping**: Regular member runs `list` on `/bills` or `/activity_logs` or `/admins`.
