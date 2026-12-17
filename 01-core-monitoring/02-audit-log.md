# Audit Log (Tamper-Evident SHA-256 Cryptographic Ledger)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `audit`
- **Keyboard Shortcut:** `Alt + 6` or `Ctrl + 6` (also accessible via **Spotlight `Cmd/Ctrl + K`**: *"Audit Log"*, *"ledger"*, *"sha-256"*, *"integrity"*, *"compliance"*, *"security log"*)
- **Category:** `01-core-monitoring`

---

## 1. Overview & Access Control

The **Audit Log** screen exposes NexusControl's append-only, cryptographically hash-chained compliance ledger (`Tamper-Evident Audit Ledger`). Every authentication attempt, security policy violation, file mutation, systemd/process action, Docker operation, Git deployment, database mutation, backup job, user/RBAC edit, and license change is permanently linked to the previous record using SHA-256 over canonical JSON. Any out-of-band modification or deletion of a historical row in SQLite immediately breaks the chain and is caught by the 1-click **Verify Log Integrity** check.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Tamper-evident forensic logging, operator accountability, cryptographic chain integrity verification, and real-time security alert dispatch on violations/auth failures |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, and `custom` |
| **Granular Policy (FGAC)** | For `custom` users, requires `granular_policies.modules.audit === true` (enforced server-side via `auth.requireRole(['superadmin', 'operator', 'viewer'], 'audit')`) |
| **Read vs. Write Permissions** | **Strictly Read-Only UI & API:** All permitted roles (`superadmin`, `operator`, `viewer`, and authorized `custom` users) can browse, search, filter, inspect full cryptographic blocks, and run chain verification (`GET /api/audit/logs` and `GET /api/audit/verify`). No user—including `superadmin`—can edit or delete audit rows through the panel or REST API. |
| **License Tier & Behavior** | The `audit_ledger` entitlement (`Cryptographic Audit Ledger`) is included in **Trial**, **Pro**, **Agency**, and **Enterprise** plans. Because `/api/audit/*` endpoints are strictly read-only compliance & forensic routes, they are **never blocked with HTTP `402`** even if a license enters `grace_period` or `expired` state. |
| **OS Compatibility** | 100% OS-agnostic across all supported Linux distributions (Debian/Ubuntu and AlmaLinux/RHEL) — backed natively by Node.js 22 `node:crypto` and `node:sqlite` (`metrics.db`) with zero external binaries. |

---

## 2. Interface Layout (Section-by-Section)

The Audit Log view (`AuditLogView.jsx`) renders three stacked cards plus an on-demand cryptographic block inspection modal:

### 2.1 Header & Cryptographic Verification Bar
- **Identity Header:** Shield icon badge, heading **`Tamper-Evident Audit Ledger`**, emerald pill **`SHA-256 Chained`**, and subtitle *"Cryptographically linked block sequence tracking all root operations and privilege mutations."*
- **Action Controls (Top-Right):**
  - **`Verify Log Integrity`** (emerald primary button; changes to **`Verifying Hashes...`** with a spinning icon while validating every block from Genesis to Head).
  - **`Refresh logs`** icon button (`RefreshCw`) to reload the current page and filters.
- **Verification Status Banner (Conditional — shown after clicking `Verify Log Integrity`):**
  - **Valid State (Emerald):** Displays `CRYPTO-INTEGRITY ASSURED`, verification timestamp, summary message (`Audit chain cryptographically verified: <N> block(s) intact.` or `Audit log is empty (Genesis state).`), and the truncated **Chain Head Hash** with total block count.
  - **Tampered State (Rose, pulsing alert):** Displays `CRITICAL INTEGRITY FAILURE DETECTED`, exact failure reason (`Previous hash broken...` or `Data tampering detected: record content does not match cryptographic event hash.`), the underlined **Tampered Log ID**, offending `Action`, and the first 16 hex characters of both `Expected` and `Actual` hashes.

### 2.2 Search, Action Filter & Pagination Bar
A responsive flex-wrap toolbar (`bg-white dark:bg-[#121215]`):
- **Full-Text Search Input:** Placeholder `"Search resource, payload, or user..."` — queries the backend (`search` param) across `action`, `target_resource`, `payload`, and `user` (`SQL LIKE`), automatically resetting to page 1 on change.
- **Action Preset Dropdown:** Quick-select menu defaulting to `All Actions` with 13 high-frequency core actions:
  - Auth: `AUTH_STEP1_SUCCESS`, `AUTH_STEP1_FAILED`, `AUTH_LOGIN_SUCCESS`
  - Files: `FILE_WRITE`, `FILE_CHMOD`, `FILE_TRASH`, `FILE_DELETE_PERMANENT`, `ARCHIVE_EXTRACT`
  - Operations: `SERVICE_START`, `SERVICE_STOP`, `SERVICE_RESTART`, `PROCESS_SIGNAL`, `TERMINAL_SESSION_CONNECT`
  - *(Note: All other event types—such as `SECURITY_VIOLATION`, `DOCKER_*`, `GIT_*`, `POSTGRES_*`, `MYSQL_*`, `BACKUP_*`, `USER_*`—can be filtered by typing their name or prefix into the search input, or via `?action=` on the REST API.)*
- **Pagination & Record Counter:** Displays `<total> total records`, previous page (`<`), `<current> / <totalPages>` indicator (`25` records per page in the UI), and next page (`>`).

### 2.3 Cryptographic Ledger Table
A horizontally scrollable (`overflow-x-auto`) table displaying newest blocks first (`ORDER BY rowid DESC`) with 6 columns:

| Column | Content & Visual Semantics |
| --- | --- |
| **Timestamp** | Clock icon + localized date/time string (`new Date(log.timestamp).toLocaleString()`) |
| **Action** | Color-coded monospace badge: `AUTH_*` (emerald if contains `SUCCESS`, rose otherwise, lock icon), `SERVICE_*` (cyan, sliders icon), `FILE_*` / `ARCHIVE_*` (amber if `DELETE`/`TRASH`, blue otherwise, file icon), `TERMINAL_*` (purple, terminal icon), all other actions (neutral zinc badge) |
| **Actor & IP** | Bold username followed by client IP in parentheses, e.g., `admin (203.0.113.42)` |
| **Target Resource** | Monospace resource path/identifier (truncated at `max-w-xs` with full value on hover tooltip; `—` when empty) |
| **Hash Link (SHA-256)** | Visual chain link showing `<prev_hash[0..5]>... → <event_hash[0..7]>...` (hover tooltips expose full parent and event hashes) |
| **Details** | Eye icon button (`View Full Cryptographic Block`); clicking anywhere on the row also opens the inspector modal |

- **Loading & Empty States:** Shows an emerald spinner (`Loading cryptographic ledger...`) while fetching, or `No audit records matching query.` when zero rows match.
- **Mobile Responsiveness:** On narrow screens, the header controls stack vertically (`flex-col md:flex-row`), the filter toolbar wraps cleanly (`flex-wrap`), and the table scrolls horizontally inside its rounded card container without overflowing the page viewport.

### 2.4 Audit Block Record Inspector Modal (`selectedLog`)
Clicking any row or the eye icon opens a centered modal (`max-w-2xl`, `max-h-[90vh]`, scrollable body) containing the complete immutable block metadata:
- **Block UUID** (with 1-click Copy button) & **Timestamp** (raw epoch milliseconds + ISO-8601 UTC string)
- **Cryptographic Chain Linkage Box:**
  - **Previous Hash (Parent Pointer):** full 64-char SHA-256 hex (or `000000` for the Genesis block) + Copy button
  - **Current Event SHA-256 Hash:** full 64-char SHA-256 hex in emerald + Copy button
- **Actor & Client Details:** `Actor`, `Client IP`, and full `User-Agent` string (`break-all`)
- **Target Resource:** full untruncated target identifier (`break-all`)
- **Raw Payload:** Scrollable monospace `<pre>` block (`max-h-48`) showing the exact stored JSON or string payload (`null` if empty)
- **Footer:** `Close Inspector` button (and top-right `X` icon)

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Verify Log Integrity`** | Header Bar | Calls `GET /api/audit/verify` to recompute every SHA-256 hash from Genesis (`000000`) to Head and renders the verification banner + toast notification | `superadmin`, `operator`, `viewer`, `custom (audit)` | None (read-only) |
| **`Refresh logs`** | Header Bar | Re-fetches the active page from `GET /api/audit/logs` with current search/action filters | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Search Input** | Filter Bar | Live-filters records via `?search=` across `action`, `target_resource`, `payload`, and `user`, resetting to page 1 | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Action Dropdown** | Filter Bar | Applies exact `?action=<ACTION>` filter from 13 built-in presets (or clears with `All Actions`) | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Pagination (`<` / `>`)** | Filter Bar | Moves between pages of `25` rows (`offset = page * 25`) | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Row Click / Eye Button** | Ledger Table | Opens the **Audit Block Record Inspector** modal for the chosen row | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Copy Buttons (`UUID`, `Prev Hash`, `Event Hash`)** | Block Inspector Modal | Copies the exact identifier or 64-char SHA-256 digest to clipboard with an info toast | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |
| **Export (CLI / API Note)** | REST API *(no UI CSV/JSON button in `v1.16.7`)* | Bulk JSON compliance exports can be pulled programmatically via authenticated `GET /api/audit/logs?limit=500&offset=0` (see Workflow 3) | `superadmin`, `operator`, `viewer`, `custom (audit)` | None |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Investigating a `SECURITY_VIOLATION` or Failed Login
1. Open **Audit Log** (`Alt + 6` or `Ctrl + 6`).
2. To inspect failed password attempts, select **`AUTH_STEP1_FAILED`** from the Action dropdown. To inspect FGAC jail escapes, path-traversal attempts, invalid webhook HMAC signatures, or other failed auth stages (`AUTH_2FA_FAILED`, `AUTH_EMAIL_OTP_FAILED`), leave the dropdown on **`All Actions`** and type `SECURITY_VIOLATION` or `AUTH_` into the search bar.
3. Review the **Timestamp**, **Actor & IP** (e.g., `operator1 (203.0.113.42)`), and **Target Resource** columns.
4. Click the suspicious row (or its eye icon) to open the **Audit Block Record Inspector** and examine the **Client IP**, **User-Agent**, and **Raw Payload** (which contains the exact rejection reason or attempted path/container).
5. *(Note: `SECURITY_VIOLATION` and `AUTH_*_FAILED` events also trigger automatic asynchronous webhook/email alerts via **Notifications & Alerts** if configured.)*

### Workflow 2: Performing a Compliance Chain Integrity Verification
1. Open **Audit Log** (`Alt + 6` or via **Spotlight `Cmd/Ctrl + K`** → *"Audit Log"*).
2. Click the green **`Verify Log Integrity`** button in the top-right header.
3. Wait for the backend to walk every record in `audit_logs` from Genesis (`000000`) to Head.
4. Verify that the emerald banner displays **`CRYPTO-INTEGRITY ASSURED`**, the total verified block count, and the **Chain Head Hash**.
5. For external tamper-proofing, click the newest row in the ledger, copy its **Current Event SHA-256 Hash** and **Block UUID**, and record that anchor hash in an off-host compliance log.

### Workflow 3: Exporting Audit Logs to JSON for External Compliance / SIEM
Because `v1.16.7` does not include a browser-side CSV/JSON download button in `AuditLogView.jsx`, export batches cleanly via the authenticated REST API (up to `500` records per request):

1. Obtain a valid session JWT (from an authorized account with `audit` access) and run a paginated export against your NexusControl instance:
   ```bash
   curl -sS -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
     "https://panel.example.com/api/audit/logs?limit=500&offset=0" > audit-page-1.json
   ```
2. Optional server-side filters can be combined in the query string, including IP filtering (supported directly by the API):
   ```bash
   curl -sS -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
     "https://panel.example.com/api/audit/logs?limit=500&offset=0&ip=203.0.113.42&action=SECURITY_VIOLATION" \
     > security-violations.json
   ```
3. Run an integrity proof alongside the export and archive both files together:
   ```bash
   curl -sS -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
     "https://panel.example.com/api/audit/verify" > audit-integrity-proof.json
   ```

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

| Method | Endpoint | Auth / Role Middleware | Query Parameters | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/audit/logs` | `authMiddleware` + `requireRole(['superadmin', 'operator', 'viewer'], 'audit')` | `limit` (`1..500`, default `50`; UI uses `25`), `offset` (`>= 0`, default `0`), `action` (exact match), `ip` (`LIKE %ip%`), `search` (`LIKE` across `action`, `target_resource`, `payload`, `user`) | Returns `{ logs: [...], total, limit, offset }` ordered newest-first (`ORDER BY rowid DESC`) |
| `GET` | `/api/audit/verify` | `authMiddleware` + `requireRole(['superadmin', 'operator', 'viewer'], 'audit')` | None | Walks `SELECT rowid, * FROM audit_logs ORDER BY rowid ASC` and returns `{ valid, count, headHash, message }` on success, or `{ valid: false, brokenIndex, logId, action, timestamp, reason, expectedHash, actualHash }` on tampering |

*(There is no SSE or WebSocket stream for `/api/audit`; the UI loads on mount, on filter/page change, and on manual refresh.)*

### 5.2 SQLite Schema & Retention (`audit_logs`)

Stored in `/opt/NexusControl/backend/metrics.db` (overrideable via `METRICS_DB_PATH`) using native Node.js 22 `node:sqlite` (`DatabaseSync`):

```sql
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp INTEGER NOT NULL,
  action TEXT NOT NULL,
  user TEXT NOT NULL,
  ip TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  target_resource TEXT,
  payload TEXT,
  prev_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_ip ON audit_logs(ip);
```

- **Retention & Pruning:** By design, `audit_logs` has **no automatic pruning or TTL deletion**. Deleting older rows from the head/beginning of the table would disconnect the `prev_hash` chain from the `'000000'` genesis anchor and cause `verifyAuditChain()` to report tampering.

### 5.3 SHA-256 Hash-Chaining Formula (`backend/auditLogger.js`)

1. **Genesis Pointer:** When `audit_logs` is empty, `prev_hash` is initialized to the literal string `'000000'`. For every subsequent event, `prev_hash` equals the `event_hash` of the row with the highest `rowid`.
2. **Canonical JSON Serialization (`canonicalStringify`):** Keys are recursively sorted alphabetically before serialization so field order never drifts:
   ```text
   canonicalData = canonicalStringify({
     action: String(event.action),
     id: event.id,
     ip: String(event.ip),
     payload: String(event.payload || ''),
     target_resource: String(event.target_resource || ''),
     timestamp: Number(event.timestamp),
     user: String(event.user),
     user_agent: String(event.user_agent || '')
   })
   ```
3. **Digest Computation:**
   ```text
   event_hash = SHA256_HEX(prev_hash + ":" + canonicalData)
   ```
4. **Automatic Security Alert Hook:** Inside `logEvent()`, whenever `action === 'SECURITY_VIOLATION'` or `action` matches `AUTH_*_FAILED`, NexusControl asynchronously dispatches a high-priority `'security'` alert through `alertEngine.sendAlert(...)` (never blocking the primary request).

### 5.4 Categorized Catalog of Audited Events Across NexusControl

| Category | Representative Audit Action Names |
| --- | --- |
| **Authentication & 2FA** | `AUTH_STEP1_SUCCESS`, `AUTH_STEP1_FAILED`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_2FA_FAILED`, `AUTH_EMAIL_OTP_FAILED`, `AUTH_LOGOUT`, `2FA_ENABLED`, `2FA_DISABLED` |
| **Security & Violations** | `SECURITY_VIOLATION` (FGAC directory/container jail breach, path traversal, invalid webhook HMAC), `FIREWALL_PORT_ALLOW`, `FIREWALL_PORT_DELETE`, `FAIL2BAN_IP_BAN`, `FAIL2BAN_IP_UNBAN`, `VPN_PEER_CREATED`, `VPN_PEER_REVOKED` |
| **Host Operations & Terminal** | `PROCESS_SIGNAL`, `SERVICE_START`, `SERVICE_STOP`, `SERVICE_RESTART`, `TERMINAL_SESSION_CONNECT`, `TERMINAL_SESSION_CLOSE`, `TERMINAL_SESSION_KILL`, `SYSTEM_UPDATE_TRIGGERED`, `OS_PACKAGES_UPGRADE_INITIATED`, `SYSTEM_WIZARD_DEEP_PURGE`, `SYSTEM_STABILIZATION_APPLY` |
| **File Manager** | `FILE_WRITE`, `FILE_CHMOD`, `FILE_MOVE`, `FILE_TRASH`, `FILE_DELETE_PERMANENT`, `ARCHIVE_EXTRACT` |
| **Docker Platform** | `DOCKER_RUN`, `DOCKER_START`/`STOP`/`RESTART`/`PAUSE`/`UNPAUSE`/`KILL`, `DOCKER_RECREATE`, `DOCKER_DELETE`, `DOCKER_EXEC_START`, `DOCKER_EXEC_END`, `DOCKER_IMAGE_PULL`/`TAG`/`PRUNE`/`DELETE`, `DOCKER_VOLUME_*`, `DOCKER_NETWORK_*`, `DOCKER_STACK_*`, `DOCKER_REGISTRY_*`, `DOCKER_ENV_PROFILE_*`, `DOCKER_CONFIG_*`, `DOCKER_SCHEDULE_*`, `DOCKER_BUILD_*`, `DOCKER_DAEMON_CONFIG_UPDATE`, `DOCKER_SYSTEM_PRUNE` |
| **Git & App Deployments** | `GIT_CREDENTIAL_CREATE`/`DELETE`, `GIT_REPO_TEST`, `GIT_REPO_INSPECT`, `GIT_APP_CREATE`/`UPDATE`/`DELETE`/`STOP`/`RESTART`/`ROLLBACK`, `GIT_DEPLOY_SUCCESS`, `GIT_DEPLOY_FAILED`, `GIT_DEPLOY_AUTO_ROLLBACK`, `GIT_WEBHOOK_DEPLOY`, `GIT_WEBHOOK_SECRET_ROTATE`, `GIT_APP_DOMAIN_BIND`, `DOCKER_WEBHOOK_REJECTED`, `APP_INSTALL`, `APP_UNINSTALL`, `PROCESS_APP_*` |
| **Domains & SSL** | `VHOST_CREATE`, `VHOST_UPDATE`, `VHOST_TOGGLE`, `VHOST_DELETE`, `NGINX_CONFIG_EDIT`, `SSL_ISSUE` |
| **Databases (PG / MySQL / Redis)** | `POSTGRES_DB_*`, `POSTGRES_TABLE_*`, `POSTGRES_SCHEMA_BATCH_MUTATION`, `POSTGRES_QUERY_EXECUTE`, `MYSQL_DB_*`, `MYSQL_TABLE_*`, `MYSQL_VIEW_CREATE`, `MYSQL_ROW_*`, `MYSQL_DATA_IMPORT`, `MYSQL_SCHEMA_BATCH_MUTATION`, `REDIS_FLUSH` |
| **Backups & Cron** | `BACKUP_CREATE_MANUAL`, `BACKUP_CREATE_AUTO`, `BACKUP_RESTORE`, `BACKUP_DELETE`, `BACKUP_JOB_CREATE`/`DELETE`, `BACKUP_S3_*`, `BACKUP_GDRIVE_*`, `CRON_JOB_CREATE`, `CRON_JOB_DELETE` |
| **Users, Alerts & Licensing** | `USER_CREATE`, `USER_ROLE_UPDATE`, `USER_POLICIES_UPDATE`, `USER_DELETE`, `ALERT_CONFIG_UPDATE`, `ALERT_TEST_DISPATCHED`, `LICENSE_ACTIVATE`, `LICENSE_DEACTIVATE` |

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Immutability by API Design:** `auditRouter.js` exposes only `GET /logs` and `GET /verify`. There are no `PUT`, `PATCH`, or `DELETE` endpoints for audit records.
- **Dual-Layer Tamper Detection:** `verifyAuditChain()` validates both **structural linkage** (`row.prev_hash === expectedPrevHash`, catching deleted/reordered/inserted rows) and **content authenticity** (`row.event_hash === computeEventHash(...)`, catching in-place SQL `UPDATE` edits to `user`, `ip`, `action`, `target_resource`, `payload`, or `timestamp`).
- **Fail-Safe Logging:** `logEvent()` wraps SQLite writes in a `try/catch` so a disk-full or database lock error logs to `stderr` rather than crashing the main Express API process.
- **SQL Injection Immunity & Bounded Pagination:** All `getAuditLogs` filters use parameterized SQLite placeholders (`?`), and `auditRouter.js` clamps `limit` strictly between `1` and `500` and `offset >= 0`.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`CRITICAL INTEGRITY FAILURE DETECTED`** with `Data tampering detected: record content does not match cryptographic event hash` | One or more columns (`user`, `ip`, `payload`, etc.) of the reported `logId` were altered directly in `/opt/NexusControl/backend/metrics.db` outside NexusControl | Treat as a potential host compromise. Preserve a forensic copy of `metrics.db`, inspect the reported `logId` and surrounding timestamps, review `SSH`/`root` access logs, and restore from a verified off-host backup if needed. |
| **`CRITICAL INTEGRITY FAILURE DETECTED`** with `Previous hash broken: expected '...', but found '...'` | A historical row was manually deleted (`DELETE FROM audit_logs`) or inserted out of order directly in SQLite | Never manually prune or `DELETE` rows from `audit_logs`. If you intentionally need to rotate a multi-year ledger for archival, back up `metrics.db` offline first, export all logs + integrity proof, and archive/reset the table during a documented maintenance window. |
| **HTTP `401 Unauthorized`** when loading or verifying audit logs | Session JWT expired, was revoked via Sign Out, or `Authorization: Bearer <token>` header is missing | Sign in again through `AuthGate` or refresh your API bearer token. |
| **HTTP `403 Forbidden`** when accessing Audit Log | Account uses a `custom` FGAC role whose `granular_policies.modules.audit` is `false` (or unset) | Ask a `superadmin` to enable the **Audit Log** module under **Users & Roles** (`Alt + 8`) for that custom user. |
| **HTTP `402 Payment Required`** expectations | Operators sometimes wonder if an expired license locks them out of audit forensics | `/api/audit/logs` and `/api/audit/verify` do **not** return `402`; they remain readable when a license expires. (`402` only applies to license-gated feature/configuration routes.) |
| Large ledger pagination or slow `Verify Log Integrity` | `audit_logs` has grown to tens or hundreds of thousands of rows; `verifyAuditChain()` scans all rows sequentially from `rowid 1` and `/api/audit/logs` caps `limit` at `500` | Use the search bar or `action` filter to narrow queries, paginate API exports in chunks of `limit=500` (`offset=0, 500, 1000...`), and schedule periodic verification checks during low-traffic windows. |
| Desired action (e.g., `SECURITY_VIOLATION` or `DOCKER_RUN`) is missing from the dropdown | The UI `<select>` dropdown intentionally lists only 13 high-frequency core actions | Leave the dropdown on **`All Actions`** and type the action name (e.g., `SECURITY_VIOLATION` or `DOCKER_`) into the search box—the backend matches `action LIKE %search%`. |
