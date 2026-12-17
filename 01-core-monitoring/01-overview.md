# Overview Screen (Live Telemetry, Processes, Services, Security & Journal)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `overview` (Alias: `telemetry`)
- **Keyboard Shortcut:** `Alt + 1` or `Ctrl + 1` (also accessible via **Spotlight `Cmd/Ctrl + K`**: *"Overview"*, *"Live Telemetry & Gauges"*, *"Processes & Systemd Services"*, *"System Logs (Journal Streamer)"*)
- **Category:** `01-core-monitoring`

---

## 1. Overview & Access Control

The **Overview** screen is the default landing dashboard of NexusControl. It provides real-time, 1.5-second Linux host telemetry streamed over Server-Sent Events (SSE), 30-day SQLite-backed historical trend charts, live process signaling, cross-distro systemd service supervision, read-only network/firewall/SSH security posture visibility, and a centralized `journalctl` log streamer—all on a single responsive screen.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Real-time host health monitoring, capacity analysis, process/daemon intervention, network & SSH security inspection, and live systemd journal tailing |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, and `custom` |
| **Granular Policy (FGAC)** | For `custom` users, requires `granular_policies.modules.overview === true` |
| **Read vs. Write Permissions** | **Read** (telemetry stream, profile, history, process list, service status, security posture, journal logs): all authenticated roles with Overview access.<br>**Write** (`TERM`/`KILL` process signals and `Start`/`Stop`/`Restart` systemd services): strictly `superadmin` and `operator` (or `custom` users granted `overview` module permission). `viewer` receives HTTP `403 Forbidden`. |
| **License Tier & Behavior** | **Ungated across all states** (`trial_active`, `pro`, `agency`, `enterprise`, `grace_period`, and `expired`). Core host observability and emergency process/service controls remain accessible even if a license expires. |
| **OS Compatibility** | **Debian / Ubuntu** (`ufw`, `ssh`, `cron`, `redis-server`) and **AlmaLinux / RHEL / Rocky** (`firewalld`, `sshd`, `crond`, `redis`). On non-systemd hosts (e.g., containers or Alpine), the Service Supervisor gracefully displays a `Systemd Supervisor Unavailable` notice (HTTP `501`) and the Journal Streamer returns empty logs without crashing. |

---

## 2. Interface Layout (Section-by-Section)

The Overview screen renders inside the main responsive container (`max-w-7xl`) directly below the global **Top Header** (which itself displays live mini `CPU %` / `RAM %` chips, stream status pill, role badge, license banner if applicable, and the optional Two-Factor Authentication onboarding banner).

From top to bottom, the Overview screen is organized into **six distinct sections**:

### 2.1 Host Profile & Hardware Hero Card (`HeaderProfile`)
A full-width card summarizing host identity, health status, quick session controls, and static hardware specifications.

- **Top Identity Row:**
  - **Title & Hostname Chip:** `NexusControl` followed by the host's live hostname (e.g., `prod-eu-01.example.com`).
  - **Version Pill:** Clickable badge (`v1.16.7`) with an emerald dot; clicking jumps directly to the **System Updates** (`updates`) screen.
  - **Live Stream Pill:** Shows `Live` with a pulsing emerald indicator when SSE (`/api/stream`) is connected, or `Connecting` in amber during reconnection/fallback polling.
  - **OS & Kernel Line:** Distribution icon (`OsBadge`), OS pretty name (e.g., `Ubuntu 24.04.1 LTS`), OS family badge (`DEBIAN` or `RHEL`), kernel release, and CPU architecture (e.g., `6.8.0-45-generic (x86_64)` or `aarch64`).
- **Top-Right Action Controls:**
  - **System Status Health Badge:** Dynamically computed from live telemetry:
    - `HEALTHY` (emerald, shield icon): Normal operating envelope.
    - `DEGRADED` (amber, triangle icon): Triggered when `CPU > 75%`, `RAM > 85%`, `Disk > 85%`, or `1m Load > cores × 1.5`.
    - `CRITICAL` (rose, octagon icon): Triggered when `CPU > 92%`, `RAM > 95%`, `Disk > 95%`, or `1m Load > cores × 2.5`.
  - **2FA Status Trigger:** Shows `2FA ACTIVE` (emerald) or pulsing `2FA DISABLED` (amber); opens the interactive `TwoFactorModal` to configure or disable TOTP 2FA. On narrow screens (`< md`), the text hides and only the icon button is shown.
  - **Theme Toggle:** Cycles Light, Dark, and System theme modes.
  - **Refresh Host Profile** button (`RefreshCw` icon) and **Sign Out** button (`LogOut` icon).
- **6-Card Hardware Specs Grid (`2 cols` mobile → `4 cols` tablet → `6 cols` desktop):**
  1. **Public IP** (e.g., `203.0.113.42`) with 1-click copy icon.
  2. **Private IP** (e.g., `10.0.0.10`) with 1-click copy icon.
  3. **Processor** (core count + CPU model name; hover tooltip shows full model string).
  4. **Installed RAM** (formatted in GB).
  5. **Total Disk** (root `/` capacity in GB).
  6. **Uptime** (human-readable uptime; hover tooltip displays the exact boot timestamp).

### 2.2 Live System Telemetry Gauges (`TelemetryGauges`)
A 4-card real-time grid (`1 col` mobile → `2 cols` tablet → `4 cols` xl desktop) refreshed every **1.5 seconds** via SSE:

1. **CPU Telemetry:**
   - Displays total core count (`N Cores`), **Aggregate Load %**, and **Active / Total Procs** (parsed from `/proc/loadavg`).
   - Color-coded aggregate bar: emerald (`<= 70%`), amber (`> 70%`), rose (`> 88%`).
   - **Per-Core Utilization** mini-bars (`C0`, `C1`, …, `Cn`) derived from `/proc/stat` deltas.
   - Footer: **Load Avg** (`1m / 5m / 15m`), color-coded against core count (`> 1.8× cores` rose, `> 1.0× cores` amber, otherwise emerald).
2. **RAM & Buffers:**
   - Displays total physical RAM, **In Use %**, and **Available** RAM (`MemAvailable`).
   - Two-segment progress bar: **Active Used** (emerald/amber/rose based on `<= 75%` / `> 75%` / `> 90%`) plus **Cached/Buffers** (sky blue).
   - Two breakdown tiles: `Active Used` and `Cached / Buffers` (`Buffers + Cached + SReclaimable`).
   - Footer: **Swap Space** showing `used / total (pct%)` or `Disabled` if no swap is active.
3. **Storage & I/O:**
   - Monitors the root filesystem (`Root (/)`), showing **Capacity %** and **Free Space**.
   - Color-coded progress bar: emerald (`<= 75%`), amber (`> 75%`), rose (`> 90%`).
   - Live I/O tiles: **Read IOPS** (plus throughput rate) and **Write IOPS** (plus throughput rate) calculated from `/proc/diskstats` deltas.
   - Footer: **Inode Utilization** percentage and used inode count (in `k`).
4. **Network Traffic:**
   - Shows the primary non-loopback, non-container network interface name (e.g., `eth0`, `ens3`, `enp0s6`) from `/proc/net/dev`.
   - Two traffic tiles: **Download (RX)** (live rate + cumulative total) and **Upload (TX)** (live rate + cumulative total).
   - **Upstream DNS (1.1.1.1)** tile showing ICMP ping latency in `ms` (color-coded: emerald `<= 50ms`, amber `> 50ms`, rose `> 150ms`) or `Offline`.
   - Footer: cumulative **Packets** (`RX k • TX k`).

### 2.3 Historical Time-Series Telemetry (`HistoricalCharts`)
Displays SQLite-aggregated performance trends across 3 side-by-side Recharts `AreaChart` cards (`1 col` mobile → `3 cols` desktop):

- **Header Controls:** Time-range pill switcher (`1 Hour`, `6 Hours`, `24 Hours`, `7 Days`) plus a manual **Refresh** button.
- **Charts:**
  1. **CPU & RAM Load (%)** — Dual area curves (`CPU %` emerald, `RAM %` sky blue, Y-axis `0–100%`).
  2. **Network Throughput (KB/s)** — Dual area curves (`Download (RX)` emerald, `Upload (TX)` sky blue).
  3. **Disk I/O Throughput (MB/s)** — Dual area curves (`Disk Read` emerald, `Disk Write` amber).
- **Live Sync:** Re-queries `/api/system/history` every **30 seconds**. When viewing `1 Hour`, live SSE points are also appended locally every `>= 10 seconds` (capped to 120 points) so the chart progresses smoothly in real time.

### 2.4 Operations Grid (`ProcessManager` & `ServiceSupervisor`)
A 2-column split (`1 col` mobile → `2 cols` desktop `lg:grid-cols-2`):

- **Left Panel — Live Process Manager:**
  - Displays the top 25 processes sorted by CPU or RAM, polled every **4 seconds**.
  - Header shows live count badge (`N active`, or `filtered/total` when searching) and manual refresh button.
  - Filter bar includes live search (`Filter by name, PID, user...`) with clear (`X`) button and a **Sort by** toggle (`CPU%` / `RAM%`).
  - Scrollable `420px` sticky-header table with columns: `PID`, `User`, `CPU %` (`> 10%` amber, `> 50%` rose), `RAM %` (`> 30%` sky), `Elapsed`, `Command`, and `Action` (`TERM` and `KILL` buttons).
- **Right Panel — Systemd Service Supervisor:**
  - Monitors NexusControl's core managed system daemons, polled every **5 seconds**.
  - Header shows `active/total active` badge and manual refresh button.
  - Filter bar includes search (`Filter by service or unit...`) and status filter tabs (`All`, `Active`, `Down`).
  - Scrollable `420px` 2-column card grid showing each daemon's display name, systemd unit name (e.g., `nginx.service`), status dot/text (`active`, `inactive`, `failed`, `not-found`), memory footprint (RSS), and action buttons (`Restart`, `Stop`, or `Start`).
  - **Self-Protection UX:** On the `nexuscontrol` service card, `Stop` is intentionally disabled so you cannot lock yourself out of the control plane.

### 2.5 Network & Security Overview (`SecurityOverview`)
A full-width, read-only security posture card polled every **10 seconds**, organized into 3 sub-tabs:

1. **Listening Ports (`N`):** Table of all open TCP/UDP sockets parsed from `ss -tulpn`, sorted ascending by port number (`Port`, `Proto`, `Bind Address`, `Process`, `PID`).
2. **Firewall (`UFW` or `firewalld`):** Automatically detects the host firewall backend and shows an `ACTIVE & ENFORCED` (emerald) or `INACTIVE` (amber) status banner plus a numbered rules table (`Rule #`, `Target Port / Service`, `Action`, `Source Route`).
3. **Failed SSH (`N`):** Analyzes the last 300 lines of SSH daemon logs. Displays summary counters (**Recent Failed Logins** and **Top Offending IPs** — top 3 IPs with attempt counts) above a detailed attempt table (`Timestamp`, `Attacker IP`, `Target User`, and `Reason`: `Invalid User`, `Failed Password`, or `Closed (Invalid User)`).

### 2.6 System Journal Streamer (`JournalStreamer`)
A full-width centralized `journalctl` viewer at the bottom of the screen, polled every **5 seconds** (polling automatically pauses when the card is collapsed):

- **Header & Toolbar:** `System Journal Streamer` heading with `journalctl -f` badge, severity filter pills (`ALL`, `ERROR`, `WARN`, `INFO`), `Grep pattern...` search input, line count selector (`50 lines`, `100 lines`, `200 lines`), **Auto-scroll** toggle, **Copy Logs** button, **Refresh** button, and **Collapse/Expand** chevron.
- **Responsive Log Viewport:** On desktop (`sm+`), each entry renders as a compact single-row log line (`Timestamp` | `LEVEL` badge | `[unit]` | `message`). On mobile (`< sm`), metadata stacks cleanly above the full-width message text (`break-words`) to prevent horizontal page scrolling.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **Version Badge (`v1.16.7`)** | Host Profile Header | Navigates directly to the **System Updates** (`updates`) screen | All roles | None |
| **2FA Status Button (`2FA ACTIVE` / `2FA DISABLED`)** | Host Profile Header | Opens `TwoFactorModal` to enroll or disable TOTP 2FA for the current user | All authenticated users | TOTP verification on enable; logs `2FA_ENABLED` / `2FA_DISABLED` |
| **Theme Toggle** | Host Profile Header & Top Header | Switches UI theme between Light, Dark, and System | All roles | Persisted in `localStorage` |
| **Refresh Host Profile** | Host Profile Header | Re-fetches `/api/system/profile` (IPs, OS, kernel, uptime) and shows info toast | All roles | None |
| **Sign Out** | Host Profile Header | Calls `POST /api/auth/logout`, revokes current JWT, and returns to `AuthGate` | All roles | Logs `AUTH_LOGOUT` |
| **Copy Public / Private IP** | Hardware Specs Grid | Copies IP address to clipboard with `1.5s` checkmark feedback | All roles | None |
| **Time Range Selector (`1 Hour`, `6 Hours`, `24 Hours`, `7 Days`)** | Historical Charts | Fetches bucketed averages from SQLite `telemetry` table | All roles | None |
| **Process Search & Sort (`CPU%` / `RAM%`)** | Live Process Manager | Client-side filters top 25 processes by name/PID/user and sorts descending | All roles | None |
| **`TERM` (`SIGTERM`)** | Live Process Manager row | Requests graceful termination of target PID (`POST /api/system/processes/signal`) | `superadmin`, `operator` | `ConfirmModal`; logs `PROCESS_SIGNAL` |
| **`KILL` (`SIGKILL`)** | Live Process Manager row | Force-kills target PID immediately (`POST /api/system/processes/signal`) | `superadmin`, `operator` | `ConfirmModal` (danger); logs `PROCESS_SIGNAL` |
| **Service Search & Status Filter (`All` / `Active` / `Down`)** | Systemd Service Supervisor | Client-side filters monitored service cards | All roles | None |
| **`Start` / `Restart` / `Stop`** | Systemd Service Supervisor card | Runs `systemctl <action> <unit>` via `POST /api/system/services/action` (`Stop` disabled for `nexuscontrol`) | `superadmin`, `operator` | `ConfirmModal`; logs `SERVICE_START` / `SERVICE_RESTART` / `SERVICE_STOP` |
| **Security Sub-Tabs (`Listening Ports`, `Firewall`, `Failed SSH`)** | Network & Security Overview | Switches read-only security telemetry view | All roles | None |
| **Level Filter (`ALL`, `ERROR`, `WARN`, `INFO`)** | System Journal Streamer | Maps to `journalctl -p` (`err`, `warning`, `info`) on the backend | All roles | None |
| **Grep Pattern Input** | System Journal Streamer | Passes regex/substring filter to `journalctl -g` (press `Enter` to apply immediately) | All roles | None |
| **Lines Selector (`50` / `100` / `200`)** | System Journal Streamer | Sets `lines` query parameter (backend clamps between `10` and `500`) | All roles | None |
| **Auto-scroll Toggle** | System Journal Streamer | Keeps the log viewport scrolled to the newest bottom entry on each refresh | All roles | None |
| **Copy Logs** | System Journal Streamer | Copies all currently visible log lines (`timestamp [unit] message`) to clipboard | All roles | None |
| **Collapse / Expand Chevron** | System Journal Streamer | Collapses the log viewport and pauses `5s` background polling to save bandwidth | All roles | None |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Diagnosing a Sudden CPU or Memory Spike
1. Check the **System Status** badge in the **Host Profile** header (`DEGRADED` or `CRITICAL`) and inspect the **CPU Telemetry** and **RAM & Buffers** gauge cards to verify whether the spike is single-core, multi-core, or swap exhaustion.
2. In **Historical Time-Series Telemetry**, toggle between `1 Hour` and `6 Hours` to determine whether the spike is sudden or a gradual memory leak.
3. Scroll to **Live Process Manager**, toggle **Sort by** to `CPU%` or `RAM%`, and identify the offending `PID`, `User`, and `Command`.
4. To stop a runaway non-critical process cleanly, click **`TERM`** on that row and confirm in the modal. If the process ignores `SIGTERM` after a few seconds, use **`KILL`** (`SIGKILL`).
5. Confirm that the CPU/RAM gauge returns to the emerald `HEALTHY` range within 2–3 seconds.

### Workflow 2: Safely Restarting a Stuck System Service and Checking Its Logs
1. Locate the service (for example, `nginx` or `postgresql`) in **Systemd Service Supervisor** using the search input or the `Down` status filter.
2. Click **`Restart`** (or **`Start`** if inactive/failed) and confirm the action in the confirmation modal.
3. Wait for the status badge to transition back to `active` (refreshes immediately after the action completes and every 5 seconds thereafter).
4. Scroll to **System Journal Streamer**, select the **`ERROR`** or **`WARN`** level tab, type the service name (e.g., `nginx`) into **`Grep pattern...`**, and press `Enter` to verify there are no boot or reload errors.

### Workflow 3: Auditing Open Ports & Recent SSH Brute-Force Attempts
1. Scroll to **Network & Security Overview**.
2. Open the **Listening Ports** tab to verify that only expected services are bound to `0.0.0.0` or `::` (and that internal backends bind strictly to `127.0.0.1`).
3. Switch to the **Firewall** tab to confirm `UFW` or `firewalld` is `ACTIVE & ENFORCED` with the expected rules.
4. Switch to the **Failed SSH** tab to review **Top Offending IPs** and targeted usernames. To ban persistent attackers or edit firewall rules, jump to **Firewall & Shield** (`Alt + F`).

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints & Real-Time Streams

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push Interval | Purpose |
| --- | --- | --- | --- | --- |
| `GET` (SSE) | `/api/stream?token=<jwt>` | `authMiddleware` | Server pushes every `1.5s`; `: keepalive` every `15s` | Primary live telemetry stream (`Content-Type: text/event-stream`, `X-Accel-Buffering: no`) |
| `GET` | `/api/system/metrics` | `authMiddleware` | Fallback poll every `2s` only when SSE disconnects (with `5s` SSE retry) | Latest in-memory telemetry snapshot |
| `GET` | `/api/system/profile` | `authMiddleware` | Loaded on mount + manual refresh | Hostname, OS metadata, kernel, arch, CPU model/cores, total RAM/disk, public/private IPs, uptime |
| `GET` | `/api/system/history?range=1h\|6h\|24h\|7d` | `authMiddleware` | Every `30s` + range switch | Aggregated time-series metrics from SQLite |
| `GET` | `/api/system/processes?limit=25` | `authMiddleware` | Every `4s` | Top running processes sorted by CPU |
| `POST` | `/api/system/processes/signal` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'overview')` | On user action | Sends `SIGTERM` or `SIGKILL` to `{ pid, signal }` |
| `GET` | `/api/system/services` | `authMiddleware` | Every `5s` | Status and memory usage of managed systemd units (returns `501` if systemd unavailable) |
| `POST` | `/api/system/services/action` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'overview')` | On user action | Runs `start`, `stop`, or `restart` for `{ serviceId, action }` |
| `GET` | `/api/system/security` | `authMiddleware` | Every `10s` | Listening ports, firewall status/rules, and failed SSH attempts |
| `GET` | `/api/system/logs?lines=100&level=all&search=...&unit=...` | `authMiddleware` | Every `5s` (paused when collapsed) | Systemd journal tail with optional priority, grep, and unit filters |

### 5.2 Data Storage, Linux Interfaces & System Commands

- **SQLite Telemetry Storage (`/opt/NexusControl/backend/metrics.db`, table `telemetry`):**
  - Uses Node.js 22 native `node:sqlite` (`DatabaseSync`) in `WAL` mode (`PRAGMA synchronous = NORMAL`).
  - Records a row every `1.5s` (`timestamp`, `cpu`, `mem`, `disk`, `net_rx`, `net_tx`, `disk_read`, `disk_write`, `ping`) and automatically prunes records older than **30 days** once per hour.
  - Aggregation bucket sizes in `backend/history.js`:
    - `1h` → `30s` buckets
    - `6h` → `3m` buckets
    - `24h` → `15m` buckets
    - `7d` → `1h` buckets
- **Direct `/proc` & Kernel Reads (`backend/collector.js`):**
  - CPU & per-core utilization: `/proc/stat`
  - Memory, buffers, cache, and swap: `/proc/meminfo`
  - Root disk capacity & inodes: `fs.statfsSync('/')`
  - Disk IOPS & throughput: `/proc/diskstats` (excluding `loop*`, `ram*`, and partition slices)
  - Network RX/TX rates & packets: `/proc/net/dev` (selecting first non-loopback/non-virtual interface)
  - Load averages & active processes: `/proc/loadavg`
  - Upstream latency: `ping -c 1 -W 2 1.1.1.1` (refreshed every `15s`)
- **Host CLI Commands Executed:**
  - Processes: `ps -eo pid,user,%cpu,%mem,etime,comm --sort=-%cpu | head -n <limit+1>`
  - Services (`backend/services.js`): `systemctl show <unit> --property=ActiveState,SubState,LoadState,MemoryCurrent,Description` and `execFile('systemctl', [action, unit])`
  - Listening ports (`backend/security.js`): `ss -tulpn`
  - Firewall (`backend/security.js`): `ufw status numbered` (Debian/Ubuntu) or `firewall-cmd --state` + `firewall-cmd --list-all` (RHEL/AlmaLinux)
  - Failed SSH (`backend/security.js`): `journalctl -u ssh -u sshd -n 300 --no-pager` (falling back to `/var/log/secure` or `/var/log/auth.log`)
  - Journal logs (`backend/services.js`): `journalctl -n <lines> --no-pager -o short-iso` with optional `-p err|warning|info`, `-u <unit>`, and `-g <search>`
- **Managed Default Service Roster (`backend/services.js`):**
  - **Debian / Ubuntu:** `ssh`, `nginx`, `docker`, `ufw`, `cron`, `postgresql`, `redis-server`, `nexuscontrol`
  - **AlmaLinux / RHEL:** `sshd`, `nginx`, `docker`, `firewalld`, `crond`, `postgresql`, `redis`, `nexuscontrol`
- **Audit Log Events Recorded (`backend/auditLogger.js`):**
  - `PROCESS_SIGNAL` (target `PID:<pid>`, includes signal and result)
  - `SERVICE_START`, `SERVICE_RESTART`, `SERVICE_STOP` (target `<serviceId>`)
  - `2FA_ENABLED`, `2FA_DISABLED`, `AUTH_LOGOUT` (when triggered from the Host Profile header)

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Process Signaling Protections (`backend/services.js`):**
  - Strictly rejects invalid PIDs, `PID <= 1` (`init`/`systemd`), and the NexusControl backend's own `process.pid` so an operator cannot accidentally terminate PID 1 or the control plane itself.
  - Only `SIGTERM` and `SIGKILL` are accepted by the API; any other signal string is rejected with HTTP `400`.
- **Systemd Service Protections (`backend/services.js`):**
  - Only actions in `['start', 'stop', 'restart']` and units in the strict allowlisted service roster can be invoked; arguments are passed via `execFile('systemctl', [action, unit])` with zero shell interpolation.
  - Stopping `nexuscontrol` is blocked both in the UI (`disabled`) and in the backend (`Cannot stop nexuscontrol daemon from the panel`).
- **Destructive Action Confirmation:** Every process signal (`TERM`/`KILL`) and service action (`Start`/`Restart`/`Stop`) requires explicit confirmation in `ConfirmModal` before an API request is sent.
- **Zero-Downtime Telemetry Fallback:** If a proxy or network blip interrupts the `/api/stream` SSE connection, `useTelemetry` automatically falls back to polling `/api/system/metrics` every `2s` while retrying SSE every `5s`.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| Live badge stays amber (`Connecting`) behind Nginx | Reverse proxy is buffering SSE responses (`proxy_buffering on`) or dropping idle connections | Ensure your Nginx location for `/api/stream` sets `proxy_buffering off;`, `proxy_cache off;`, and `proxy_read_timeout 86400s;`. The backend already sends `X-Accel-Buffering: no` and `: keepalive` every `15s`. |
| **Systemd Service Supervisor** shows *"Systemd Supervisor Unavailable"* (`HTTP 501`) | NexusControl is running inside a minimal Docker container or non-systemd Linux distribution (e.g., Alpine) | Expected behavior—no action required. Core telemetry, processes, and security views continue functioning normally. |
| **Swap Space** displays `Disabled` on RAM card | No swap partition or `/swapfile` is configured on the VPS | SuperAdmins can enable a 4 GB swapfile, OOM protection, and `earlyoom` in one click via **System Updates → VPS Memory & OOM Stabilization** (`Alt + U`), or by running `/opt/NexusControl/scripts/stabilize-vps.sh`. |
| **Upstream DNS (1.1.1.1)** displays `Offline` | Host firewall blocks outbound ICMP echo requests or the server is air-gapped | Expected on air-gapped hosts or ICMP-restricted VPCs; this does not affect local telemetry collection. |
| **Process Manager** or **Service Supervisor** buttons return `403 Forbidden` | Logged-in account has the `viewer` role (or a `custom` role without `overview` permission) | Sign in as an `operator` or `superadmin`, or ask a SuperAdmin to update the user's role in **Users & Roles** (`Alt + 8`). |
| **System Journal Streamer** is empty when filtering | Active `Grep pattern...` or `ERROR` level filter matches zero lines in the last `N` journal entries | Switch level back to `ALL`, clear the grep input, or increase the line window to `200 lines`. |
