# Users & Roles (RBAC, FGAC & 2FA Management)

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` follows the locked 6-section structure verified 1-to-1 against the live source code in `/opt/NexusControl`. All usernames, passwords, TOTP secrets, VPN keys, and IP addresses shown below are sanitized placeholders.

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `users`
- **Keyboard Shortcut:** `Alt+8` / `Ctrl+8` (or Spotlight `Cmd/Ctrl + K` → `Users & Roles`)
- **Category:** `System` (`07-terminal-admin`)

---

## 1. Overview & Access Control

The **Users & Roles** screen (`UsersView.jsx`) is the central identity, Role-Based Access Control (RBAC), and Fine-Grained Access Control (FGAC) governance hub for NexusControl. It allows **SuperAdmins** to provision panel accounts, assign built-in or custom jailed roles, generate mandatory TOTP 2FA onboarding secrets/QR codes, optionally auto-provision WireGuard Zero Trust VPN profiles during account creation, edit live directory/container jails for `custom` users, and remove deprovisioned accounts.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Provision system users, manage RBAC roles, configure Fine-Grained Access Control (FGAC) module/directory/container jails, onboard TOTP 2FA & WireGuard VPN profiles, and deprovision accounts |
| **Allowed Roles (RBAC)** | Strictly **`superadmin`** only. `operator`, `viewer`, and `custom` users are hidden from the sidebar entry and receive HTTP `403 Forbidden` on every `/api/users/*` endpoint |
| **Granular Policy (FGAC)** | Double-locked: `server.js` mounts `/api/users` with `requireRole(['superadmin'], 'users')`, and `userRouter.js` applies `router.use(requireRole(['superadmin']))` **without** a `requestedModule` argument—so even a `custom` user with `modules.users: true` is denied with `403` |
| **Read vs. Write Permissions** | `superadmin` has full read and write access. All other roles have zero read or write access |
| **License Tier & Behavior** | `POST /api/users` enforces `requireLicense('rbac')` (active during `trial_active`, `licensed_active` on `pro`/`agency`/`enterprise`, and `grace_period`; returns HTTP `402 LICENSE_EXPIRED` when expired). Listing (`GET`), role/policy edits (`PATCH`), and deletion (`DELETE`) remain accessible even if a license expires so admins are never locked out of governance. No hard user seat cap is enforced in `v1.16.7` |
| **OS Compatibility** | Fully platform-independent (native Node.js 22 `node:sqlite`, `bcryptjs`, `otplib`, `qrcode`). Optional WireGuard VPN profile auto-provisioning requires an initialized WireGuard interface (`wg0`) on Linux (`wg` / `wg-quick`) |

### Built-In RBAC Role Matrix

NexusControl validates every user against four built-in roles defined in `backend/db.js` (`VALID_ROLES = ['superadmin', 'operator', 'viewer', 'custom']`):

| Role | Access Profile | Modules & Key Capabilities |
| --- | --- | --- |
| **`superadmin`** | **God Mode (Unrestricted)** | Bypasses all `requireRole()` and FGAC checks. Exclusive access to **Users & Roles**, **Web Terminal** (`/api/terminal/ws`), **Zero Trust VPN**, **Notifications & Alerts**, **Optimization Wizard** mutating actions, **Panel Self-Update**, and **VPS OOM Stabilization** |
| **`operator`** | **Infrastructure Operations** | Full operational control across **Overview** (metrics, process signals, systemd actions, OS package upgrades), **Docker** (unrestricted), **Web Apps Hub**, **App Manager**, **Git Deployments**, **Domains & Proxy**, **SSL & Certificates**, **Firewall & Shield**, **PostgreSQL / MySQL / Redis**, **Files** (full host minus `/etc/shadow` and `/etc/gshadow`), **Backups & Cloud Sync**, **Cron & Tasks**, and **Audit Log**. Blocked (`403`) from Users, Terminal, WireGuard, Alerts, Optimization purge, and VPS Stabilization |
| **`viewer`** | **Read-Only Observability** | Strictly read-only access to **Overview** telemetry, **Audit Log**, **Database** inspection (PostgreSQL/MySQL/Redis), **Cron** listing, **System Updates** status, and **License & Billing** status. Mutating endpoints and restricted modules (`docker`, `files`, `vhosts`, `backups`, `ssl`, `security`, `git-deployments`, `terminal`, `users`, `network`, `alerts`) return HTTP `403` |
| **`custom`** | **Fine-Grained Access Control (FGAC)** | Governed dynamically by the user's `granular_policies` JSON object: `{ modules: { ... }, resources: { allowed_directories: [...], allowed_containers: [...] } }`. Sidebar navigation renders only enabled modules, File Manager enforces strict directory jailing (`enforceDirectoryJail`), and Docker enforces container-level jailing (`enforceContainerJail` + `requireUnrestrictedDocker`). **Note:** The Root PTY WebSocket (`/api/terminal/ws`) strictly checks `user.role === 'superadmin'` and rejects `custom` users even if `modules.terminal` is toggled on |

---

## 2. Interface Layout (Section-by-Section)

The screen renders inside a centered container (`max-w-7xl mx-auto p-4 sm:p-6 lg:p-8`) using Precision Infrastructure Light/Dark tokens (`bg-white dark:bg-[#111114]`, `border-[#E4E4E7] dark:border-[#27272A]`).

### 2.1 Top Header Banner
- **Title & Badge:** `ShieldCheck` icon paired with heading **`User Management & Access Control`** and a purple pill badge **`SuperAdmin Only`**.
- **Subtitle:** *"Provision system accounts, assign RBAC roles, and manage 2FA security."*
- **Action Controls (Right):**
  - **Refresh Button (`RefreshCw` icon):** Re-fetches `GET /api/users` with a spinning indicator while loading.
  - **`Create User` Primary CTA (Purple button with `UserPlus` icon):** Opens the 2-step **Create New Account** modal and pre-fetches live containers from `GET /api/docker/containers` for the FGAC container picker.

### 2.2 Role Summary KPI Cards
A 4-column responsive grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`) displays real-time user counts by role:
1. **`SuperAdmins`** — Purple accent (`Shield` icon), count of users with `role === 'superadmin'`.
2. **`Operators`** — Blue accent (`ShieldAlert` icon), count of users with `role === 'operator'`.
3. **`Viewers`** — Amber accent (`Users` icon), count of users with `role === 'viewer'`.
4. **`Custom (FGAC)`** — Emerald accent (`SlidersHorizontal` icon), count of users with `role === 'custom'`.

### 2.3 Provisioned System Users Table
Contained in a rounded card titled **`Provisioned System Users (<count>)`** with horizontal scroll protection (`overflow-x-auto`) on narrow screens:

| Column | Content & Visual Semantics |
| --- | --- |
| **`User`** | 2-character uppercase circular avatar (color-coded by role), bold username, amber **`Default Root`** pill badge on the seeded `admin` account, and truncated/monospace UUID (`user.id`) below |
| **`Role`** | Inline `<select>` dropdown (`SuperAdmin`, `Operator`, `Viewer`, `Custom (FGAC)`). Disabled (`cursor-not-allowed opacity-60`) for the default `admin` account to prevent accidental root demotion |
| **`Granular Scope`** | Displays **`Unrestricted Root`** (`superadmin`), **`Standard Role Matrix`** (`operator`/`viewer`), or—for `custom` users—a live summary of enabled module keys, directory jail count (`<N> dirs`), container jail scope (`All (*)` or `<N> containers`), plus an **`Edit Policy`** button |
| **`2FA Status`** | Emerald **`Enforced (TOTP)`** badge (`CheckCircle2`) when `two_factor_enabled` is true, or muted zinc **`Disabled`** badge when false |
| **`Created`** | Localized creation timestamp (`new Date(user.created_at).toLocaleDateString()`) |
| **`Last Login`** | Localized last successful login timestamp, or **`Never`** if the account has not signed in yet |
| **`Actions`** | Red **`Trash2`** delete button (disabled for the default `admin` account) |

> **Scope Note (`v1.16.7`):** The Users table provides role switching, live FGAC policy editing, and account deletion. There are **no** in-table search/filter inputs, account disable toggles, admin password-reset buttons, admin 2FA-reset buttons, or active session revocation controls in `UsersView.jsx` or `userRouter.js`. Users manage their own TOTP 2FA enrollment/removal via TopHeader Security Settings (`/api/auth/2fa/*`); see Section 6.2 for emergency password or 2FA recovery procedures.

### 2.4 Create New Account Modal — Step 1 (Provisioning & Policy Builder)
Opened via **`Create User`**, this scrollable modal (`max-w-2xl`) collects account parameters:
1. **Credentials Grid:**
   - **`Username`:** Lowercased automatically; validated for `3–32` characters matching `^[a-z0-9_.-]+$`.
   - **`Password`:** Minimum `6` characters, paired with a show/hide eye toggle and a **`Generate Strong Password`** action (generates a 16-character cryptographically varied password via client-side character pool).
2. **`Assigned Role` Picker (4 Interactive Cards):**
   - **`SuperAdmin`** (*Full system access, terminal, users & security*)
   - **`Operator`** (*Manage containers, files, databases & deployments*)
   - **`Viewer`** (*Read-only monitoring & audit logs*)
   - **`Custom`** (*Granular module, directory & container jails*)
3. **Conditional Fine-Grained Policy Builder (rendered when `Custom` is selected):**
   - **Module Access Switches (7 toggle cards in UI):** `Overview & Telemetry` (`overview`), `File Manager` (`files`), `Docker Containers` (`docker`), `Web Terminal` (`terminal`), `Domains & Proxy` (`vhosts`), `Backups` (`backups`), and `Audit Logs` (`audit`). Defaults to `overview: true`, `files: true`, and all others `false`.
   - **File System Jail (`allowed_directories`):** Absolute path input (`Add Path` button), 4 quick-add preset chips (`/var/www/html`, `/opt/nexus-demo-data`, `/home`, `/etc/nginx`), removable path pills (default `['/var/www/html']`), and an amber warning banner if the list is empty (empty list blocks all File Manager paths).
   - **Docker Container Jail (`allowed_containers`):** Wildcard toggle **`+ Enable All Containers (*)`** or a live multi-select checklist of host containers fetched from `GET /api/docker/containers` (showing container name, short ID, and running status dot).
4. **Optional WireGuard Zero Trust VPN Toggle:**
   - Checkbox **`Generate WireGuard VPN Profile`**.
   - When enabled, displays a 2-option routing mode selector: **`Split Tunnel (10.8.0.0/24)`** (recommended; routes only internal panel/VPN subnet traffic) vs. **`Full Tunnel (0.0.0.0/0)`** (routes all client internet traffic through the VPS).
5. **Footer CTA:** **`Cancel`** and **`Generate 2FA & Provision`**.

### 2.5 Create New Account Modal — Step 2 (Post-Creation Onboarding)
Immediately after `POST /api/users` succeeds, the modal transitions to a one-time onboarding handoff view:
- **Mode Switcher (when VPN was also provisioned):** Segmented pill tabs for **`2FA Authenticator Setup`** and **`WireGuard VPN Profile`**.
- **2FA Authenticator Tab:**
  - Displays the scannable QR code (`data:image/png;base64,...`) generated with issuer `NexusControl`.
  - Copyable **`Manual 2FA Secret Key`** (Base32 TOTP secret) with 1-click copy confirmation.
  - Summary banner confirming username, assigned role, and that TOTP 2FA is **enforced immediately** (`two_factor_enabled = 1`) on first login.
- **WireGuard VPN Profile Tab (conditional):**
  - Displays the WireGuard mobile QR code (`vpnProfile.qrCode`), assigned tunnel IP (e.g., `10.8.0.2/32`), routing mode label, **`Download .conf Profile`** button (`<username>-vpn.conf`), and **`Copy`** button for the raw WireGuard config.
  - If WireGuard is not initialized on the host, the user account is still created and an inline non-fatal warning displays `vpnError` without rolling back the user.
- **Dismissal CTA:** **`I have saved credentials & keys`** closes the modal and refreshes the users table.

### 2.6 Edit Custom Policy Modal
Triggered by clicking **`Edit Policy`** on any `custom` user row (or when switching an existing user's inline role dropdown to `Custom (FGAC)`):
- Subtitle explicitly notes: *"Changes apply immediately in real-time without re-login."*
- Reuses the exact **Module Access Switches**, **File System Jail**, and **Docker Container Jail** controls from Step 1, pre-populated with the user's current `granular_policies`.
- Footer buttons: **`Cancel`** and **`Save Live Policy`** (`PATCH /api/users/:id/policies`).

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **Refresh (`RefreshCw`)** | Top Header | Re-fetches `GET /api/users` and updates KPI cards & table | `superadmin` | None |
| **`Create User`** | Top Header | Opens Step 1 of **Create New Account** modal and queries `GET /api/docker/containers` | `superadmin` | None |
| **`Generate Strong Password`** | Create Modal (Step 1) | Populates password field with a 16-char mixed-charset password | `superadmin` | None |
| **Role Cards / Inline Role `<select>`** | Create Modal / Users Table | Assigns or updates user role (`PATCH /api/users/:id/role`); switching to `custom` opens policy editor or applies default policies | `superadmin` | Inline toast; Audit: `USER_ROLE_UPDATE` |
| **Module Access Toggles (7 UI switches)** | Policy Builder (Create / Edit) | Toggles `granular_policies.modules.<key>` booleans | `superadmin` | Applied on Save/Create |
| **File System Jail (`Add Path` + Presets)** | Policy Builder (Create / Edit) | Adds/removes absolute path prefixes in `granular_policies.resources.allowed_directories` | `superadmin` | Applied on Save/Create |
| **Docker Container Jail (`*` or Container Checkboxes)** | Policy Builder (Create / Edit) | Configures `granular_policies.resources.allowed_containers` (`['*']` or exact container names/IDs) | `superadmin` | Applied on Save/Create |
| **`Generate WireGuard VPN Profile` Toggle** | Create Modal (Step 1) | Instructs backend to auto-create a WireGuard peer (`split` or `full` tunnel) alongside the user | `superadmin` | Audit: `VPN_PEER_CREATED` (if host WG active) |
| **`Generate 2FA & Provision`** | Create Modal (Step 1) | Sends `POST /api/users`, hashes password (`bcrypt`), generates TOTP secret + QR, optionally creates WG peer, advances to Step 2 | `superadmin` | License check (`rbac`); Audit: `USER_CREATE` |
| **Copy Secret / Download `.conf` / Copy VPN** | Create Modal (Step 2) | Copies TOTP Base32 secret or downloads/copies `<username>-vpn.conf` | `superadmin` | Clipboard toast |
| **`Edit Policy` → `Save Live Policy`** | Users Table → Edit Policy Modal | Persists updated `granular_policies` via `PATCH /api/users/:id/policies` | `superadmin` | Audit: `USER_POLICIES_UPDATE` |
| **Delete User (`Trash2`)** | Users Table (`Actions`) | Permanently removes user row via `DELETE /api/users/:id` | `superadmin` | Browser `window.confirm(...)`; Audit: `USER_DELETE` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Provision a Jailed Custom Contractor Account with TOTP 2FA & WireGuard VPN
1. Press `Alt+8` (or `Ctrl+8`) to open **Users & Roles** as a `superadmin`.
2. Click **`Create User`** in the top-right header.
3. Enter a username (e.g., `contractor-web`) and click **`Generate Strong Password`** (copy the password to your password manager).
4. Select the **`Custom`** role card to expand the **Fine-Grained Policy Builder**:
   - Under **Module Access**, leave **`Overview & Telemetry`** and **`File Manager`** enabled, enable **`Docker Containers`**, and keep **`Audit Logs`** and **`Backups`** disabled.
   - Under **File System Jail**, ensure only `/var/www/html` (or `/opt/NexusControl/apps/git/client-site`) is listed; remove any unnecessary directory pills.
   - Under **Docker Container Jail**, leave **`*`** unchecked and tick only the contractor's specific container (e.g., `client-web-prod`).
5. Optionally tick **`Generate WireGuard VPN Profile`** and keep **`Split Tunnel (10.8.0.0/24)`** selected.
6. Click **`Generate 2FA & Provision`**.
7. On Step 2, securely share the **2FA QR Code** (or **`Manual 2FA Secret Key`**) and—if enabled—click **`WireGuard VPN Profile`** → **`Download .conf Profile`** to hand off `contractor-web-vpn.conf`, then click **`I have saved credentials & keys`**.
8. **Verification:** The new user appears in **Provisioned System Users** with role **`Custom (FGAC)`**, **`Enforced (TOTP)`** badge, and `1 dirs · 1 containers` under **Granular Scope**. When `contractor-web` logs in, they must enter a 6-digit TOTP code, can only browse inside their jailed directory, and cannot list/modify other containers or perform host-wide Docker actions (images, volumes, networks, stacks, daemon settings).

### Workflow 2: Update a Custom User's Directory or Container Jail in Real Time
1. Locate the `custom` user in **Provisioned System Users** and click **`Edit Policy`** in the **Granular Scope** column.
2. Add or remove paths in **File System Jail** (e.g., add `/var/www/staging`) or toggle additional containers in **Docker Container Jail**.
3. Click **`Save Live Policy`**.
4. **Verification:** A success toast confirms the update, the **Granular Scope** summary refreshes immediately, and `USER_POLICIES_UPDATE` is appended to the SHA-256 Audit Log. Because `authMiddleware` reloads `granular_policies` from SQLite on every request for existing `custom` JWT sessions, the updated jail takes effect on the user's very next API call without requiring re-login.

### Workflow 3: Promote or Demote an Existing User's Role Safely
1. In **Provisioned System Users**, locate the target account (any account other than the protected default `admin`).
2. Change the inline **`Role`** dropdown (for example, from `Viewer` to `Operator`, or from `Operator` to `Custom (FGAC)`).
3. If switching to `Custom (FGAC)`, open **`Edit Policy`** immediately afterward to review and tighten the default directory (`/var/www/html`) and module selections.
4. **Verification:** `PATCH /api/users/:id/role` returns HTTP `200`, the KPI counters update, and `USER_ROLE_UPDATE` is recorded in the Audit Log.
   - **Important:** When switching a currently logged-in user **into** `custom` from another role (`operator`/`viewer`), ask them to sign out and sign back in so a fresh JWT with `role: 'custom'` is minted and their `granular_policies` object is hydrated on every request.

### Workflow 4: Deprovision a Departing Team Member
1. In **Provisioned System Users**, click the red **`Trash2`** button on the departing user's row.
2. Confirm the deletion prompt (`Are you sure you want to delete user "<username>"?`).
3. **Verification:** `DELETE /api/users/:id` deletes the record from SQLite and records `USER_DELETE` in the Audit Log.
4. **Optional Immediate Session Cut-Off:** Because NexusControl uses stateless HS256 JWTs (`24h` TTL), if you need to immediately invalidate an already-issued token before it expires (or if you also issued a WireGuard peer), remove their peer in **Zero Trust VPN** (`Alt+9`) and rotate `JWT_SECRET` in `/opt/NexusControl/backend/.env` followed by `systemctl restart nexuscontrol`.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

All `/api/users/*` routes are mounted in `backend/server.js` with `authMiddleware`, `ipWhitelistMiddleware`, `requireRole(['superadmin'], 'users')`, and router-level `requireRole(['superadmin'])` in `backend/userRouter.js`.

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/users` | `authMiddleware` + `superadmin` | On mount / Refresh | Lists all users from SQLite (`id`, `username`, `role`, `two_factor_enabled`, `granular_policies`, `created_at`, `last_login` — never returns `password_hash` or `totp_secret`) |
| `POST` | `/api/users` | `authMiddleware` + `superadmin` + `requireLicense('rbac')` | On submit | Creates a new user (`bcrypt` 10 rounds), generates a TOTP secret & QR (`two_factor_enabled = 1`), optionally provisions a WireGuard peer (`generateVpn: true`, `vpnRoutingMode: 'split' \| 'full'`), returns HTTP `201` with `totpSecret`, `qrCode`, and optional `vpnProfile` / `vpnError` |
| `PATCH` | `/api/users/:id/role` | `authMiddleware` + `superadmin` | On dropdown change | Updates `role` (and optionally `granular_policies`). Blocks demoting the last remaining `superadmin` (`400`) |
| `PATCH` | `/api/users/:id/policies` | `authMiddleware` + `superadmin` | On save | Updates `granular_policies` JSON (`modules`, `resources.allowed_directories`, `resources.allowed_containers`). Note: also supports newer module keys (e.g., `database`, `mysql`, `redis`, `cron`, `process`, `apphub`, `security`, `git-deployments`) via direct API call even though the UI Policy Builder renders 7 core toggles |
| `DELETE` | `/api/users/:id` | `authMiddleware` + `superadmin` | On confirm | Permanently deletes user from SQLite. Blocks self-deletion (`400`) and deleting the last remaining `superadmin` (`400`) |
| `GET` | `/api/docker/containers` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'docker')` | On Create/Edit modal open | Populates the live container checklist inside the FGAC Docker Container Jail picker |
| `GET` / `POST` | `/api/auth/2fa/setup`, `/enable`, `/disable` | `authMiddleware` (self-service) | On demand | Self-service TOTP enrollment/disabling for the currently authenticated user (managed outside `UsersView.jsx`, via TopHeader Security Settings) |

### 5.2 Data Storage, Enforcement Internals & Audit Log Events

- **SQLite Table (`/opt/NexusControl/backend/metrics.db` → `users`):**
  - `id TEXT PRIMARY KEY` (UUID v4)
  - `username TEXT UNIQUE NOT NULL`
  - `password_hash TEXT NOT NULL` (`bcryptjs`, 10 salt rounds)
  - `role TEXT NOT NULL` (`superadmin` | `operator` | `viewer` | `custom`)
  - `totp_secret TEXT` (Base32 TOTP secret generated via `otplib.generateSecret()`)
  - `two_factor_enabled INTEGER DEFAULT 0` (seeded `admin` starts at `0`; users provisioned via `POST /api/users` start at `1`)
  - `granular_policies TEXT` (JSON string, auto-parsed by `db.js` into `{ modules: {}, resources: { allowed_directories: [], allowed_containers: [] } }`)
  - `created_at INTEGER NOT NULL` (Unix epoch ms)
  - `last_login INTEGER` (Unix epoch ms, nullable)
- **Initial Admin Seeding (`backend/db.js` → `seedInitialAdmin()`):**
  - On first boot with an empty `users` table, NexusControl seeds `username: 'admin'`, `role: 'superadmin'`, `two_factor_enabled: 0`, using `process.env.ADMIN_PASSWORD` (fallback `nexus2026!`).
- **Live Policy Hydration (`backend/auth.js` → `authMiddleware`):**
  - On every authenticated request, `authMiddleware` verifies the HS256 JWT (from `Authorization: Bearer`, `nx_token` cookie, or `?token=` query param) and queries `db.getUserById(decoded.id)` to refresh `req.user.role`, `req.user.two_factor_enabled`, and (when `decoded.role === 'custom'`) `req.user.granular_policies`.
- **FGAC Jail Enforcement Primitives:**
  - **File System Jail (`backend/filesRouter.js` → `enforceDirectoryJail`):** Extracts all path parameters across query and body (`path`, `target`, `source`, `destination`, `destinationDir`, `dir`, `from`, `to`, `paths[]`, `sources[]`, `autocomplete`), rejects null bytes (`400`) and `..` traversal (`403`), normalizes via `path.resolve('/', target)`, and verifies prefix containment inside `allowed_directories`. Violations log `SECURITY_VIOLATION` (`NULL_BYTE_INJECTION`, `PATH_TRAVERSAL_ATTEMPT`, or `DIRECTORY_JAILBREAK_ATTEMPT`).
  - **Docker Container Jail (`backend/dockerRouter.js` → `isContainerPolicyMatch`, `enforceContainerJail`, `requireUnrestrictedDocker`):** Matches exact container names/IDs or hex container ID prefixes (`^[a-f0-9]{12,64}$`) unless `allowed_containers` includes `'*'`. Jailed `custom` users can only inspect/operate on allowed containers; all host-wide Docker mutations (images, volumes, networks, stacks, Dockerfile builds, registries, environments, configs, schedules, daemon settings) return `403` and log `SECURITY_VIOLATION` (`DOCKER_JAIL_HOST_MUTATION_BLOCKED`).
- **WireGuard Provisioning Integration:**
  - When `generateVpn: true` is passed to `POST /api/users`, `userRouter.js` calls `wireguardEngine.addPeer(cleanUsername, vpnRoutingMode === 'full' ? 'full' : 'split')` and wraps it in a `try/catch` so WireGuard absence or failure returns `vpnError` without rolling back user creation.
- **Audit Log Events (SHA-256 Hash-Chained Ledger):**
  - `USER_CREATE` — `{ createdUsername, role, vpnProvisioned }`
  - `VPN_PEER_CREATED` — `{ peerName, assignedIp, routingMode }` (when auto-provisioned)
  - `USER_ROLE_UPDATE` — `{ targetUserId, targetUsername, oldRole, newRole }`
  - `USER_POLICIES_UPDATE` — `{ targetUserId, targetUsername, modulesCount, dirsCount }`
  - `USER_DELETE` — `{ deletedUserId, deletedUsername, deletedRole }`
  - `SECURITY_VIOLATION` — Recorded by downstream File Manager and Docker jail middleware whenever a `custom` user attempts out-of-scope access

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails

1. **Last-SuperAdmin Lock:** Both `PATCH /api/users/:id/role` and `DELETE /api/users/:id` count active `superadmin` accounts in SQLite and reject any change that would leave the panel with zero SuperAdmins (`HTTP 400: "Cannot demote/delete the last remaining SuperAdmin"`).
2. **Self-Deletion Lock:** `DELETE /api/users/:id` compares `targetUser.id === req.user.id` and refuses self-deletion (`HTTP 400: "You cannot delete your own account."`).
3. **Default Root (`admin`) UI Protection:** The inline Role dropdown and Delete button are disabled in `UsersView.jsx` for `username === 'admin'`.
4. **No FGAC Privilege Escalation to Users or Root Terminal:**
   - `userRouter.js` enforces `requireRole(['superadmin'])` with no module parameter, preventing any `custom` policy from reaching `/api/users/*`.
   - `/api/terminal/ws` strictly requires `user.role === 'superadmin'`, preventing `custom` users from opening a root PTY even if `modules.terminal` is toggled on in the UI Policy Builder.
5. **Zero Secret Leakage in List APIs:** `db.getAllUsers()` projects only safe metadata columns; `password_hash` and `totp_secret` are never included in `GET /api/users` responses. The TOTP secret and QR code are returned **once** in the `POST /api/users` response.
6. **Non-Fatal WireGuard Isolation:** If WireGuard is not installed or initialized on the host when `Generate WireGuard VPN Profile` is checked, user provisioning still succeeds and returns a clear `vpnError` message instead of corrupting the account state.
7. **Input Validation:** Usernames are strictly lowercased and matched against `^[a-z0-9_.-]+$` (`3–32` chars), passwords require at least `6` characters, and roles are validated against `VALID_ROLES`.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Create User` fails with HTTP `402` (`LICENSE_EXPIRED`)** | The 14-day trial or commercial license has expired, triggering `requireLicense('rbac')` on `POST /api/users` | Navigate to **License & Billing** (`Alt+L`) to activate or renew your license key. Existing users can still be viewed, edited, or deleted while expired |
| **`Custom` user switched from `Operator`/`Viewer` gets `403` on allowed modules** | `authMiddleware` only hydrates `granular_policies` from SQLite when `decoded.role === 'custom'` in the JWT payload; the user's older JWT still carries `role: 'operator'` or `'viewer'` | Have the user **Sign Out** and **Sign In** again to mint a new JWT with `role: 'custom'` |
| **`Custom` user with `Web Terminal` enabled still cannot open Terminal** | `/api/terminal/ws` hard-enforces `user.role === 'superadmin'` to protect host root shell access | Only `superadmin` accounts may use the host Root PTY Web Terminal. For container shell access, assign `operator` or use Docker Exec within permitted policies |
| **`Custom` user gets `403 Forbidden: Path outside allowed directory policy` in File Manager** | Either `allowed_directories` is empty, the path is outside configured prefixes, or the request contains `..` traversal | Click **`Edit Policy`** on the user in **Users & Roles**, add the exact absolute directory path under **File System Jail**, and click **`Save Live Policy`** |
| **User lost their 2FA Authenticator device or forgot their password** | `v1.16.7` does not expose an admin password/2FA reset button in `UsersView.jsx` | **Option A (Non-root user):** Delete the account in **Users & Roles** and recreate it with a fresh password and 2FA QR code. **Option B (Emergency root `admin` recovery via SSH):** Update `metrics.db` on the host using Node.js 22 (`node:sqlite` + `bcryptjs`) to reset `two_factor_enabled = 0` or update `password_hash`, then restart `nexuscontrol` |
| **User created successfully, but WireGuard VPN tab shows an error (`vpnError`)** | WireGuard (`wg0`) has not been initialized on the server yet, or `wg` binary is missing | Initialize the mesh server in **Zero Trust VPN** (`Alt+9`), then manually add a peer for the user from the Zero Trust VPN screen |
| **Deleted user's browser session still makes requests briefly** | NexusControl uses stateless HS256 JWTs (`24h` expiry); `authMiddleware` does not reject deleted IDs while the signature is unexpired | For immediate forced revocation, rotate `JWT_SECRET` in `/opt/NexusControl/backend/.env` and run `systemctl restart nexuscontrol` (invalidates all active panel sessions) |
