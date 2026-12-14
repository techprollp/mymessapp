# Room 308 Mess Management System — Complete Project Documentation

> **Documentation generated from the supplied `download(4).zip` source archive.**  
> Project type: PHP + MySQL web application with PWA support, member self-service portal, and optional Android APK download endpoint.  
> Application branding found in source: **Room 308 Mess Manager** / **Room 308**.  
> Currency default in the SQL schema: **AED**.

---

## 1. Project overview

Room 308 Mess Management System is a browser-based mess administration application for managing members, meal attendance, weekly menus, bills and expenses, monthly/cycle shares, payments, advances, credit-bill settlements, inventory, notices, reports, user accounts, and application settings.

The application is implemented primarily in PHP and uses MySQL/MariaDB through PDO. The interface is styled with local CSS and JavaScript assets. It also includes a Progressive Web App (PWA) manifest, service worker, offline fallback page, and install prompt logic.

### Main capabilities present in the source

- Administrator login, session validation, password changes, and login-attempt tracking.
- Role-based and panel-based permissions for administrator accounts.
- Member records with active/inactive status and contact details.
- Daily lunch and dinner attendance.
- Weekly lunch/dinner menu planner.
- Debit and credit bills, receipt uploads, bill targeting, and bill locking.
- Cycle-based member shares and payment status.
- Member payment recording, payment ledger, and due list.
- Advance balances and advance transactions.
- Credit-bill payment/settlement workflow.
- Cycle close/reopen and carried-forward unpaid balances.
- Inventory and notices.
- Dashboard, alerts, reports, CSV/PDF/Excel-compatible exports.
- Member portal for a member's own mess status, using the configured PIN flow.
- JSON backup import and database export/import utilities.
- WebAuthn/passkey-related API and helper code.
- PWA installation and basic offline fallback.
- APK download endpoint (the archive documentation refers to `downloads/MyMess.apk`; confirm that the APK file is actually present on the deployed server).

---

## 2. Technology stack

| Layer | Technology / implementation |
|---|---|
| Server-side | PHP |
| Database | MySQL 5.7+ / MariaDB-compatible SQL |
| Database access | PDO |
| Front end | HTML, CSS, JavaScript |
| Styling | `css/style.css`, `css/login.css` |
| Client scripts | `js/app.js`, `js/dashboard.js`, `js/login.js`, `js/pwa-install.js` |
| Authentication | PHP sessions, password hashes, login throttling |
| Authorization | Roles and panel permissions |
| API | PHP endpoints under `api/` |
| PWA | `manifest.json`, `sw.js`, `offline.html` |
| Web server rules | Apache `.htaccess` |
| Data migration | JSON backup importer |
| Reports | CSV, PDF, and Excel-compatible export helpers |

### Runtime requirements

- PHP hosting with PDO and the PDO MySQL driver enabled.
- MySQL 5.7+ or compatible MariaDB.
- Apache with `.htaccess` / `mod_rewrite` support for clean URLs (or equivalent server routing).
- HTTPS is strongly recommended and required for normal PWA installation and browser WebAuthn use.
- Writable upload directories for receipts and any other user-uploaded files.
- PHP extensions required by any enabled PDF/report implementation should be checked on the target host.

The source archive does not provide a definitive hosting-provider configuration or a tested PHP-version matrix. Verify the actual PHP version and extensions in the target hosting control panel.

---

## 3. Project file and folder structure

```text
project-root/
├── api/
│   ├── search.php
│   └── webauthn.php
├── assets/
│   ├── apple-touch-icon.png
│   ├── favicon-16.png
│   ├── favicon-32.png
│   ├── icon-180.png
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon.svg
│   └── icons/
│       ├── app-icon.png
│       └── app-icon.svg
├── css/
│   ├── login.css
│   └── style.css
├── database/
│   ├── backup.json
│   └── schema.sql
├── downloads/
│   └── .htaccess
├── includes/
│   ├── auth.php
│   ├── config.php
│   ├── features.php
│   ├── footer.php
│   ├── header.php
│   ├── helpers.php
│   ├── import.php
│   └── webauthn.php
├── js/
│   ├── app.js
│   ├── dashboard.js
│   ├── login.js
│   └── pwa-install.js
├── uploads/
│   └── receipts/
├── admin.php
├── advances.php
├── attendance.php
├── bills.php
├── change-password.php
├── credit-payments.php
├── download-apk.php
├── index.php
├── install-import.php
├── inventory.php
├── login.php
├── logout.php
├── manifest.json
├── member-portal.php
├── members.php
├── menu.php
├── notices.php
├── offline.html
├── payment-due.php
├── payments.php
├── reports.php
├── settings.php
├── sw.js
├── .htaccess
├── README.md
├── INSTALL-APP.md
└── APK-UPLOAD.md
```

### Directory responsibilities

- `api/` — asynchronous search and WebAuthn API endpoints.
- `assets/` — icons, favicons, and app artwork.
- `css/` — shared application and login-page styling.
- `database/` — SQL schema and supplied JSON data backup.
- `downloads/` — downloadable app artifacts; protected with its own `.htaccess`.
- `includes/` — shared configuration, authentication, helpers, feature logic, import routines, header/footer.
- `js/` — shared UI behavior, dashboard behavior, login behavior, PWA install handling.
- `uploads/receipts/` — uploaded bill receipt files.
- Root PHP files — individual application pages and endpoints.

---

## 4. Application pages and modules

| File / route | Purpose |
|---|---|
| `login.php` (`/login`) | Administrator sign-in page. |
| `logout.php` (`/logout`) | Ends the authenticated session. |
| `index.php` (`/`) | Public/member-facing landing portal. |
| `admin.php` (`/admin`) | Administration dashboard with quick actions, expense category summary, payment status, and recent bills. |
| `members.php` (`/members`) | Add and manage mess members. |
| `attendance.php` (`/attendance`) | Daily lunch and dinner attendance tracker and attendance log. |
| `menu.php` (`/menu`) | Weekly meal planner for lunch and dinner. |
| `bills.php` (`/bills`) | Record and manage debit/credit bills, receipts, bill scope, and bill locks. |
| `payments.php` (`/payments`) | Cycle payment ledger, member bill view, payment entry, cycle settlement and reopening controls. |
| `payment-due.php` (`/payment-due`) | Current-cycle due list, carried due tools, and cash-payment preview. |
| `advances.php` (`/advances`) | Record and manage member advance payments. |
| `credit-payments.php` (`/credit-payments`) | Track and record settlement of credit bills. |
| `reports.php` (`/reports`) | Cycle reports, category breakdowns, member ledger, inactive-member pending dues, and credit payment information. |
| `inventory.php` (`/inventory`) | Inventory item management. |
| `notices.php` (`/notices`) | Create and manage notices. |
| `member-portal.php` (`/member-portal`) | Member self-service view for personal mess/payment status. |
| `settings.php` (`/settings`) | Room/branding settings, password, database backup/import, user accounts, roles, and permissions. |
| `change-password.php` (`/change-password`) | Authenticated password change. |
| `install-import.php` | Installation and JSON backup import workflow. |
| `download-apk.php` | Serves the Android APK if the expected APK file exists. |
| `api/search.php` | Search endpoint used by the application. |
| `api/webauthn.php` | WebAuthn/passkey API endpoint. |

> Clean route names depend on Apache rewrite support and the supplied `.htaccess`. If rewriting is unavailable, test direct `.php` URLs or configure equivalent routing.

---

## 5. Authentication, roles, and permissions

Authentication and authorization logic is centralized in `includes/auth.php`.

### Authentication functions identified

- `isLoggedIn()`
- `validateAdminSession()`
- `clearLoginSession()`
- `requireLogin()`
- `currentAdmin()`
- `attemptLogin()`
- `recordFailedLogin()`
- `logout()`
- `changePassword()`

### Authorization functions identified

- `getAvailablePanels()`
- `getRoleDefaults()`
- `ensureRoleColumns()`
- `getUserPanels()`
- `hasPermission()`
- `canWrite()`
- `requirePermission()`
- `pageToPanel()`

The database supports these account roles:

- `admin`
- `manager`
- `staff`
- `viewer`
- `custom`

The `admins.permissions` field stores custom permission data. The settings page includes user creation/editing and role/permission controls.

### Security mechanisms visible in the project

- Password hashes are stored in `admins.password_hash`.
- PHP session-based authentication.
- Login-attempt records in `login_attempts`.
- Session validation and login throttling logic.
- Permission checks for protected pages/actions.
- Activity logging through `activity_logs`.
- WebAuthn-related support code.
- PDO prepared statements are used in the database/import code.

**Important first-login action:** the SQL schema seeds an `Admin` account and explicitly warns that its default password must be changed immediately. Change it as soon as installation is complete. Do not leave the seeded credentials active on a public server.

---

## 6. Database design

The supplied `database/schema.sql` defines the initial core tables below. Feature/import code may create additional tables or columns at runtime, so the SQL file should not be treated as the only possible representation of the final live schema.

### 6.1 `admins`

Stores administrator accounts.

| Column | Purpose |
|---|---|
| `id` | Primary key |
| `username` | Unique login name |
| `password_hash` | Password hash |
| `full_name`, `email` | Account profile |
| `role` | Admin/manager/staff/viewer/custom |
| `permissions` | Custom permission data |
| `is_active` | Account enabled flag |
| `created_at`, `updated_at` | Audit timestamps |

### 6.2 `members`

Stores mess members / roommates.

Key fields: `name`, `phone`, `email`, `room_bed`, `join_date`, `is_active`, `notes`, timestamps.

### 6.3 `menu_items`

Stores the weekly menu.

Key fields: `day_of_week` (0 Sunday through 6 Saturday), `meal_type` (`lunch` or `dinner`), `menu_name`, `description`, `estimated_cost`, optional `week_start`.

### 6.4 `bills`

Stores expense and invoice records.

Key fields include:
- `title`, `category`, `amount`
- `bill_type` (`debit` or `credit`)
- `credit_status` (`unpaid`, `partial`, `paid`)
- `credit_paid_date`, `credit_paid_amount`
- `is_locked`, `locked_at`, `locked_by`
- `bill_date`, `month_year`
- `paid_by`, `receipt_path`, `notes`
- `target_scope` (`all` or `specific`) and `target_members`
- `created_by` and timestamps

### 6.5 `payments`

Stores each member's payment position for a cycle/month.

Key fields: `member_id`, `month_year`, `amount_due`, `amount_paid`, `status`, `payment_date`, `payment_method`, `transaction_ref`, `notes`.

The schema enforces one payment row per member and month using a unique key on (`member_id`, `month_year`).

### 6.6 `settings`

Stores application configuration as key/value records:
- `setting_key`
- `setting_value`
- `updated_at`

The SQL seed includes room name, currency, default meal cost, WhatsApp prefix, theme, app name, cycle start day/mode, color/theme settings, font, card radius, fingerprint-login setting, auto-close-cycle setting, logo path, and room number.

### 6.7 `login_attempts`

Stores login throttling information by IP address and username.

### 6.8 `activity_logs`

Stores administrator actions, optional admin ID, IP address, details, and timestamp.

### 6.9 Feature-managed tables and columns

The import/feature code explicitly creates or adds some structures when required:

- `advances` — member advance transactions (`member_id`, `amount`, `advance_date`, `category`, `notes`).
- `attendance` — one record per member/date, with `lunch` and `dinner` flags and a unique (`member_id`, `attend_date`) key.
- Additional bill fields such as target scope, target members, and receipt path are added defensively by the import routine if missing.
- Payment feature code ensures additional cycle-related columns such as `opening_due` where required.

Always take a database backup before running installation/import routines or applying schema changes to an existing database.

---

## 7. Mess cycles and share calculation

The project includes cycle-aware calculation helpers in `includes/helpers.php`.

Functions identified include:

- `getCycleStartDay()`
- `getSettingValue()`
- `clearSettingsCache()`
- `maybeAutoCloseCycle()`
- `getMessCycle()`
- `listRecentCycles()`
- `resolveCycleFromKey()`
- `isFoodCategory()`
- `getMealWeights()`
- `calculateCycleShares()`
- `syncPaymentsFromShares()`

### Cycle model

The settings schema seeds:
- `cycle_start_day = 10`
- `cycle_mode = auto`
- `auto_close_cycle = 1`

The application resolves a cycle from a date and uses a cycle key in `YYYY-MM` format in payment records. The cycle label and actual start/end dates are resolved by application helpers. The cycle start day is configurable; therefore a cycle may not align with a calendar month.

### Share calculation

The helper layer contains meal/category classification and meal-weight calculation, then calculates member cycle shares and synchronizes payment rows from those shares.

The exact formula and every category's treatment should be confirmed against the current live settings and the full implementation of `calculateCycleShares()` before using the project for financial reconciliation. Do not assume a simple equal split unless that is the selected configuration and matches the code path.

### Payment row synchronization

`syncPaymentsFromShares()` synchronizes calculated member shares into `payments`. The feature code also contains logic for carried dues and inactive members with unpaid balances.

---

## 8. Payments, advances, and carried dues

### Payments ledger

`payments.php` provides:
- Cycle/member bill information.
- Payment recording.
- Payment ledger.
- Cycle close/settlement controls.
- Admin undo/reopen cycle controls.
- Carried-due tools.

### Due list

`payment-due.php` provides:
- Current cycle due list.
- Carried due functionality.
- Cash payment preview.

### Advances

`advances.php` manages advance transactions. The feature code and import code reference advance records separately from the monthly payment row.

### Carried-forward balances

`includes/features.php` contains:
- `settleCycle()`
- `reopenCycle()`
- `repairInactiveDoubledCarried()`
- `fixCarriedDuesFromPrevious()`

The carried-due repair routine reads the previous cycle's unpaid amount (`amount_due - amount_paid`), rebuilds `opening_due`, and includes inactive members with unpaid balances. The code comments state that it replaces rather than adds to existing opening due to avoid double counting.

**Financial safety checklist**
1. Back up the database before a cycle close, reopen, or carried-due repair.
2. Confirm the active cycle and previous cycle dates.
3. Compare member-level unpaid balances with the prior cycle ledger.
4. Verify inactive members who still have unpaid balances.
5. Review advance balances and payments before confirming totals.
6. Reconcile the final cycle report against cash/bank records.

---

## 9. Bills and credit settlement

`bills.php` handles bill records and includes helpers for:
- Bill modal open/close and editing.
- Bill detail viewing.
- Bill lock/unlock flow.
- Receipt uploads.
- Bill target scope (all members or selected members).
- Member target selection.
- Credit/advance synchronization helpers.

Bill types in the schema:
- **Debit** — an expense/bill.
- **Credit** — a bill/credit balance whose settlement is tracked separately.

`credit-payments.php` provides the credit-bill settlement page. The schema tracks the cumulative amount paid against a credit bill and its settlement state (`unpaid`, `partial`, `paid`).

Bill locking fields support read-only protection until an administrator unlocks a bill. The application includes an admin-password verification helper for unlocking.

---

## 10. Attendance and weekly menu

### Attendance

`attendance.php` is the daily attendance tracker. The `attendance` table stores:
- Member
- Attendance date
- Lunch flag
- Dinner flag
- Created/updated timestamps

A unique member/date constraint prevents multiple attendance rows for the same member on a given date.

### Weekly menu

`menu.php` manages the weekly meal plan. The SQL schema supports:
- Sunday–Saturday
- Lunch and dinner
- Menu name and description
- Estimated cost
- Optional week-specific start date

The supplied SQL schema defines lunch and dinner; it does not define breakfast.

---

## 11. Member portal

`index.php` is the public landing page and `member-portal.php` is the member self-service status page.

The PWA manifest includes a shortcut named **My Status (PIN)** that opens `./member-portal`. The member portal source should be reviewed during deployment to confirm the configured PIN rules and which personal financial fields are exposed.

Keep member portal access protected. Avoid publishing member details or payment information through a public page without a suitable identity/PIN check.

---

## 12. Dashboard, reports, and exports

### Dashboard

`admin.php` includes dashboard content such as:
- Quick actions
- Expense by category
- Payment status
- Recent bills

The shared feature helper also includes `getDashboardAlerts()`.

### Reports

`reports.php` includes report areas for:
- Category breakdown
- Cycle information
- Member ledger
- Inactive members with pending dues
- Credit payments

### Export helpers

`includes/helpers.php` contains:
- `downloadCsv()`
- `downloadPdfReport()`
- `downloadExcelXml()`
- `downloadFullCyclePackPdf()`

The exact report fields and output formatting are defined in the corresponding PHP pages and helper implementations.

---

## 13. Inventory and notices

- `inventory.php` provides inventory item entry/management.
- `notices.php` provides notice creation/management.

The supplied core SQL excerpt does not define inventory or notice tables. Their required table definitions should be confirmed from the complete installation/runtime schema on the target system. Do not create guessed tables on a live database.

---

## 14. Settings and administration

`settings.php` contains multiple administrative areas:
- Room and branding settings.
- Password change.
- Database backup/export and JSON import.
- User and role management.
- Create/edit existing users.
- Custom permission panel selection.
- WebAuthn device-related UI logic.

The settings table is key/value based. Some seeded settings include:

| Setting | Seed value |
|---|---|
| `room_name` | `Room 308` |
| `roomNo` | `Room 308` |
| `app_name` | `Room 308 Mess Manager` |
| `currency` | `AED` |
| `default_meal_cost` | `15.00` |
| `whatsapp_prefix` | `971` |
| `theme` | `dark` |
| `cycle_start_day` | `10` |
| `cycle_mode` | `auto` |
| `auto_close_cycle` | `1` |
| `primary_color` | `#059669` |
| `theme_preset` | `emerald` |
| `font_family` | `inter` |
| `card_radius` | `16` |

These are SQL defaults, not a guarantee that every installation still uses them. The current database values take precedence.

---

## 15. JSON backup and migration

The archive contains `database/backup.json`. Its top-level keys are:

- `settings`
- `members`
- `bills`
- `menu`
- `payments`
- `advances`
- `attendance`
- `exported_at`
- `source`

The supplied backup contains:
- 26 settings entries
- 23 member records
- 34 bill records
- 0 menu records
- 0 payment records
- 11 advance records
- 31 attendance records

The import implementation is in `includes/import.php`.

### Import behavior visible in source

- Creates/ensures extra attendance and advances tables.
- Attempts required bill-column migrations before inserting data.
- Imports settings and normalizes `roomNo` / `room_name`.
- Imports members and maps legacy IDs to new member IDs.
- Attempts to avoid duplicate members by matching names.
- Imports bills and maps targeted-member references.
- Imports lunch/dinner menu items.
- Imports payment rows and maps members by ID/name.
- Tracks counts for inserted, skipped, and failed records.

### Recommended migration procedure

1. Create a new MySQL database and database user in the hosting control panel.
2. Import `database/schema.sql` using phpMyAdmin or the hosting database tool.
3. Configure the database connection in `includes/config.php`.
4. Open the install/import page only when the site is ready for installation.
5. Select the supplied JSON backup and run the import flow.
6. Review import statistics and errors.
7. Verify member counts, bills, advances, attendance, settings, and payment rows.
8. Change the default administrator password.
9. Remove or restrict installation/import access after successful installation.
10. Take a fresh backup of the resulting live database.

The backup has no menu or payment records, so those sections may initially be empty after importing this particular JSON file. Do not interpret empty backup arrays as proof that the application does not support those modules.

---

## 16. Configuration

Database connection configuration is centralized in `includes/config.php`.

The configuration file should be set to the credentials supplied by the hosting provider:
- Database host
- Database name
- Database username
- Database password
- Character set / PDO options as required by the existing implementation

**Do not publish database credentials.** Keep the configuration file private, use a strong database password, and do not paste live credentials into public repositories, screenshots, or support messages.

If the project is stored in Git, exclude environment-specific secrets and production database dumps unless there is a deliberate, secure reason to version them. The supplied archive currently includes a data backup, so review it for personal data before sharing or committing the project.

---

## 17. Apache routing and `.htaccess`

The root `.htaccess`:
- Disables directory listing.
- Sets `index.php` as the directory index.
- Allows real files/directories to pass through unchanged.
- Redirects direct `.php` requests to clean URLs (except the APK endpoint).
- Rewrites clean page paths to matching `.php` files.
- Adds the Android APK MIME type.

The `downloads/.htaccess` is present and should be retained. Confirm its actual contents and the host's Apache behavior before relying on it as a security boundary.

If clean URLs return 404:
1. Confirm Apache `mod_rewrite` is enabled.
2. Confirm `.htaccess` overrides are permitted.
3. Confirm the application is installed at the expected document-root path.
4. Test the corresponding `.php` route directly.
5. Check for conflicting hosting-level rewrite rules.

---

## 18. PWA installation and offline support

PWA-related files:
- `manifest.json`
- `sw.js`
- `offline.html`
- `js/pwa-install.js`
- App icons under `assets/`

The manifest declares:
- App name: Room 308 Mess Manager
- Short name: Room 308
- Display mode: standalone
- Portrait orientation
- Home-screen icons
- Admin Login shortcut
- My Status (PIN) shortcut

The service worker provides the project's offline behavior and cached/offline fallback. Offline mode should not be assumed to support database writes or full application functionality. The PHP application still requires a network connection to communicate with the server and MySQL.

### Android PWA installation

1. Deploy the website over HTTPS.
2. Open the website in Chrome on Android.
3. Wait for the install prompt, or open Chrome's menu.
4. Choose **Install app** / **Add to Home screen**.
5. Confirm the installation.

### iPhone PWA installation

1. Open the website in Safari.
2. Tap Share.
3. Select **Add to Home Screen**.
4. Confirm the app name and add it.

The source `INSTALL-APP.md` describes this as a PWA installation; it is not the same as a Play Store application.

---

## 19. Android APK download

`download-apk.php` is an endpoint for downloading an APK. The included `APK-UPLOAD.md` states that the expected file path is:

```text
downloads/MyMess.apk
```

Deployment checklist:
1. Upload the APK into the `downloads/` directory.
2. Confirm the exact filename and case: `MyMess.apk`.
3. Confirm the host permits APK storage and downloads.
4. Open `https://YOUR-DOMAIN/download-apk.php`.
5. Test the download on an Android device.

The ZIP listing contains the `downloads/` directory and its `.htaccess`, but does not list `downloads/MyMess.apk`. Therefore, do not assume the APK binary is included in this archive; upload the actual APK separately if required.

---

## 20. WebAuthn / passkey support

WebAuthn-related files:
- `api/webauthn.php`
- `includes/webauthn.php`
- WebAuthn-related device and settings logic in `settings.php`

WebAuthn generally requires a secure origin (HTTPS, except browser-localhost development cases) and a compatible browser/device. Configure and test the relying-party host/origin values against the final production domain. Do not assume passkey enrollment works merely because the endpoint files are present.

---

## 21. Deployment guide (shared PHP hosting / cPanel)

### Step 1 — Prepare hosting

- Create a MySQL database.
- Create a database user.
- Grant the user permissions to the project database.
- Confirm PHP and PDO MySQL support.
- Enable HTTPS/SSL.
- Confirm Apache rewrite support if clean URLs are required.

### Step 2 — Upload application

1. Open cPanel File Manager.
2. Open `public_html` or the hosting document root (often `htdocs`).
3. Upload the project ZIP.
4. Extract it into the document root.
5. Confirm that `index.php`, `includes/`, `database/`, `assets/`, and `css/` are in the correct location.
6. Confirm `uploads/receipts/` exists and is writable by PHP where receipt uploads are used.

### Step 3 — Create database

1. Open phpMyAdmin.
2. Select the database created for this application.
3. Import `database/schema.sql`.
4. Confirm the core tables are present.

### Step 4 — Configure connection

Edit `includes/config.php` using the host-provided database host, database name, username, and password. Preserve the existing PDO connection logic and do not replace the file with an unrelated configuration template.

### Step 5 — Import project data

Use the application's installation/import flow for `database/backup.json` if this is a new installation and the data is intended for that database. Back up first if importing into an existing database.

### Step 6 — Secure first login

1. Open the login page.
2. Sign in with the seeded account only if the schema import created it and the credentials are known to the authorized installer.
3. Immediately change the default password.
4. Create individual admin/manager/staff accounts as required.
5. Disable unused accounts.
6. Verify permissions with a non-admin test account.

### Step 7 — Verify

- Dashboard loads.
- Member create/edit works.
- Attendance saves and reloads.
- Menu saves and reloads.
- Bills and receipt uploads work.
- Payment and advance records reconcile.
- Due list and reports show expected values.
- Cycle close/reopen controls are restricted appropriately.
- JSON export/import works on a test copy.
- PWA installs over HTTPS.
- APK download works only if an APK file has been uploaded.

---

## 22. Security and operational recommendations

1. Change the seeded administrator password immediately.
2. Use HTTPS for all logins and member portal access.
3. Use a dedicated database user with access only to this application's database.
4. Keep database credentials out of source control.
5. Restrict access to `install-import.php` after setup.
6. Restrict access to database dumps and backup files; do not expose `database/backup.json` publicly if it contains real member data.
7. Ensure uploaded receipt files cannot execute as PHP.
8. Validate upload type, size, and file contents on the server.
9. Keep `uploads/` and `downloads/` directory rules appropriate for the host.
10. Back up both database and uploaded receipt files.
11. Test restore procedures, not just backup creation.
12. Review user permissions with least privilege.
13. Keep PHP, MySQL/MariaDB, and hosting software updated.
14. Check activity logs after sensitive administrative operations.
15. Do not rely on PWA offline cache for confidential financial data.
16. Remove test accounts and sample data before production.
17. Verify that installation and diagnostic endpoints are not publicly usable after deployment.

---

## 23. Backup and restore strategy

A complete backup should include:
- MySQL database dump.
- `uploads/receipts/` and any other user-uploaded files.
- Application configuration (stored securely and separately).
- Any separately uploaded APK or logo files.

Recommended schedule:
- Before every schema change or cycle close/reopen operation.
- Daily database backup for active production use.
- Weekly copy stored outside the hosting account.
- Periodic restore test on a separate test database.

Never overwrite a production database with `database/backup.json` without first checking the data and taking a full backup.

---

## 24. Troubleshooting

| Symptom | Checks |
|---|---|
| Database connection error | Verify DB host/name/user/password, user privileges, PDO MySQL availability, and database server status. |
| HTTP 500 | Check PHP error log, PHP version, missing extensions, file permissions, and syntax errors. Temporarily enable private server-side error logging; do not display stack traces publicly. |
| Clean URL 404 | Check `mod_rewrite`, `.htaccess` overrides, document root, and matching PHP filename. |
| Login rejected | Confirm account exists, is active, password hash is valid, and login-attempt throttling has not temporarily blocked attempts. |
| Receipt upload fails | Check `uploads/receipts/` permissions, PHP upload limits, file-size limits, and server-side validation. |
| PWA install unavailable | Confirm HTTPS, valid manifest path, icon paths, service-worker registration, and browser support. |
| Offline page appears | Network may be unavailable or the service worker is serving its fallback. Server-backed operations need connectivity. |
| APK endpoint says file missing | Upload `downloads/MyMess.apk` and confirm exact path/name. |
| Import reports skipped rows | Review duplicate matching, member ID mapping, empty records, and the import result/error details. |
| Payment/carry-forward mismatch | Back up first; verify cycle dates, previous-cycle unpaid amounts, advances, inactive member rows, and cycle share synchronization. |

---

## 25. Important source-derived notes and limitations

- The archive's branding is **Room 308**, even though deployments may rename the room in settings.
- The SQL schema seeds currency as **AED** and cycle start day as **10**.
- The SQL schema defines lunch and dinner, not breakfast.
- The included JSON backup has 23 members, 34 bills, 11 advances, and 31 attendance records; its menu and payment arrays are empty.
- The archive file listing does not contain the APK binary `downloads/MyMess.apk`; the APK upload note expects it to be supplied separately.
- The core SQL schema does not show every feature-managed table/column. The runtime feature/import code performs some schema checks and alterations.
- The source archive is a code/data snapshot. This documentation does not claim that the project has been executed, deployed, security-audited, or functionally tested on a hosting account.
- Before using any financial totals, inspect the live database and reconcile the calculations against source transactions.

---

## 26. Quick reference

### Important files

| Task | File |
|---|---|
| Database connection | `includes/config.php` |
| Initial database schema | `database/schema.sql` |
| JSON import | `includes/import.php`, `install-import.php` |
| Authentication | `includes/auth.php`, `login.php` |
| Shared calculations | `includes/helpers.php` |
| Cycle/payment features | `includes/features.php` |
| Shared header/navigation | `includes/header.php` |
| Shared footer/scripts | `includes/footer.php` |
| Main styles | `css/style.css` |
| Login styles | `css/login.css` |
| Shared JavaScript | `js/app.js` |
| Dashboard JavaScript | `js/dashboard.js` |
| PWA install behavior | `js/pwa-install.js` |
| PWA manifest | `manifest.json` |
| Service worker | `sw.js` |
| Offline fallback | `offline.html` |
| Apache rewrite rules | `.htaccess` |

### Main application workflow

```text
Administrator Login
       |
       v
Dashboard
       |
       +--> Members
       +--> Attendance
       +--> Weekly Menu
       +--> Bills / Receipts
       +--> Cycle Share Calculation
       +--> Payment Due / Payment Ledger
       +--> Advances
       +--> Credit Bill Settlements
       +--> Inventory / Notices
       +--> Reports / Exports
       +--> Settings / Users / Permissions
       |
       v
Cycle Review -> Close / Settle -> Carry Forward Unpaid Balances
```

---

## 27. Change log / documentation maintenance

This document describes the source archive `download(4).zip` as inspected. When the project is changed:

1. Update the project structure if files are added/removed.
2. Update the page/module list.
3. Document database migrations and new tables/columns.
4. Record changes to cycle/share/payment logic.
5. Update installation and backup steps.
6. Re-test PWA and APK deployment instructions.
7. Keep this file in the project root as `PROJECT-DOCUMENTATION.md`.

**End of documentation.**
