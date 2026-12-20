# Firewall & Shield (UFW / Firewalld & Fail2ban)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `security` (Aliases: `firewall`, `fail2ban`, `intrusion`)
- **Keyboard Shortcut:** `Alt+F` (or Spotlight `Cmd/Ctrl + K` → *Firewall & Shield*)
- **Category:** `04-web-network-security` — Edge Proxy, TLS, Firewall & VPN

---

## 1. Overview & Access Control

**Firewall & Shield** (`Firewall & Intrusion Defense`) provides unified Layer 3 / Layer 4 host network security management from the NexusControl dashboard, combining:
1. **OS-Agnostic Host Firewall Management (`UFW` & `Firewalld`):** Auto-detects the server's active firewall daemon, parses active inbound port and service rules, and lets operators open or close TCP/UDP ports with immediate persistence across reboots.
2. **Intrusion Defense (`Fail2ban`) + Offline GeoIP Enrichment:** Discovers all active Fail2ban jails, tracks currently banned and total historical blocks, enriches attacker IPs locally using an offline GeoIP database (`geoip-lite` — country flag, ISO code, city, and latitude/longitude with zero external API calls), and supports instant manual IP banning and unbanning.

> **Related Security Layers in NexusControl:**
> - **Host Open Ports & SSH/Kernel Security Audit:** Read-only posture cards are also surfaced on the **Overview** screen (`Alt+1`, backed by `GET /api/system/security`).
> - **Panel Perimeter IP Allowlist (`ALLOWED_IPS`):** Application-level HTTP IP whitelisting for the NexusControl panel itself is enforced globally by `backend/ipWhitelist.js` via the `ALLOWED_IPS` environment variable in `/opt/NexusControl/backend/.env` (see Section 5.2).

### Distro Detection Order (`securityEngine.detectFirewall()`)
1. Checks if `firewall-cmd` is installed **and** `firewall-cmd --state` returns `running` → selects **`firewalld`** (AlmaLinux / RHEL / Rocky / CentOS).
2. Otherwise checks if `ufw` is installed → selects **`ufw`** (Ubuntu / Debian).
3. Otherwise falls back to **`firewalld`** if `firewall-cmd` is installed even when the daemon is stopped.
4. If neither binary is present, returns HTTP `503` (`isInstalled: false`) and renders a graceful installation guide.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Inspect and manage host inbound firewall rules (`ufw` / `firewalld`), monitor Fail2ban jails with offline GeoIP lookups, and manually ban/unban attacker IPs |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | Navigation visibility uses `granular_policies.modules.security`. Write endpoints enforce module-specific FGAC keys: **`firewall`** for opening/closing firewall ports, and **`fail2ban`** for banning/unbanning IPs. |
| **Read vs. Write Permissions** | `viewer` (and any authenticated user) can inspect active firewall rules (`GET /api/security/firewall/rules`), list Fail2ban jails (`GET /api/security/fail2ban/jails`), and view banned IPs with GeoIP data (`GET /api/security/fail2ban/jails/:jail`). Opening/closing ports and banning/unbanning IPs strictly require `superadmin` or `operator` (or `custom` granted `firewall` / `fail2ban`); `viewer` receives HTTP `403 Forbidden` server-side. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `ufw` (`ufw status`, `ufw allow`, `ufw delete allow`) and `fail2ban-client`. **AlmaLinux/RHEL/Rocky:** `firewalld` (`firewall-cmd --list-ports`, `--list-services`, `--add-port=... --permanent`, `--remove-port=... --permanent`, `--reload`) and `fail2ban-client` (from EPEL). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Top Header & Sub-Tab Switcher
- **Title Block:** Rose `ShieldAlert` icon badge, **`Firewall & Intrusion Defense`** heading with `L3/L4 Security` monospace pill, and subtitle (*OS-agnostic packet filtering (UFW / Firewalld), Fail2ban jail supervision & GeoIP attack mitigation*).
- **Primary Tab Switcher:** Segmented pill bar toggling between:
  1. **`Firewall Rules`** (displays an inline count badge when `rulesCount > 0`).
  2. **`Intrusion Defense (Fail2ban)`**.

### 2.2 Aggregate Telemetry Stats Cards (4-Card Strip)
Responsive `2`-column mobile / `4`-column `sm+` KPI strip:
1. **`Firewall Engine`:** Displays detected engine (`UFW`, `FIREWALLD`, or `FIREWALL`) with a pulsing emerald dot and `Enforcing drop policies` when active (or `Service offline` when inactive).
2. **`Allowed Ports`:** Count of parsed inbound rules (`TCP/UDP inbound rules`).
3. **`Brute-Force Guard`:** Displays `FAIL2BAN` (`Automated jail mitigation`).
4. **`GeoIP Engine`:** Displays `OFFLINE DB` (`Zero-latency ASN & city lookup`).

### 2.3 Sub-Tab 1 — Firewall Rules (`FirewallTab`) {#firewall-rules}
- **Graceful Not-Installed Fallback:** If neither `ufw` nor `firewalld` is detected (`HTTP 503`), renders a setup card with selectable install commands for **Ubuntu / Debian** (`ufw`) and **AlmaLinux / RHEL** (`firewalld`) plus a **`Recheck Firewall Status`** button.
- **Toolbar:**
  - Left side: `Engine:` pill (`ufw` / `firewalld`) and live enforcement status dot (`Active & Enforcing` vs. `Inactive`).
  - Right side: Search input (`Filter ports or protocols...`), Refresh icon button, and emerald **`Open Port`** CTA button.
- **Rules Table (horizontally scrollable `overflow-x-auto`):**
  - `Port / Target`: Port number or named service (e.g., `22`, `443`, `ssh`), plus a compact `v6` tag when IPv6 applies.
  - `Protocol`: `TCP`, `UDP`, or `ANY`.
  - `Action`: Emerald pill (`ALLOW` or parsed UFW action such as `ALLOW IN`).
  - `Source Origin`: `Anywhere` or specific source IP/CIDR parsed from `ufw status`.
  - `Type`: `port` or `service`.
  - `Close Port`: Trash icon opening a destructive confirmation modal (`Close Port: <port>/<protocol>`).
- **`Open Firewall Port` Modal (`OpenPortModal`):**
  - **Standard Service Presets (7 one-click pills):** `80 (HTTP)`, `443 (HTTPS)`, `3000 (Dev/Node)`, `8080 (Web Alt)`, `5432 (PostgreSQL)`, `6379 (Redis)`, and `51820 (WireGuard)` (`UDP`).
  - **Fields:** `Port Number *` (text/numeric input, e.g. `8080`) and `Protocol` dropdown (`TCP` | `UDP`).
  - **Submit:** **`Open Port`** (`POST /api/security/firewall/rules`).

### 2.4 Sub-Tab 2 — Intrusion Defense (`Fail2banTab`) {#fail2ban}
- **Graceful Not-Installed Fallback:** If `fail2ban-client` is missing (`HTTP 503`), renders copyable APT and DNF (`epel-release` + `fail2ban`) install snippets and a **`Recheck Fail2ban Daemon`** button.
- **Jail Selector & Action Bar:**
  - `Active Jail:` horizontal pill buttons for every active jail returned by `fail2ban-client status` (e.g., `sshd`, `nginx-botsearch`), auto-selecting the first jail on load.
  - Search input (`Search IP, country, or city...`), Refresh icon button, and rose **`Manual Ban`** CTA button.
- **Jail Telemetry Counter Bar:** Displays active jail name, **`Currently Banned: <N>`** (rose), and **`Total Historical Blocks: <N>`**.
- **Banned IPs Data Grid (horizontally scrollable):**
  - `Attacker IP`: Bold rose IPv4/IPv6 address with inline 1-click **Copy IP** icon.
  - `Origin & GeoIP`: Unicode country flag emoji, country name, and 2-letter ISO country code (`geoip-lite`).
  - `City`: Resolved city name with `MapPin` icon (or `—`).
  - `Coordinates (Lat/Lon)`: Latitude/longitude rounded to 2 decimal places (or `—`).
  - `Target Jail`: Pill showing the jail name.
  - `Access Restoration`: **`Unban`** button (`Unlock` icon) for immediate unblocking.
- **`Manual IP Ban` Modal (`ManualBanModal`):**
  - **Fields:** `Target Jail *` (dropdown populated from active jails, or text input defaulting to `sshd` if none listed) and `IP Address to Ban *` (e.g., `198.51.100.24`).
  - **Submit:** **`Ban IP Address`** (`POST /api/security/fail2ban/jails/:jail/ban`).

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Firewall Rules` / `Intrusion Defense (Fail2ban)` tabs | Top Header | Switches between host firewall rules and Fail2ban jail management | Any authenticated user | None |
| `Filter ports or protocols...` & Refresh | `FirewallTab` | Filters rules client-side by port, protocol, source, or action; re-queries `GET /api/security/firewall/rules` | Any authenticated user | None |
| `Open Port` → `Open Firewall Port` modal | `FirewallTab` / `OpenPortModal` | Opens an inbound TCP or UDP port (`ufw allow` or `firewall-cmd --add-port --permanent && --reload`) | `superadmin`, `operator`, `custom` (`firewall`) | Modal form; Audit: `FIREWALL_PORT_ALLOW` (`NOTICE`) |
| Standard Service Presets (`80`, `443`, `3000`, `8080`, `5432`, `6379`, `51820`) | `OpenPortModal` | Pre-fills port number and protocol (`tcp` / `udp`) | `superadmin`, `operator`, `custom` (`firewall`) | None |
| `Close Port` (`Trash2`) → `ConfirmModal` | `FirewallTab` | Removes an inbound port rule (`ufw delete allow` or `firewall-cmd --remove-port --permanent && --reload`) | `superadmin`, `operator`, `custom` (`firewall`) | Confirmation modal; Audit: `FIREWALL_PORT_DELETE` (`WARNING`) |
| `Active Jail` pill buttons | `Fail2banTab` | Selects a Fail2ban jail and fetches its banned IPs + GeoIP metadata (`GET /api/security/fail2ban/jails/:jail`) | Any authenticated user | None |
| `Search IP, country, or city...` & Refresh | `Fail2banTab` | Filters currently banned IPs client-side or re-queries `fail2ban-client status <jail>` | Any authenticated user | None |
| `Copy IP` (`Copy`) | Banned IP Row | Copies attacker IP address to clipboard | Any authenticated user | None |
| `Unban` (`Unlock`) | Banned IP Row | Calls `POST /api/security/fail2ban/jails/:jail/unban` (`fail2ban-client set <jail> unbanip <ip>`) | `superadmin`, `operator`, `custom` (`fail2ban`) | Instant action; Audit: `FAIL2BAN_IP_UNBAN` (`NOTICE`) |
| `Manual Ban` → `Ban IP Address` | `Fail2banTab` / `ManualBanModal` | Calls `POST /api/security/fail2ban/jails/:jail/ban` (`fail2ban-client set <jail> banip <ip>`) | `superadmin`, `operator`, `custom` (`fail2ban`) | Modal form; Audit: `FAIL2BAN_IP_BAN` (`WARNING`) |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Open an Inbound Service Port (or Restrict a Port to One Trusted IP)
1. **Standard Public Port (UI):**
   - Open **Firewall & Shield** (`Alt+F`) on the **`Firewall Rules`** tab.
   - Click **`Open Port`**.
   - Click a preset pill (for example, **`51820 (WireGuard)`** which selects `51820` + `UDP`, or **`443 (HTTPS)`** for `443` + `TCP`), or type a custom port and protocol.
   - Click **`Open Port`**. NexusControl applies the rule immediately (permanently reloading `firewalld` on RHEL/AlmaLinux or adding a persistent `ufw allow` rule on Ubuntu/Debian) and logs `FIREWALL_PORT_ALLOW`.
2. **Restricting a Port to a Single Trusted Source IP / CIDR (CLI):**
   - The UI modal adds global inbound allow rules (`Anywhere`). For sensitive ports like PostgreSQL (`5432`) or custom admin ports, open **Terminal** (`Alt+3`) and add a source-restricted rule instead:
     - **Ubuntu/Debian (UFW):** `sudo ufw allow from 203.0.113.10 to any port 5432 proto tcp`
     - **AlmaLinux/RHEL (Firewalld):** `sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="203.0.113.10/32" port protocol="tcp" port="5432" accept' && sudo firewall-cmd --reload`
   - Return to **Firewall & Shield** and click **Refresh** to verify the source-scoped rule appears in the rules table (on UFW).

### Workflow 2: Inspect Fail2ban Jails & Unban a Falsely Blocked IP
1. Open **Firewall & Shield** (`Alt+F`) and click the **`Intrusion Defense (Fail2ban)`** tab.
2. Select the relevant jail pill (e.g., `sshd` or `nginx-botsearch`) under **`Active Jail:`**.
3. Use the search bar (`Search IP, country, or city...`) to locate the blocked IP address (e.g., `198.51.100.42`) and review its GeoIP country/city details.
4. Click **`Unban`** on that row. NexusControl immediately executes `fail2ban-client set <jail> unbanip <ip>`, logs `FAIL2BAN_IP_UNBAN`, and refreshes the jail list.

### Workflow 3: Safely Enable a Host Firewall Without Locking Yourself Out
1. The UI manages allow/delete rules on an installed firewall, while initial firewall activation is performed via **Terminal** (`Alt+3`) so you can verify SSH and panel access first.
2. **Before enabling `ufw` on Ubuntu/Debian**, explicitly allow your active SSH port and HTTP/HTTPS reverse proxy ports:
   ```bash
   sudo ufw allow 22/tcp        # Or your custom SSH port
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw --force enable
   ```
3. **On AlmaLinux/RHEL (`firewalld`)**, `ssh` is permitted in the default `public` zone; verify and allow HTTP/HTTPS before enabling:
   ```bash
   sudo systemctl enable --now firewalld
   sudo firewall-cmd --permanent --add-service=ssh
   sudo firewall-cmd --permanent --add-port=80/tcp
   sudo firewall-cmd --permanent --add-port=443/tcp
   sudo firewall-cmd --reload
   ```
4. Return to **Firewall & Shield** (`Alt+F`) and click **`Recheck Firewall Status`** (or Refresh) to confirm the engine reports **`Active & Enforcing`**.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints
All Firewall & Shield routes are mounted under `/api/security` behind `auth.authMiddleware`.

| Method | Endpoint | Auth / Role Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/security/firewall/rules` | `authMiddleware` | Detects `firewalld` or `ufw`, returns `{ isInstalled, type, status, rules }` (returns HTTP `503` with `isInstalled: false` if neither is installed) |
| `POST` | `/api/security/firewall/rules` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'firewall')` | Opens `{ port, protocol }` (`tcp` \| `udp`) on active firewall (`201 Created`) |
| `DELETE` | `/api/security/firewall/rules/:port/:protocol` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'firewall')` | Removes inbound port rule from active firewall |
| `GET` | `/api/security/fail2ban/jails` | `authMiddleware` | Lists active Fail2ban jail names via `fail2ban-client status` (returns HTTP `503` with `isInstalled: false` if absent) |
| `GET` | `/api/security/fail2ban/jails/:jail` | `authMiddleware` | Returns `{ jail, currentlyBanned, totalBanned, banned[] }` enriched with offline `geoip-lite` country/city/lat-lon |
| `POST` | `/api/security/fail2ban/jails/:jail/unban` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'fail2ban')` | Unbans `{ ip }` from `:jail` |
| `POST` | `/api/security/fail2ban/jails/:jail/ban` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'fail2ban')` | Manually bans `{ ip }` in `:jail` |

### 5.2 Underlying CLI Commands, Panel IP Whitelist & Audit Events
- **Firewall CLI Commands (`backend/securityEngine.js`):**
  - *Firewalld:* `firewall-cmd --state`, `firewall-cmd --list-ports`, `firewall-cmd --list-services`, `firewall-cmd --add-port=<port>/<proto> --permanent && firewall-cmd --reload`, `firewall-cmd --remove-port=<port>/<proto> --permanent && firewall-cmd --reload`.
  - *UFW:* `ufw status` (deduplicated by `port|protocol|from|action`), `ufw allow <port>/<proto>`, `ufw delete allow <port>/<proto>`.
- **Fail2ban CLI Commands & GeoIP (`backend/securityEngine.js`):**
  - `fail2ban-client ping`, `fail2ban-client status`, `fail2ban-client status <jail>`, `fail2ban-client set <jail> banip <ip>`, `fail2ban-client set <jail> unbanip <ip>`.
  - Offline GeoIP lookup via bundled `geoip-lite` (`geoip.lookup(ip)`), producing `country`, `countryCode`, `city`, `region`, `timezone`, and `ll` (`[lat, lon]`).
- **Panel-Level IP Whitelist (`backend/ipWhitelist.js`):**
  - Configured via `ALLOWED_IPS` in `/opt/NexusControl/backend/.env` (comma-separated IPs, or `0.0.0.0/0` / `*` / `all` to permit all). Loopback (`127.0.0.1`, `::1`, `localhost`) is always permitted, and public webhook endpoints (`/api/webhooks/git/*`, `/api/webhooks/docker/*`) are mounted ahead of `ipWhitelistMiddleware`.
- **Audit Log Events (`auditLogger.logEvent`):**
  - `FIREWALL_PORT_ALLOW` (`NOTICE`) — target `<port>/<protocol>`, payload `{ port, protocol, firewall }`.
  - `FIREWALL_PORT_DELETE` (`WARNING`) — target `<port>/<protocol>`, payload `{ port, protocol, firewall }`.
  - `FAIL2BAN_IP_UNBAN` (`NOTICE`) — target `<jail>:<ip>`, payload `{ jail, ip }`.
  - `FAIL2BAN_IP_BAN` (`WARNING`) — target `<jail>:<ip>`, payload `{ jail, ip }`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Role & Module Separation:** Read-only `viewer` accounts can inspect firewall state and banned IPs but are blocked (`403 Forbidden`) from opening/closing ports or banning/unbanning IPs. Custom FGAC policies can independently grant `firewall` or `fail2ban` permissions.
- **Destructive Port-Close Confirmation:** Closing any firewall port requires explicit confirmation via `ConfirmModal` displaying the exact `<port>/<protocol>` being removed.
- **Zero External GeoIP Leakage:** Attacker IP geolocation runs 100% locally via `geoip-lite` without making outbound third-party HTTP lookups.
- **Graceful Missing-Daemon Fallbacks:** Missing `ufw`/`firewalld` or `fail2ban-client` packages return structured HTTP `503` responses and display distro-specific APT/DNF setup instructions instead of crashing the panel.
- **Lockout Caution (Important):** The Firewall tab does **not** hard-block deleting port `22/tcp` (SSH), `80/tcp`, or `443/tcp` once confirmed in `ConfirmModal`. Always double-check before removing SSH or web proxy ports, and keep NexusControl bound to `127.0.0.1:8787` behind Nginx (`443/tcp`) rather than exposing `8787` directly.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `No Supported Firewall Detected` or `Fail2ban Intrusion Defense Not Installed` | `ufw`/`firewalld` or `fail2ban` package is not installed on the VPS | Copy the Ubuntu/Debian (APT) or AlmaLinux/RHEL (DNF) install command from the fallback card, run it in **Terminal** (`Alt+3`), and click **`Recheck`**. |
| Published Docker container port is still reachable from the internet even though it is NOT open in UFW | Docker directly inserts `DNAT` / `ACCEPT` rules into the kernel `DOCKER` iptables chain before `ufw-user-input`, bypassing UFW for containers published on `0.0.0.0:<port>` | Bind container ports strictly to localhost (`127.0.0.1:<port>:<containerPort>`) and route public traffic through Nginx (**Domains & Proxy**, `Alt+5`). NexusControl's Web Apps Hub and Git Deployments already enforce `127.0.0.1` bindings automatically. |
| Accidentally banned your own office/home IP in Fail2ban | Multiple failed SSH logins or manually banning your own IP locked out SSH/web access | Connect from a secondary IP/VPN (e.g., WireGuard peer) and click **`Unban`** in **Firewall & Shield**, OR use your VPS provider's out-of-band web console to run `sudo fail2ban-client set sshd unbanip <your-ip>`. To prevent future lockouts, add trusted IPs to `ignoreip = 127.0.0.1/8 ::1 <your-ip>` in `/etc/fail2ban/jail.local` and reload Fail2ban. |
| Closing a `service` rule (such as `ssh` or `http`) on `firewalld` fails from the UI | `deleteRule` runs `firewall-cmd --remove-port=<port>/<proto>` which targets explicit port rules rather than named firewalld services | Remove named `firewalld` services via **Terminal** (`Alt+3`): `sudo firewall-cmd --permanent --remove-service=<name> && sudo firewall-cmd --reload`. |
| Firewall shows `Inactive` even though `ufw` or `firewalld` is installed | Firewall package is installed but not enabled/started | Verify SSH (`22/tcp`) and HTTP/HTTPS (`80/tcp`, `443/tcp`) are allowed, then enable the firewall via **Terminal** (`Alt+3`) following Workflow 3. |
| `403 Access Denied — Your client IP address is not whitelisted` when opening NexusControl | Panel perimeter `ALLOWED_IPS` in `/opt/NexusControl/backend/.env` does not include your current IP | Add your IP to `ALLOWED_IPS` in `/opt/NexusControl/backend/.env` via SSH/console and run `sudo systemctl restart nexuscontrol`. |
