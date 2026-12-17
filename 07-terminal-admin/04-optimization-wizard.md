# Optimization Wizard (Heuristic Audit & Deep Purge)

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` follows the locked 6-section structure verified 1-to-1 against the live source code in `/opt/NexusControl`. Every UI label, heuristic classification, package list, API/SSE endpoint, and OS command below is verified directly against `backend/wizardEngine.js`, `backend/server.js`, and `frontend/src/components/wizard/SystemWizard.jsx`.

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `wizard` (Alias: `optimizer`)
- **Keyboard Shortcut:** `Alt+W` (or Spotlight `Cmd/Ctrl + K` → `Optimization Wizard`)
- **Category:** `Maintenance` (`07-terminal-admin`)

---

## 1. Overview & Access Control

The **System Optimization Wizard** (`SystemWizard.jsx` + `backend/wizardEngine.js`) is an automated **service footprint analyzer, dormant daemon detector, and zero-residue deep purge cleaner**. On load, it scans the host for **13 major server software stacks** (web servers, runtimes, databases, caches, container engines, and local mail daemons), probes `systemd` to classify each installed tool as **`KEEP`**, **`REVIEW`**, or **`PURGE`**, detects orphaned OS dependencies (`apt-get -s autoremove` / `dnf repoquery --unneeded`), and executes live, SSE-streamed package purges.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Detect installed vs. dormant server software, flag conflicting web/mail daemons (e.g., dormant Apache alongside active Nginx), identify orphaned OS libraries, and perform live-streamed zero-residue deep purges |
| **Allowed Roles (RBAC)** | **`superadmin`** in the UI sidebar (`navigation.js` restricts `wizard` to `['superadmin']`). Deep purge endpoints (`GET`/`POST /api/system/wizard/purge`) reject `operator` and `viewer` with HTTP `403 Forbidden` |
| **Granular Policy (FGAC)** | Hidden from the sidebar for `custom` users. *Backend note:* `GET /api/system/wizard/scan` is read-only behind `authMiddleware`; purge endpoints use `auth.requireRole(['superadmin'], 'overview')` |
| **Read vs. Write Permissions** | `superadmin` can both scan and run root package purges. `operator` and `viewer` cannot access the screen or invoke purge endpoints (`403`) |
| **License Tier & Behavior** | **Ungated** in `v1.16.7` — no `requireLicense()` middleware is enforced on `/api/system/wizard/*` |
| **OS Compatibility** | Cross-distro via `detectPackageManager()` (`backend/osUpdates.js`): **Debian/Ubuntu** (`apt-get -s autoremove`, `apt-get purge --auto-remove -y`, `apt-get autoremove --purge -y`) and **AlmaLinux/RHEL** (`dnf repoquery --unneeded -q`, `dnf remove -y`, `dnf autoremove -y`). Service status detection uses `systemctl is-active` |

---

## 2. Interface Layout (Section-by-Section)

The screen renders inside a centered workspace (`max-w-7xl mx-auto space-y-6 pb-20`) with full Precision Infrastructure Light/Dark Mode parity.

### 2.1 Top Header Banner
- **Title & Badge:** Amber gradient `Wand2` icon, heading **`System Optimization Wizard`**, amber monospace pill **`HEURISTIC ENGINE`**, and subtitle *"Automated service footprint analyzer, dormant daemon detector, and zero-residue deep purge cleaner."*
- **Action Button (Right):** **`Rescan System`** (switches to **`Scanning...`** with a spinning `RefreshCw` icon; disabled while a scan or deep purge is in flight).

### 2.2 Step 1 — Scanning Radar Animation & Error State
- **Active Scan View:** Centered card with concentric pulsing/pinging amber radar rings, animated `Wand2` icon, heading **`Analyzing Server Software Footprint...`**, and monospace status *"Probing active systemd daemons, dormant binaries, and orphaned dependency trees..."*
- **Error Banner (Conditional):** If `GET /api/system/wizard/scan` fails, displays a rose **`Analysis Interrupted`** banner with the error text and a **`Retry Heuristic Scan`** link button.

### 2.3 Step 2 — Assessment Summary & Orphaned Dependencies Banner
Once scanning completes, the report renders:
- **4 KPI Summary Cards (`grid-cols-2 md:grid-cols-4 gap-4`):**
  1. **`Total Detected Tools`** (neutral zinc) — count of the 13 major tools found installed on the host.
  2. **`Active & Essential`** (emerald) — count of running daemons classified as **`KEEP`**.
  3. **`Purge Recommended`** (rose) — count of dormant/conflicting tools classified as **`PURGE`**.
  4. **`Orphaned Leftovers`** (purple) — count of unneeded OS dependencies plus estimated reclaimable disk space (e.g., `(48.2 MB)`).
- **Orphaned Leftovers Notification Banner (Conditional when `orphanedCount > 0`):**
  - Purple callout box showing `<N> Orphaned System Dependencies Detected` and estimated reclaimable storage.
  - Right-aligned **`Include in Deep Purge`** checkbox (`purgeOrphaned`, automatically pre-checked when orphans exist).

### 2.4 Step 3 — Filter Tabs, Interactive Tool Cards & Sticky Purge Bar
- **Filter Tabs Bar:**
  - **`Action Recommended (<purgeCount + reviewCount>)`** *(default active tab)* — shows only **`PURGE`** and **`REVIEW`** items.
  - **`Active & Running (<keepCount>)`** — shows only **`KEEP`** active daemons.
  - **`All Tools (<tools.length>)`** — shows all detected tools.
  - Right-aligned counter: `Showing <N> tool(s)`.
- **2-Column Interactive Tool Cards Grid (`grid-cols-1 md:grid-cols-2 gap-4`):**
  Each card displays:
  - Category icon (`Globe` Web Server, `Database`, `Box` Containers, `Mail` Mail Server, `Layers` Cache, `Server` Runtime), tool name, and category tag.
  - Live daemon state pill: pulsing emerald **`Active Daemon (<serviceName>)`** or zinc **`Inactive / Stopped`**.
  - Top-right recommendation badge & selection control:
    - **`KEEP`** (emerald `ShieldCheck` badge — **locked; no checkbox and not clickable**).
    - **`PURGE`** (rose `Flame` badge + checkbox — **auto-selected** after every scan).
    - **`REVIEW`** (amber `AlertTriangle` badge + checkbox — **unchecked by default**; requires explicit opt-in).
  - **`Analysis:`** callout box displaying the exact heuristic reason generated by `wizardEngine.js`.
  - **`Packages to purge:`** monospace pill list (rendered on non-`KEEP` cards) showing the exact OS packages that will be removed if selected.
- **Sticky Decision & Execution Action Bar (`sticky bottom-6`):**
  - Displays `<N> Tool(s) Selected for Deep Purge`, optional purple **`+ Autoremove Leftovers`** badge, **`Clear Selection`** button, and red gradient **`Execute Deep Purge`** CTA (disabled when zero tools are selected and `Include in Deep Purge` is unchecked).

### 2.5 Confirmation Modal & Step 4 — Deep Purge Execution Stream Modal
1. **`Confirm Deep Purge` Modal:**
   - Summarizes every selected tool (`<Name> (Purge config & binaries)`) and optional `OS Dependency Autoremove`.
   - Displays amber warning: `⚠️ All configuration files for these tools will be removed.`
   - Actions: **`Cancel`** and **`Confirm & Purge`**.
2. **`Deep Purge Execution Stream` Modal (Real-Time SSE Terminal):**
   - Header displays macOS-style dots, `Terminal` icon, live elapsed timer pill (**`Purging (<N>s)`** rose spinner → **`Purge Finished (<N>s)`** emerald checkmark), and close `X` button (disabled while purging).
   - Auto-scrolling monospace log viewer (`max-h-[480px]`) streaming live `stdout`/`stderr` from `apt-get` or `dnf` with severity-based line highlighting (rose for errors/`Removing`, amber for `WARNING`/`Purging configuration`, emerald for `completed`/`freed`/`✅`, purple for `Spawning`/`Wizard`).
   - Footer status dot (`Streaming live stdout/stderr via SSE` → `Purge process terminated`) and emerald **`Done & Rescan System`** button upon `[DONE]`, which closes the modal and automatically re-runs `GET /api/system/wizard/scan`.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Interactive Controls

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Rescan System`** / **`Retry Heuristic Scan`** | Header / Error Banner | Re-runs `GET /api/system/wizard/scan` and resets tool pre-selections based on fresh heuristics | `superadmin` | Toast (`info` / `error`) |
| **`Include in Deep Purge`** | Orphaned Banner | Toggles `autoremove=true` for orphaned OS dependency cleanup | `superadmin` | Reflected in sticky bar |
| **Filter Tabs (`Action Recommended`, `Active & Running`, `All Tools`)** | Above Cards Grid | Filters rendered tool cards client-side by recommendation category | `superadmin` | None |
| **Tool Card / Checkbox** | Non-`KEEP` Tool Cards | Toggles a `PURGE` or `REVIEW` tool ID in `selectedTools` (`KEEP` cards are locked) | `superadmin` | None |
| **`Clear Selection`** | Sticky Action Bar | Empties `selectedTools` (does not uncheck `Include in Deep Purge`) | `superadmin` | None |
| **`Execute Deep Purge` → `Confirm & Purge`** | Sticky Bar → Confirm Modal | Opens SSE stream to `/api/system/wizard/purge` and runs live `apt-get` / `dnf` purge | `superadmin` | Modal confirmation; Audit: `SYSTEM_WIZARD_DEEP_PURGE` |
| **`Done & Rescan System`** | SSE Stream Modal Footer | Closes `EventSource`, dismisses terminal modal, and triggers a fresh system scan | `superadmin` | None |

### 3.2 Complete Heuristic Registry (`MAJOR_TOOLS` — 13 Monitored Stacks)

Every tool is detected by checking known binary paths (`/usr/sbin/*`, `/usr/bin/*`, `/bin/*`, `/usr/lib/postgresql`) and probed via `systemctl is-active <service>`. **Any active daemon is automatically classified `KEEP` and locked from purging.**

| Tool ID | Display Name | Category | Services Probed | Classification When Inactive | Packages Removed on Purge |
| --- | --- | --- | --- | --- | --- |
| `apache` | Apache HTTP Server | Web Server | `apache2`, `httpd` | **`PURGE`** (`high` — flags Nginx conflict if Nginx is active) | `apache2`, `apache2-bin`, `apache2-utils`, `apache2-data`, `httpd` |
| `nginx` | Nginx Web Server | Web Server | `nginx` | **`REVIEW`** (`low`) | `nginx`, `nginx-common`, `nginx-core` |
| `caddy` | Caddy Web Server | Web Server | `caddy` | **`PURGE`** (`high`) | `caddy` |
| `lighttpd` | Lighttpd Web Server | Web Server | `lighttpd` | **`PURGE`** (`high`) | `lighttpd` |
| `postfix` | Postfix Mail Daemon | Mail Server | `postfix` | **`PURGE`** (`medium` — NexusControl uses direct SMTP) | `postfix` |
| `exim4` | Exim4 Mail Transfer Agent | Mail Server | `exim4` | **`PURGE`** (`medium`) | `exim4`, `exim4-base`, `exim4-daemon-light`, `exim4-config` |
| `mysql` | MySQL / MariaDB Engine | Database | `mysql`, `mariadb`, `mysqld` | **`REVIEW`** (`medium` — warns about leftover databases) | `mysql-server`, `mariadb-server`, `mysql-client`, `mariadb-client` |
| `postgresql` | PostgreSQL Database | Database | `postgresql` | **`REVIEW`** (`medium`) | `postgresql`, `postgresql-client` |
| `mongodb` | MongoDB Document Database | Database | `mongod`, `mongodb` | **`REVIEW`** (`medium`) | `mongodb-org`, `mongodb` |
| `docker` | Docker Engine & Runtime | Containers | `docker` | **`REVIEW`** (`medium`) | `docker.io`, `docker-ce`, `containerd` |
| `redis` | Redis In-Memory Cache | Cache & Store | `redis`, `redis-server` | **`REVIEW`** (`low`) | `redis`, `redis-server`, `redis-tools` |
| `memcached` | Memcached Daemon | Cache | `memcached` | **`REVIEW`** (`low`) | `memcached` |
| `php` | PHP FastCGI Engine | Runtime | `php8.1-fpm`, `php8.2-fpm`, `php8.3-fpm`, `php-fpm` | **`REVIEW`** (`low`) | `php`, `php-fpm`, `php-common` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Purge Dormant Default VPS Bloat (e.g., Apache & Exim4) After Initial Setup
1. Press `Alt+W` (or open Spotlight `Cmd/Ctrl + K` → **`Optimization Wizard`**) as a `superadmin`.
2. Wait for the radar scan (**`Analyzing Server Software Footprint...`**) to finish.
3. On the default **`Action Recommended`** tab, verify that dormant conflicting services (such as **`Apache HTTP Server`** or **`Exim4 Mail Transfer Agent`**) are marked **`PURGE`** and pre-checked, while active **`Nginx Web Server`** is protected under **`Active & Running`** as **`KEEP`**.
4. Review the **`Packages to purge:`** tags on each checked card to ensure no intentionally stopped tool is selected.
5. Click **`Execute Deep Purge`** in the sticky bottom bar, review the list inside **`Confirm Deep Purge`**, and click **`Confirm & Purge`**.
6. Watch the live **`Deep Purge Execution Stream`** output until the badge turns emerald (**`Purge Finished (<N>s)`**), then click **`Done & Rescan System`**.
7. **Verification:** The rescanned report shows `Purge Recommended: 0` and the purged tools no longer appear under **`All Tools`**.

### Workflow 2: Reclaim Disk Space from Orphaned OS Libraries Only
1. Open **Optimization Wizard** (`Alt+W`) and wait for the scan to complete.
2. If any dormant tools were pre-selected, click **`Clear Selection`** in the sticky bottom bar so `0 Tool(s) Selected for Deep Purge` is shown.
3. Verify the purple **Orphaned System Dependencies** banner appears and **`Include in Deep Purge`** is checked (the sticky bar displays **`+ Autoremove Leftovers`**).
4. Click **`Execute Deep Purge`** → **`Confirm & Purge`**.
5. **Verification:** The backend runs `apt-get autoremove --purge -y` (Debian/Ubuntu) or `dnf autoremove -y` (AlmaLinux/RHEL) without removing any of the 13 major tools. Click **`Done & Rescan System`** and verify **`Orphaned Leftovers`** drops to `0`.

### Workflow 3: Safely Opt Into Purging a Stopped `REVIEW` Database Engine
1. Before purging a dormant **`REVIEW`** database (`MySQL / MariaDB`, `PostgreSQL`, or `MongoDB`), verify you have no unbacked-up data files in `/var/lib/mysql`, `/var/lib/postgresql`, or `/var/lib/mongodb` (or take a snapshot in **Backups & Cloud Sync** `Alt+7`).
2. In **Optimization Wizard**, click the **`REVIEW`** card (or its checkbox) to opt it into `selectedTools`.
3. Click **`Execute Deep Purge`** → **`Confirm & Purge`**, wait for `[DONE]`, and click **`Done & Rescan System`**.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST & SSE Endpoints

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/system/wizard/scan` | `authMiddleware` | On mount / `Rescan System` | Runs `wizardEngine.scanMajorTools()` and `wizardEngine.scanOrphanedPackages()` concurrently via `Promise.all()`; returns `{ success, tools, orphaned, summary }` |
| `GET` (SSE) | `/api/system/wizard/purge` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | Server-Sent Events (`text/event-stream`) | Primary UI endpoint used by `EventSource` (`?token=<JWT>&tools=apache,exim4&autoremove=true`); streams line-by-line `data: <line>\n\n` output and terminates with `data: [DONE]\n\n` |
| `POST` (SSE) | `/api/system/wizard/purge` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | Server-Sent Events (`text/event-stream`) | Programmatic equivalent accepting JSON body `{ tools: string[], packages: string[], autoremove: boolean }` |

### 5.2 Data Storage, OS Commands & Audit Events

- **SQLite Storage:** Stateless — the Optimization Wizard does **not** store scan snapshots in SQLite; every scan inspects the live host filesystem, `systemd`, and OS package manager state on demand.
- **Linux CLI Commands Executed (Strictly `execFile` / `spawn`, Zero Shell Interpolation):**
  - **Service State Check:** `systemctl is-active <serviceName>` (`2.5s` timeout per unit).
  - **Orphaned Package Dry-Run Scan:**
    - Debian/Ubuntu: `apt-get -s autoremove` (`DEBIAN_FRONTEND=noninteractive`, `20s` timeout).
    - AlmaLinux/RHEL: `dnf repoquery --unneeded -q` (`25s` timeout).
  - **Deep Purge Execution (`DEBIAN_FRONTEND=noninteractive`, `CI=true`):**
    - Debian/Ubuntu with selected tools/packages: `apt-get purge --auto-remove -y <pkg1> <pkg2> ...`
    - Debian/Ubuntu with `autoremove=true` only: `apt-get autoremove --purge -y`
    - AlmaLinux/RHEL with selected tools/packages: `dnf remove -y <pkg1> <pkg2> ...` (followed automatically by `dnf autoremove -y` when `autoremove=true` and exit code is `0`)
    - AlmaLinux/RHEL with `autoremove=true` only: `dnf autoremove -y`
- **Audit Log Event (SHA-256 Hash-Chained Ledger):**
  - `SYSTEM_WIZARD_DEEP_PURGE` — Appended immediately before `streamDeepPurge()` spawns the OS package manager.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails

1. **Active Daemon Lock (`KEEP`):** Any monitored service reporting `systemctl is-active` === `active` (including primary `nginx`, active `docker`, or running databases) is classified **`KEEP`**, rendered without a selection checkbox, and cannot be toggled in `SystemWizard.jsx`.
2. **Conservative `REVIEW` Opt-In for Databases & Runtimes:** Inactive databases (`mysql`, `postgresql`, `mongodb`), caches (`redis`, `memcached`), `docker`, and `php` are never auto-selected for removal (`REVIEW` starts unchecked) to prevent accidental deletion of stopped stateful services.
3. **Strict Package Allowlist (`SAFE_PKG_REGEX`):** Every resolved package name is validated against `/^[a-zA-Z0-9][a-zA-Z0-9.\-+_:]*$/` and passed via `spawn(cmd, args)` argument arrays—eliminating command injection even on direct `POST /api/system/wizard/purge` API calls.
4. **Non-Interactive Execution:** Sets `DEBIAN_FRONTEND=noninteractive` and `CI=true` so `dpkg`/`apt-get` prompts never hang the backend worker waiting for stdin.
5. **Client Disconnect Termination:** Attaches `req.on('close', ...)` on the SSE stream to send `SIGTERM` to the spawned `apt-get`/`dnf` child process if the browser tab is forcibly closed mid-stream.
6. **Mandatory Confirmation Modal:** Executing a purge requires explicit click-through confirmation listing every targeted tool and warning that configuration files will be removed.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **Purge fails with `Could not get lock /var/lib/dpkg/lock-frontend`** | Another `apt-get` / `unattended-upgrades` process or **System Updates** run is currently holding the dpkg lock | Wait 30–60 seconds for background OS package updates to finish, then click **`Done & Rescan System`** and retry the purge |
| **Tool still shows as installed after purge** | On some distros, a binary was installed manually outside `apt`/`dnf` (e.g., `/usr/bin/caddy` static binary or Snap package) or a different distro package name provides the binary | Inspect which package owns the binary via **Web Terminal** (`Alt+3`) using `dpkg -S /usr/sbin/<bin>` or `rpm -qf /usr/sbin/<bin>` and remove the remaining binary/package manually if unused |
| **`Orphaned Leftovers` reports `0` on AlmaLinux/RHEL even when unused packages exist** | `dnf-plugins-core` (`dnf repoquery`) is missing or timed out (`25s` limit) | Run `dnf install -y dnf-plugins-core` via **Web Terminal** (`Alt+3`) or run `dnf autoremove` manually, then click **`Rescan System`** |
| **`Execute Deep Purge` button is disabled** | Zero tools are selected **and** `Include in Deep Purge` is unchecked (or `0` orphaned packages were detected) | Select at least one `PURGE`/`REVIEW` tool card or enable **`Include in Deep Purge`** when orphaned dependencies are present |
| **SSE terminal stops with `ERROR: Unsupported OS package manager.`** | Host has neither `apt-get` nor `dnf` detected by `osUpdates.detectPackageManager()` | Verify you are running on a supported Debian/Ubuntu (`apt-get`) or AlmaLinux/Rocky/RHEL (`dnf`) distribution |
| **Tool I intentionally stopped (e.g., PostgreSQL) appears under `Action Recommended`** | The heuristic engine classifies any installed binary whose systemd unit is inactive as `REVIEW` | Leave the **`REVIEW`** card unchecked—only **`PURGE`** tools are auto-selected, and `REVIEW` cards will never be touched unless you explicitly check them |
