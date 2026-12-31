# System Settings, Self-Updater & VPS Stabilization

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` follows the locked 6-section structure verified 1-to-1 against the live source code in `/opt/NexusControl`. Every UI label, tab name, API/SSE endpoint, script path, checksum step, and audit event below is verified directly against `UpdatesView.jsx`, `OsUpdatesSection.jsx`, `VpsStabilizationCard.jsx`, `server.js`, `osUpdates.js`, `stabilizationEngine.js`, `update.sh`, and `scripts/stabilize-vps.sh`. All license keys, hostnames, and IP addresses shown are sanitized placeholders.

- **NexusControl Version:** `v1.16.10`
- **Route / Tab ID:** `updates` (Alias: `settings`; Sidebar Label: `System Updates`)
- **Keyboard Shortcut:** `Alt+U` (or Spotlight `Cmd/Ctrl + K` → `System Updates`, `OS System Packages`, `VPS Memory & OOM Stabilization`, `NexusControl Engine`)
- **Category:** `Maintenance` (`07-terminal-admin`)

---

## 1. Overview & Access Control

In NexusControl `v1.16.10`, the **`updates`** screen (also aliased as **`settings`**) is the centralized host maintenance, OS patching, VPS OOM stabilization, and OTA self-updater hub (`UpdatesView.jsx`). It organizes system operations into three sub-tabs:

1. **`OS System Packages`** — Combines the SuperAdmin-only **VPS Memory & OOM Stabilization** card (swapfile safety net, `OOMScoreAdjust=-500`, and `earlyoom` daemon tuning) with the cross-distro **Operating System Packages** scanner and live SSE upgrader (`apt-get` / `dnf`).
2. **`NexusControl Engine`** — Compares the installed version with the latest published release, renders the release notes and changelog, and triggers the detached 1-click **Self-Updater** (`update.sh`) with SHA-256 verification, pre-update snapshots, and automatic post-update health rollback.
3. **`License & Billing`** — Embeds `LicenseView.jsx` for Ed25519 license activation and machine migration (also directly accessible at `license` / `Alt+L`; see [License & Billing](./06-license-and-billing.md)).

> **Architecture Note (`v1.16.10`):** Personal appearance (Dark / Light / System theme) and self-service TOTP 2FA live in `TopHeader` (see [Navigation, Themes & Spotlight](../00-getting-started/02-navigation-and-spotlight.md) and [Installation, Login & Multi-Step Authentication](../00-getting-started/01-installation-and-auth.md)). Alerting channels (Discord, Telegram, SMTP) live in [Notifications & Alerts](./03-notifications-and-alerts.md) (`Alt+0`). Low-level daemon configuration (`PORT`, `JWT_SECRET`, `ALLOWED_IPS`, `LICENSE_KEY`, `LICENSE_SERVER_URL`, `ADMIN_PASSWORD`) is managed via `/opt/NexusControl/backend/.env` rather than a database `settings` table.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Apply OS security/package updates via live SSE, inspect & apply 1-click VPS OOM Stabilization, verify upstream NexusControl releases, and execute detached OTA panel upgrades with automatic rollback |
| **Allowed Roles (RBAC)** | Sidebar tab visible to `superadmin`, `operator`, and `viewer`. Individual mutating capabilities are strictly tiered (see Read vs. Write below) |
| **Granular Policy (FGAC)** | `GET /api/system/stabilization` and `POST /api/system/stabilization/apply` strictly enforce `requireRole(['superadmin'])` (no module override; blocked for `operator`, `viewer`, and `custom` with `403`, and the UI card hides cleanly). `POST /api/system/update` uses `requireRole(['superadmin'], 'overview')`; `GET /api/system/os-packages/upgrade` uses `requireRole(['superadmin', 'operator'], 'overview')` |
| **Read vs. Write Permissions** | **`superadmin`:** Full access (VPS Stabilization, OS Package Upgrades, 1-Click Panel Self-Update). **`operator`:** Can view versions/packages and run OS Package Upgrades; blocked (`403`) from Panel Self-Update and VPS Stabilization. **`viewer`:** Strictly read-only across versions, update logs, and pending OS packages; blocked (`403`) from all upgrades and stabilization |
| **License Tier & Behavior** | All `/api/system/updates`, `/api/system/update`, `/api/system/os-packages*`, and `/api/system/stabilization*` API routes are **ungated** by `requireLicense()`. Downloading a release does need an active license or trial: with neither, `POST /api/system/update` returns HTTP `409` with an explanation. If a saved license has expired, `update.sh` stops without changing anything and gives the reason in `/opt/NexusControl/update.log` |
| **OS Compatibility** | Cross-distro: **Debian/Ubuntu** (`apt-get`, `/etc/default/earlyoom`, `systemd`) and **AlmaLinux/Rocky/RHEL** (`dnf`, `/etc/sysconfig/earlyoom`, `systemd`). Non-systemd hosts fall back gracefully (`nohup` for `update.sh`; swap/sysctl still applied without `systemctl`) |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Top Header Banner & 3-Tab Switcher (`UpdatesView.jsx`)
- **Header Banner:** Emerald `ArrowUpCircle` icon, heading **`System Updates & Version Control`**, subtitle *"Checks for new NexusControl releases and shows what changed."*
- **Header Actions (Right):**
  - **`Update Now`** (prominent emerald button with `Sparkles` icon) — rendered conditionally when `updateData.updateAvailable === true`; opens the **`Confirm System Update`** modal.
  - **`Check for Updates`** (`Checking...` while spinning) — triggers a cache-busted `GET /api/system/updates?t=<timestamp>` refresh.
- **Section Selector Tabs:**
  1. **`OS System Packages`** *(default active tab)* — purple active accent.
  2. **`NexusControl Engine`** — emerald active accent, displays a pulsing emerald indicator dot when a panel update is available.
  3. **`License & Billing`** — sky active accent; renders `LicenseView`.

### 2.2 Tab 1A: VPS Memory & OOM Stabilization (`VpsStabilizationCard.jsx` — SuperAdmin Only)
Automatically hidden (`return null`) if `/api/system/stabilization` returns `401` or `403`.
- **Card Header:** Cyan/sky `ShieldCheck` icon, heading **`VPS Memory & OOM Stabilization`**, live aggregate pill:
  - **`Protected`** (emerald `CheckCircle2`) when swap is active, `OOMScoreAdjust <= -500` is active on the running PID, and `earlyoom` is active & tuned.
  - **`Action Recommended`** (amber `AlertTriangle`) if any of the 3 protections is missing or pending restart.
  - Action buttons: Refresh icon button and **`Apply Stabilization`** (changes to **`Re-Verify / Re-Apply`** once protected, or **`Applying...`** while running).
- **3 Live Protection Status Cards (`grid-cols-1 md:grid-cols-3`):**
  1. **`Swapfile (OOM Safety Net)`** — Shows `<total> GB Swap • <free> GB Free` and `vm.swappiness = <N>`, or `Not Configured`.
  2. **`NexusControl OOM Shield`** — Shows `OOMScoreAdjust=-500 (Active)`, `Drop-in Ready (Restart Pending)` (when drop-in file exists but daemon has not restarted yet), or `Unprotected (<score>)`.
  3. **`earlyoom Daemon`** — Shows `Active & Tuned` (*Protects sshd/dockerd/nginx; targets runaway node/vite/jest*), `Active (Default Policy)`, `Installed (Inactive)`, or `Not Installed / Inactive`.
- **Collapsible Verification Output:** Appears after clicking Apply as an expandable **`Stabilization Verification Output`** drawer containing the full stdout/stderr of `scripts/stabilize-vps.sh --no-restart`.

### 2.3 Tab 1B: Operating System Packages (`OsUpdatesSection.jsx`)
- **Header Banner:** Purple `Package` icon, heading **`Operating System Packages`**, detected package manager pill (**`APT`** or **`DNF`**), and **`Refresh Repository Index`** button (`?refresh=true`, runs `apt-get update -qq` or `dnf makecache --timer -q`).
- **Toolbar:** Live **`Filter packages...`** input (matches package name, candidate version, or repo), upgradable package counter, **`Upgrade Selected (<N>)`** purple CTA, and **`Upgrade All (<N>)`** emerald CTA.
- **Upgradable Packages Table (`overflow-x-auto max-h-[500px]`):** Sticky header with Select-All toggle (`CheckSquare`/`Square`), `Package Name`, `Current Version`, `New Version` (emerald arrow), `Source / Arch` badges, and per-row **`Upgrade`** action. When zero updates exist, renders **`Operating System is Fully Up to Date!`** with a **`Force Rescan Repositories`** button.
- **Live SSE Streaming Modal (`OS Upgrade Stream: <target>`):** Displays elapsed timer (`Running (<N>s)` → `Completed (<N>s)`), colorized live stdout/stderr (rose errors, amber warnings/unpacking, cyan setup, emerald completions, purple `Get:`), disabled close button until `[DONE]`, and **`Done & Refresh List`**.

### 2.4 Tab 2: NexusControl Engine (`UpdatesView.jsx`)
- **3 Status KPI Cards (`grid-cols-1 md:grid-cols-3`):**
  1. **`Current Version`** — Local SemVer from disk (`v1.16.10`) + `Host` badge.
  2. **`Latest Release`** — Latest published SemVer (`vX.Y.Z`) + `Official` badge, or `Not checked` when the release server could not be reached.
  3. **`Deployment Status`** — Emerald **`Up to Date`** card amber **`Update Available`** card (`v<current> → v<latest>`), or amber **`Could Not Check`** card.
- **`Automated Host Update Engine` Card:**
  - Shows **`One-Click Update Now`** (when an update is available) or **`Re-run Update Script`** (when already up to date, to reconcile dependencies/migrations), plus `CLI / Detached` pill.
  - Copyable SSH command box: `sudo /opt/NexusControl/update.sh` with **`Copy`** / **`Copied!`** feedback.
  - Amber **`Architectural Safety Guard`** callout explaining detached execution (`systemd-run --scope` + `unref()`).
- **`Release Notes & Changelog` Card:**
  - Shows notes for each newer release above the installed `CHANGELOG.md`, rendered safely via `marked` + `DOMPurify` inside a scrollable `max-h-[500px]` pane, with a **`v<latest> Ready`** pill (when newer).
- **`Confirm System Update` Modal & Full-Screen `Updating NexusControl...` Overlay:**
  - Confirmation modal summarizes the backup, verified download, dependency update, and daemon restart steps with **`Cancel`** and **`Proceed with Update`**.
  - Un-closeable live update overlay displays animated pulse ring, **`Current Phase`** progress bar (`20%` Securing State Backup → `40%` Pulling Code & Dependencies → `65%` Rebuilding Frontend & Migrations → `85%` Reconnecting to Daemon → `100%` Update Complete!), elapsed timer, and a live **`Live Build Stream (/opt/NexusControl/update.log)`** box polled every `1.5s`. Once the restarted daemon returns HTTP `200 OK` on the `3s` reconnection poll, the browser automatically executes `window.location.reload()` after `1.2s`.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Interactive Controls

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Check for Updates`** | Header Banner | Calls `GET /api/system/updates?t=<ts>` with `no-cache` headers. The panel reads the public release list at `${LICENSE_SERVER_URL}/v1/releases`, and says so if it can't be reached | `superadmin`, `operator`, `viewer` | Toast summary |
| **`Update Now`** / **`One-Click Update Now`** / **`Re-run Update Script`** | Header / Engine Tab | Opens **`Confirm System Update`** → triggers `POST /api/system/update`, starts `1.5s` log polling & `3s` reconnect polling | `superadmin` | Confirmation Modal; Audit: `SYSTEM_UPDATE_TRIGGERED` |
| **`Copy` (`sudo /opt/NexusControl/update.sh`)** | Engine Tab | Copies manual SSH update command to clipboard | Any permitted viewer | Toast |
| **`Apply Stabilization`** / **`Re-Verify / Re-Apply`** | OS Tab → Stabilization Card | Calls `POST /api/system/stabilization/apply` to execute `scripts/stabilize-vps.sh --no-restart` and re-reads live host status | `superadmin` (strict) | Expandable output + toast; Audit: `SYSTEM_STABILIZATION_APPLY` |
| **`Refresh Repository Index`** / **`Force Rescan Repositories`** | OS Tab → OS Packages | Calls `GET /api/system/os-packages?refresh=true` (`apt-get update` / `dnf makecache`) and refreshes upgradable list | `superadmin`, `operator`, `viewer` | Toast |
| **`Filter packages...` & Checkboxes** | OS Tab → OS Packages | Client-side search and package selection (`Select All` / individual) | `superadmin`, `operator`, `viewer` | None |
| **`Upgrade Selected (<N>)`** / **`Upgrade All (<N>)`** / Row **`Upgrade`** | OS Tab → OS Packages | Opens SSE stream `GET /api/system/os-packages/upgrade` and streams live `apt-get`/`dnf` output | `superadmin`, `operator` | Live SSE modal; Audit: `OS_PACKAGES_UPGRADE_INITIATED` |

### 3.2 Self-Updater Lifecycle Stages (`update.sh`)

When triggered via **`Proceed with Update`** (or `sudo /opt/NexusControl/update.sh [--force]`):

| Stage | Release Tarball Mode (license key or active trial) | Git Dev Fallback (no `LICENSE_KEY` & `.git` exists) |
| --- | --- | --- |
| **1. Isolation** | Spawned in independent transient scope `systemd-run --unit=nexuscontrol-updater --scope bash /opt/NexusControl/update.sh` (fallback: `nohup`) so restarting `nexuscontrol.service` never kills the updater | Same isolated scope |
| **2. Discovery & Checksum** | Fetches `GET ${LICENSE_SERVER_URL}/v1/releases/latest` using the server's license or active trial, exits early if version matches (unless `--force`), downloads tarball to `mktemp -d`, verifies **both** JSON `sha256` and `X-Checksum-SHA256` header via `sha256sum` **before** modifying `/opt/NexusControl` | Records `PREV_COMMIT` via `git rev-parse --short HEAD` |
| **3. Pre-Update Snapshot** | Always archives `/opt/NexusControl` (excluding `node_modules`, `.git`, `.uploads`, `.trash`, `appdata`) to `/opt/NexusControl_backups/nexus_preupdate_<YYYYMMDD_HHMMSS>.tar.gz` (`0700` dir) | Prompts interactively on TTY (defaults to `Y` when non-interactive) and writes same snapshot |
| **4. Code & Build** | Extracts tarball excluding `backend/.env` and `backend/metrics.db*`, runs `chmod 755` on `*.sh` / `scripts/*.sh` / `backend/cronWrapper.js`, runs `npm install --omit=dev` in `backend/`, **skips `vite build`** (uses pre-built `frontend/dist/`). Auto-rolls back immediately if `npm install` fails | Runs `git stash` + `git pull origin main --force`, `npm install --omit=dev` in `backend/`, and `npm install --include=dev && npm run build` in `frontend/` |
| **5. Migrations & Stabilization** | Ensures `iptables`, injects missing `PUBLIC_IP` & `SERVER_PUBLIC_IP` into `backend/.env`, migrates hardcoded `eth0` in `/etc/wireguard/wg0.conf` if present, runs `bash scripts/stabilize-vps.sh --no-restart` | Same migrations & stabilization |
| **6. Restart & Health Check** | Runs `systemctl daemon-reload && systemctl restart nexuscontrol`, then polls `/opt/NexusControl/health.sh` up to **10 times** (`1s` interval). On failure, **automatically restores** `BACKUP_FILE` (preserving `.env` & `metrics.db*`), reinstalls backend deps, restarts `nexuscontrol`, and re-checks health | Same restart & 10-retry health check; on failure prints exact `journalctl`, `git reset --hard`, and snapshot restore commands |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Run a 1-Click OTA NexusControl Update
1. Press `Alt+U` as a `superadmin` to open **System Updates** and click the **`NexusControl Engine`** tab (or click **`Update Now`** directly in the top header if already displayed).
2. Click **`Check for Updates`** to look for a newer version, and read the **Release Notes & Changelog**.
3. Click **`One-Click Update Now`** (or **`Update Now`**), review the steps inside **`Confirm System Update`**, and click **`Proceed with Update`**.
4. Keep the tab open while the **`Updating NexusControl...`** overlay streams `/opt/NexusControl/update.log` and advances through Backup → Pulling/Extracting → Dependencies/Migrations → Reconnecting.
5. **Verification:** Once `systemctl restart nexuscontrol` completes and the new daemon answers HTTP `200`, the page reloads automatically and **`Current Version`** displays the updated release with status **`Up to Date`**.

### Workflow 2: Enable VPS Memory & OOM Stabilization (1-Click Hardening)
1. Open **System Updates** (`Alt+U`) as a `superadmin` and remain on the default **`OS System Packages`** tab.
2. Locate the **`VPS Memory & OOM Stabilization`** card at the top and inspect the three live cards (**Swapfile**, **NexusControl OOM Shield**, **earlyoom Daemon**).
3. Click **`Apply Stabilization`**. The backend executes `scripts/stabilize-vps.sh --no-restart` (up to `120s` timeout) to create a `4 GB` (or `2 GB` if `6–11 GB` disk free) swapfile with `vm.swappiness=10`, install `/etc/systemd/system/nexuscontrol.service.d/oom-protect.conf` (`OOMScoreAdjust=-500`), and install + configure `earlyoom`.
4. Expand **`Stabilization Verification Output`** to verify all three `[1/3]`–`[3/3]` checks succeeded.
5. **Note on `Drop-in Ready (Restart Pending)`:** Because the UI triggers `--no-restart` so your active HTTP request isn't dropped, if **NexusControl OOM Shield** displays `Drop-in Ready (Restart Pending)`, restart the service once (`systemctl restart nexuscontrol` via Web Terminal `Alt+3`) so the live process inherits `OOMScoreAdjust=-500` and the header pill flips to **`Protected`**.

### Workflow 3: Apply Selected or Full OS Security Updates
1. On **System Updates** → **`OS System Packages`**, click **`Refresh Repository Index`** to sync `apt` or `dnf` metadata.
2. Use **`Filter packages...`** to locate specific packages (e.g., `openssl`, `nginx`, `docker-ce`) and check their rows—or skip filtering to upgrade everything.
3. Click **`Upgrade Selected (<N>)`** or **`Upgrade All (<N>)`**.
4. Watch the live **`OS Upgrade Stream`** modal until the badge reads **`Completed (<N>s)`**, then click **`Done & Refresh List`**.
5. **Verification:** Upgraded packages disappear from the list, and `OS_PACKAGES_UPGRADE_INITIATED` is recorded in the **Audit Log** (`Alt+6`).

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST & SSE Endpoints

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/system/updates` | `authMiddleware` | On mount, manual refresh, and every `3s` during OTA reconnect | Reads the local `package.json` and `CHANGELOG.md`, fetches `${LICENSE_SERVER_URL}/v1/releases` (`6s` timeout), returns `{ localVersion, currentVersion, latestVersion, updateAvailable, checkFailed, changelog }` |
| `POST` | `/api/system/update` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | On `Proceed with Update` | Logs `SYSTEM_UPDATE_TRIGGERED` and spawns `/opt/NexusControl/update.sh` detached inside `nexuscontrol-updater.scope` (fallback `nohup`). Returns `409` when there is no active trial, saved license key or Git checkout |
| `GET` | `/api/system/update-log` | `authMiddleware` | Every `1.5s` during OTA overlay | Reads the last `100` lines of `/opt/NexusControl/update.log` (`{ log, lines, totalLines }`) |
| `GET` | `/api/system/os-packages` | `authMiddleware` | On mount / `Refresh Repository Index` | Runs `apt-get -s upgrade` (optional `apt-get update -qq`) or `dnf check-update -q` (optional `dnf makecache --timer -q`); returns `{ success, manager, count, packages }` |
| `GET` (SSE) | `/api/system/os-packages/upgrade` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'overview')` | Server-Sent Events | Streams `apt-get upgrade -y` / `--only-upgrade install` (with `--force-confdef --force-confold`) or `dnf upgrade -y`; sends `[DONE]` on exit; logs `OS_PACKAGES_UPGRADE_INITIATED` |
| `GET` | `/api/system/stabilization` | `authMiddleware` + `requireRole(['superadmin'])` | On mount / card Refresh | Inspects `/proc/meminfo`, `/proc/sys/vm/swappiness`, `/proc/<pid>/oom_score_adj`, `/etc/systemd/system/nexuscontrol.service.d/oom-protect.conf`, `systemctl is-active earlyoom`, and `/etc/default/earlyoom` or `/etc/sysconfig/earlyoom` |
| `POST` | `/api/system/stabilization/apply` | `authMiddleware` + `requireRole(['superadmin'])` | On `Apply Stabilization` | Enforces `applyInFlight` lock (`409 Conflict` if concurrent), runs `execFile('bash', ['/opt/NexusControl/scripts/stabilize-vps.sh', '--no-restart'])` (`120s` timeout), logs `SYSTEM_STABILIZATION_APPLY`, returns `{ ok, exitCode, output, status }` |

### 5.2 Configuration Files, Release Manifest & Audit Events

- **Panel Runtime Config (`/opt/NexusControl/backend/.env`):** Stores `LICENSE_KEY`, `LICENSE_SERVER_URL` (default `https://license.nexusctl.com`), `PUBLIC_IP`, `SERVER_PUBLIC_IP`, `PORT`, `JWT_SECRET`, `ALLOWED_IPS`. Strictly excluded from `update.sh` tarball extraction and rollback restoration so secrets and databases (`backend/metrics.db*`) are never overwritten.
- **Commercial Release Manifest (`GET ${LICENSE_SERVER_URL}/v1/releases/latest`):** Requires an active license or trial; returns JSON `{ version, sha256, downloadUrl? }`. Artifact downloads default to `${LICENSE_SERVER_URL}/v1/releases/download/${REMOTE_VERSION}` and are cross-checked against both JSON `sha256` and HTTP header `X-Checksum-SHA256`.
- **Managed Host Files Created by VPS Stabilization (`scripts/stabilize-vps.sh`):**
  - `/swapfile` (`chmod 600`, `4 GB` if `>= 12 GB` free or `2 GB` if `6–11 GB` free) + `/etc/fstab` entry (`/swapfile none swap sw 0 0`)
  - `/etc/sysctl.d/99-nexuscontrol-swap.conf` (`vm.swappiness=10`)
  - `/etc/systemd/system/nexuscontrol.service.d/oom-protect.conf` (`[Service]\nOOMScoreAdjust=-500`)
  - `/etc/default/earlyoom` (Debian/Ubuntu) or `/etc/sysconfig/earlyoom` (AlmaLinux/RHEL): `EARLYOOM_ARGS="-r 3600 -m 5,2 -s 20,10 --avoid '(^|/)(systemd|sshd|dockerd|containerd|nginx|mariadbd|postgres)$' --prefer '(^|/)(node|npm|jest|vite|esbuild|tsserver)$'"`
- **Log & Snapshot Paths:**
  - Live self-updater log: `/opt/NexusControl/update.log`
  - Pre-update snapshots: `/opt/NexusControl_backups/nexus_preupdate_<YYYYMMDD_HHMMSS>.tar.gz` (`chmod 0700` directory)
- **Audit Log Events (SHA-256 Hash-Chained Ledger):**
  - `SYSTEM_UPDATE_TRIGGERED` — Recorded on `POST /api/system/update`
  - `OS_PACKAGES_UPGRADE_INITIATED` — Recorded on `GET /api/system/os-packages/upgrade`
  - `SYSTEM_STABILIZATION_APPLY` — Recorded on `POST /api/system/stabilization/apply` with `{ ok, exitCode, allProtected }`

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails

1. **Independent Transient `systemd` Scope (`nexuscontrol-updater.scope`):** Spawning `update.sh` outside `nexuscontrol.service`'s cgroup guarantees that `systemctl restart nexuscontrol` never terminates the running updater mid-flight.
2. **Pre-Extraction Dual SHA-256 Verification:** In release tarball mode, `update.sh` verifies both the release manifest `sha256` and the `X-Checksum-SHA256` HTTP header inside a temporary directory before modifying a single file in `/opt/NexusControl`.
3. **Secret & Database Preservation + Automatic Rollback:** Tarball extraction and rollback strictly exclude `backend/.env` and `backend/metrics.db*`. If backend `npm install` or the 10-attempt post-update `/opt/NexusControl/health.sh` verification fails, `update.sh` automatically restores the pre-update snapshot and restarts `nexuscontrol`.
4. **Non-Interactive OS Config Safety:** Debian/Ubuntu upgrades pass `-o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold` and `DEBIAN_FRONTEND=noninteractive` so customized `/etc/nginx` or service configs are never overwritten or stalled by interactive `dpkg` prompts. All package names are allowlist-validated against `SAFE_PKG_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9.\-+_:]*$/`.
5. **Stabilization Concurrency Lock & Container Safety:** `stabilizationEngine.js` blocks overlapping apply runs with HTTP `409 Conflict`, checks free disk space before creating swap, never duplicates `/etc/fstab` entries, and gracefully skips swap if `swapon` fails on LXC/OpenVZ containers.
6. **Sanitized Changelog Rendering:** Release notes and `CHANGELOG.md` HTML are sanitized via `DOMPurify.sanitize()` before rendering.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Updating NexusControl...` overlay stays stuck on `Reconnecting to Daemon...` past 2 minutes** | The update exited early (e.g., checksum mismatch, ended trial or license, or health check triggered rollback), or Nginx/browser cached an old asset | Inspect `/opt/NexusControl/update.log` and `journalctl -u nexuscontrol -n 50 --no-pager` via SSH, verify `/opt/NexusControl/health.sh`, and perform a hard refresh (`Ctrl+Shift+R` / `Cmd+Shift+R`) in the browser |
| **`update.sh` stops with `The 14-day trial for this server has ended`, or the panel says `Your trial has ended`** | The trial is over and no license key is set. Nothing was changed, and the panel keeps running | Activate your license key under **License & Billing** (`Alt+L`) or set `LICENSE_KEY="<YOUR_LICENSE_KEY>"` in `/opt/NexusControl/backend/.env`, then re-run `sudo /opt/NexusControl/update.sh` |
| **`Deployment Status` shows `Could Not Check`** | The panel could not read the release list from `LICENSE_SERVER_URL` | Check outbound HTTPS as described in the next row, then click **`Check for Updates`** |
| **Updater cannot reach release server (`curl` TLS / `ECONNREFUSED` / timeout)** | Outbound HTTPS (`443`) firewall block, DNS outage, or custom `LICENSE_SERVER_URL` typo in `backend/.env` | Verify DNS and HTTPS connectivity via SSH (`curl -I https://license.nexusctl.com/health` or your configured `LICENSE_SERVER_URL`), ensure outbound TCP `443` is allowed, and retry |
| **`VPS Memory & OOM Stabilization` card is not visible on the `OS System Packages` tab** | You are signed in as `operator`, `viewer`, or `custom` (`GET /api/system/stabilization` returns `403` and the card intentionally hides itself) | Sign in as a `superadmin` account to view or apply VPS OOM Stabilization |
| **`NexusControl OOM Shield` shows `Drop-in Ready (Restart Pending)` after clicking `Apply Stabilization`** | The UI invokes `stabilize-vps.sh --no-restart` so the active API response is not interrupted by a daemon restart | Run `systemctl restart nexuscontrol` once via **Web Terminal** (`Alt+3`) or SSH, then click Refresh on the card to confirm `OOMScoreAdjust=-500 (Active)` |
| **`Apply Stabilization` returns HTTP `409 Conflict`** | Another stabilization run is currently in flight (`applyInFlight === true`) | Wait for the current `scripts/stabilize-vps.sh` run (up to `120s`) to complete, then click Refresh |
| **`Swapfile` remains `Not Configured` after `Apply Stabilization`** | Host has `< 6 GB` free disk space on `/`, or runs inside an unprivileged LXC/OpenVZ container that disallows `swapon` | Check **Stabilization Verification Output** for the exact warning; free up disk space if `< 6 GB`, or manage swap on the hypervisor host if running inside LXC/OpenVZ |
| **Browser shows stale UI or missing icons right after a successful OTA update** | Browser cached previous hashed Vite JS/CSS chunks | Perform a hard reload (`Ctrl+Shift+R` on Linux/Windows, `Cmd+Shift+R` on macOS) |
