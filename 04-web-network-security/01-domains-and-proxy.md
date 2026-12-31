# Domains & Proxy (Nginx Virtual Hosts)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `vhosts` (Alias: `domains`)
- **Keyboard Shortcut:** `Alt+5` / `Ctrl+5` (or Spotlight `Cmd/Ctrl + K` → *Domains & Proxy*, *Add Virtual Host*, or domain search)
- **Category:** `04-web-network-security` — Edge Proxy, TLS, Firewall & VPN

---

## 1. Overview & Access Control

The **Domains & Proxy** manager provides a zero-downtime, atomic Nginx virtual host control plane for routing public domains to local services, Docker containers, static web roots, or external redirect targets.

Every create, edit, toggle, and delete operation runs through an **atomic staging & validation pipeline**:
1. Configurations are staged or backed up before touching live Nginx worker processes.
2. `nginx -t` validates the entire Nginx configuration tree.
3. If `nginx -t` reports any syntax or directive error, NexusControl **immediately rolls back** the original configuration file and returns the exact `nginx -t` stderr to the UI—ensuring a bad edit can never take down live traffic.
4. Only after `nginx -t` succeeds does NexusControl trigger a graceful reload (`systemctl reload nginx`, falling back to `nginx -s reload`).

### Multi-Distro & Brownfield Nginx Handling
- **Managed Virtual Hosts:** Created in `NGINX_CONF_DIR` (defaults to `/etc/nginx/conf.d`) as `nexus_vhost_<domain>.conf` (active) or `nexus_vhost_<domain>.conf.disabled` (disabled) with the ownership header `# Managed by NexusControl - Do Not Edit Manually Outside UI`.
- **Brownfield & Debian/Ubuntu Discovery:** When reading or editing raw Nginx configs (`GET`/`PUT /api/vhosts/:domain/config`), NexusControl scans both `/etc/nginx/conf.d` and `/etc/nginx/sites-enabled` (following symlinks safely into `/etc/nginx/sites-available`) by `# Domain:` comment or `server_name` token—allowing operators to inspect and safely edit pre-existing brownfield vHosts alongside managed ones.
- **Brownfield IP-Specific Listen Detection:** If existing `.conf` files in `/etc/nginx/conf.d` bind explicitly to `<publicIP>:80` / `:443`, NexusControl automatically emits matching IP-specific `listen` directives alongside wildcard `listen 80;` / `listen [::]:80;` to prevent Nginx routing conflicts.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Create, inspect, edit (Monaco), toggle, TLS-enable, and delete Nginx virtual hosts with atomic `nginx -t` validation and automatic rollback |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `custom` *(hidden from `viewer`)* |
| **Granular Policy (FGAC)** | `granular_policies.modules.vhosts` (enforced on `/api/vhosts`) |
| **Read vs. Write Permissions** | `superadmin`, `operator`, and `custom` accounts with `vhosts` have full read and write access to all `/api/vhosts/*` endpoints. `viewer` users cannot see the tab and receive HTTP `403 Forbidden`. |
| **License Tier & Behavior** | Creating a **new** virtual host (`POST /api/vhosts`) is gated by `requireLicense()` (returns HTTP `402 Payment Required` when a trial/license has expired). Listing, inspecting, editing existing configs, toggling, issuing SSL, and deleting existing vHosts remain accessible so operators are never locked out of active routes. |
| **OS Compatibility** | **AlmaLinux/RHEL:** Uses `/etc/nginx/conf.d/*.conf` and `systemctl reload nginx` (SELinux note in Section 6.2). **Debian/Ubuntu:** Writes managed vHosts to `/etc/nginx/conf.d/nexus_vhost_<domain>.conf` (included by default in `/etc/nginx/nginx.conf`) while also discovering and editing brownfield configs in `/etc/nginx/sites-enabled` → `/etc/nginx/sites-available`. Falls back to `nginx -s reload` when `systemctl` is unavailable. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Summary Statistics Banner (4-Card KPI Row)
A responsive 4-card overview grid (`1` column mobile, `2` columns `sm`, `4` columns `lg+`):
1. **`TOTAL DOMAINS`:** Total managed vHost count with `<N> active • <M> disabled` breakdown.
2. **`REVERSE PROXIES`:** Count of `proxy`-type virtual hosts (*Routing Docker & local daemons*).
3. **`SSL SECURED`:** Count of domains with a valid, non-expired X.509 certificate under `/etc/letsencrypt/live/`.
4. **`PIPELINE ENGINE`:** Displays `Nginx 1.28 Atomic` (*Zero-downtime syntax validation*).

### 2.2 Control Toolbar
- **Search Input:** Placeholder *"Search domains, upstream targets..."* — filters rows client-side by `domain`, `target`, or `type`.
- **Refresh Button:** Icon-only refresh (`title="Refresh vHost list"`) reloading `GET /api/vhosts`.
- **`Add Virtual Host`** (primary emerald button): Launches the 3-step `VHostCreateModal` wizard.

### 2.3 Managed Virtual Hosts Table
Horizontally scrollable table (`overflow-x-auto`) with 5 columns:
- **`Domain Name`:** Clickable external link (`https://` if valid SSL, else `http://`) with hover arrow icon, plus the underlying filename (`nexus_vhost_<domain>.conf` or `.conf.disabled`).
- **`Architecture & Target`:**
  - Color-coded architecture pill: `proxy` (sky), `static` (emerald), or `redirect` (amber).
  - Upstream target URL, filesystem root path, or redirect destination.
  - For `proxy` rows, inline metadata indicators: `• WS Enabled`, `• SSE Non-Buffered`, and `• Body: Unlimited` (or configured limit such as `100M`).
- **`SSL Security`:**
  - `SSL Active (<N>d left)` — emerald pill when `> 15` days remain, switching to rose warning styling when `<= 15` days remain.
  - `HTTP Only (No SSL)` — amber pill when no active Let's Encrypt certificate matches the domain.
- **`Status`:** Interactive toggle switch (`emerald` = active `.conf`, `zinc` = disabled `.conf.disabled`) that executes atomic rename + `nginx -t` + reload.
- **`Actions`:**
  - **`SSL`** button (shown only when no valid SSL certificate is active) — opens the inline **Issue Let's Encrypt SSL** modal.
  - **`View & Edit Nginx Config`** (`FileCode2`) — opens the theme-synced Monaco editor (`VHostConfigModal`).
  - **`Delete vHost`** (`Trash2`) — opens `ConfirmModal` for safe deletion.

### 2.4 Modals & Editors
1. **Create Virtual Host & Domain Wizard (`VHostCreateModal`):** 3-step guided modal with an emerald top progress bar:
   - **Step 1 — `Domain & Service Type`:** Primary Domain / FQDN input (lowercased automatically, RFC-validated) and 3 architecture selector cards (`Reverse Proxy`, `Static Site`, `Redirect`).
   - **Step 2 — `Upstream & Environment`:**
     - *Reverse Proxy:* **Pick from Running Docker Containers** dropdown (auto-maps exposed container port), **Upstream Target URL / Port** input (leave empty to auto-assign the next free port), live `300ms`-debounced **Port Inspector** badge (`✓ Port <N> is available` or amber conflict warning with 1-click **`[Use <suggestedPort>]`** button), **WebSocket Proxying** checkbox (default ON), and **SSE Non-Buffering** checkbox (default ON).
     - *Static Site:* **Web Root Directory Path** (auto-defaults to `/var/www/<domain>/html`; directory and starter `index.html` are created automatically if missing).
     - *Redirect:* **Redirect Destination URL** and **HTTP Redirect Status Code** (`301 Permanent Redirect` or `302 Temporary Redirect`).
     - *All types:* **Client Max Body Size (Upload Limit)** (default `0` = unlimited, or Nginx sizes such as `100M`, `500M`).
   - **Step 3 — `SSL & Security`:** Live **Pre-Flight DNS Resolution Check** (with **`Re-check DNS`** button), **Automatically provision Let's Encrypt SSL Certificate** checkbox (reveals required **Administrator Email** input), and **`Create Virtual Host`** button.
2. **Atomic Monaco Nginx Editor (`VHostConfigModal`):**
   - Theme-synced Monaco editor (`@monaco-editor/react`, `language="ini"`, `nexus-dark` in Dark Mode / `light` in Light Mode, `JetBrains Mono` font, `wordWrap: 'on'`, `tabSize: 4`, minimap disabled).
   - Header displays domain name, **`Managed`** (emerald) or **`External / Brownfield`** (amber) badge, **`ACTIVE`** / **`DISABLED`** badge, **`Unsaved changes`** amber pill when dirty, full resolved `filePath`, **`Copy Config`**, and Close.
   - **Inline Syntax Error / Rollback Banner:** Renders above the editor if `nginx -t` fails, displaying a clear confirmation (*"Nginx syntax validation (nginx -t) failed — automatic rollback completed"*) and the raw `nginx -t` stderr inside a dark monospace `<pre>` block.
   - Footer displays atomic rollback notice, **`Reset`** (discards unsaved edits when dirty), **`Close`**, and **`Validate & Save`** (`Ctrl/Cmd + S`).
3. **Quick SSL Issue Modal (`VHostView`):** Shows target domain, pre-flight DNS notice, required Administrator Email field, inline error display (including DNS mismatch details), and **`Issue Certificate`**.
4. **Delete Confirmation Modal (`ConfirmModal`):** Confirms permanent unlinking of `nexus_vhost_<domain>.conf` and atomic Nginx reload.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| Search Input | Control Toolbar | Filters managed vHosts client-side by `domain`, `target`, or `type` | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| Refresh (`RefreshCw`) | Control Toolbar | Re-fetches `GET /api/vhosts` and re-parses X.509 SSL expiry metadata | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| `Add Virtual Host` | Control Toolbar | Opens 3-step `VHostCreateModal` | `superadmin`, `operator`, `custom` (`vhosts`) | Modal wizard |
| `Pick from Running Docker Containers` | `VHostCreateModal` (Step 2) | Populates `http://127.0.0.1:<PublicPort>` from live `GET /api/docker/containers` | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| `[Use <suggestedPort>]` | `VHostCreateModal` (Step 2) | Replaces a busy upstream port with the next free port from `/api/vhosts/inspect-port` | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| `Re-check DNS` | `VHostCreateModal` (Step 3) | Calls `GET /api/vhosts/dns-check/:domain` to verify DNS `A` record against host public IPv4 | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| `Create Virtual Host` | `VHostCreateModal` (Step 3) | Stages config, runs `nginx -t`, activates `.conf`, reloads Nginx, and optionally issues Certbot SSL (`POST /api/vhosts`) | `superadmin`, `operator`, `custom` (`vhosts`) + active license | Audit: `VHOST_CREATE` (+ `SSL_ISSUE` if auto-SSL) |
| Active/Disabled Toggle Switch | Table Row (`Status`) | Atomically renames `.conf` ↔ `.conf.disabled`, runs `nginx -t` (rolling back on error), reloads Nginx (`POST /api/vhosts/:domain/toggle`) | `superadmin`, `operator`, `custom` (`vhosts`) | Audit: `VHOST_TOGGLE` |
| `SSL` → `Issue Certificate` | Table Row / Quick SSL Modal | Runs DNS pre-flight check + `certbot --nginx --redirect` + Nginx reload (`POST /api/vhosts/:domain/ssl`) | `superadmin`, `operator`, `custom` (`vhosts`) | Modal form; Audit: `SSL_ISSUE` |
| `View & Edit Nginx Config` (`FileCode2`) | Table Row (`Actions`) | Opens `VHostConfigModal` with live raw `.conf` content (`GET /api/vhosts/:domain`) | `superadmin`, `operator`, `custom` (`vhosts`) | None |
| `Validate & Save` (`Ctrl/Cmd+S`) / `Reset` / `Copy Config` | `VHostConfigModal` | Backs up to `/tmp`, writes file, validates via `nginx -t`, reloads Nginx or auto-rolls back (`PUT /api/vhosts/:domain/config`) | `superadmin`, `operator`, `custom` (`vhosts`) | Audit: `NGINX_CONFIG_EDIT` |
| `Delete vHost` (`Trash2`) → `Delete Virtual Host` | Table Row / `ConfirmModal` | Verifies `SIGNATURE_HEADER`, moves to `.rmbak`, tests `nginx -t` (rolls back on error), unlinks backup, reloads Nginx (`DELETE /api/vhosts/:domain`) | `superadmin`, `operator`, `custom` (`vhosts`) | Confirmation modal; Audit: `VHOST_DELETE` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Create a Reverse Proxy for a Local Node.js or Docker App (with WebSocket & SSE)
1. Point your domain's DNS `A` record (e.g., `api.example.com`) to your VPS IPv4 address (`203.0.113.42`).
2. Open **Domains & Proxy** (`Alt+5` / `Ctrl+5`) and click **`Add Virtual Host`**.
3. **Step 1:** Enter `api.example.com`, select **`Reverse Proxy`**, and click **`Next`**.
4. **Step 2:** Either choose a running container from **`Pick from Running Docker Containers`** or enter `http://127.0.0.1:8085` (or just `8085`). Check the live Port Inspector badge, keep **`WebSocket Proxying`** and **`SSE Non-Buffering`** enabled, set **`Client Max Body Size`** (e.g., `100M` or `0` for unlimited), and click **`Next`**.
5. **Step 3:** Confirm the **Pre-Flight DNS Resolution Check** shows green. Check **`Automatically provision Let's Encrypt SSL Certificate`**, enter `admin@example.com`, and click **`Create Virtual Host`**.
6. NexusControl atomically stages `/etc/nginx/conf.d/nexus_vhost_api.example.com.conf`, passes `nginx -t`, reloads Nginx, provisions the Let's Encrypt certificate with HTTPS redirect, and displays `SSL Active (90d left)` in the table.

### Workflow 2: Edit an Existing Nginx vHost Safely in Monaco (With Automatic Rollback)
1. Click the **`View & Edit Nginx Config`** (`FileCode2`) icon on any domain row.
2. Modify directives directly in the theme-synced Monaco editor (for example, adding custom `proxy_set_header` rules, rate limits, or custom `location` blocks). The header displays an **`Unsaved changes`** badge.
3. Click **`Validate & Save`** (or press `Ctrl/Cmd + S`).
4. NexusControl writes a pre-change backup to `/tmp/nexus_nginx_<file>.<timestamp>.bak`, saves the edits, runs `nginx -t`, and reloads Nginx on success.
5. If you accidentally introduced a typo (such as a missing `;` or unknown directive), NexusControl automatically restores the original file from the `.bak` copy and displays the exact `nginx -t` error banner above the editor so you can correct it (or click **`Reset`** to revert editor text).

### Workflow 3: Temporarily Disable or Permanently Delete a Virtual Host
1. **Temporary Disable:** Click the green **`Status`** switch on the domain row. NexusControl renames `nexus_vhost_<domain>.conf` to `nexus_vhost_<domain>.conf.disabled`, runs `nginx -t`, and reloads Nginx. Click the switch again anytime to re-enable it.
2. **Permanent Delete:** Click the **`Delete vHost`** (trash) icon, review the confirmation modal, and click **`Delete Virtual Host`**. NexusControl verifies the file is NexusControl-managed, moves it to `.rmbak`, confirms `nginx -t` passes, permanently unlinks the backup, reloads Nginx, and logs `VHOST_DELETE`.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints
All endpoints are mounted under `/api/vhosts` behind `auth.authMiddleware` and `auth.requireRole(['superadmin', 'operator'], 'vhosts')`.

| Method | Endpoint | Additional Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/vhosts` | — | Lists all managed `nexus_vhost_*.conf` / `.conf.disabled` files enriched with parsed metadata and X.509 certificate expiry from `/etc/letsencrypt/live/` |
| `GET` | `/api/vhosts/server-ip` | — | Returns this server's detected public IPv4 (`{ publicIp }`, or `null`), shown in **Create Virtual Host**. Added in `v1.16.10` |
| `GET` | `/api/vhosts/dns-check/:domain` | — | Resolves DNS `A` records (`dns.resolve4`) and compares against dynamically detected server public IPv4 (`SERVER_PUBLIC_IP` → `api.ipify.org` → `ifconfig.me/ip` → `os.networkInterfaces()`, 15-min cache) |
| `GET` | `/api/vhosts/inspect-port?port=<N>` | — | Checks live port availability (`portInspector.checkPortAvailable`) and vHost allocations; returns `{ port, available, suggestedPort }` |
| `GET` | `/api/vhosts/next-port` | — | Returns `{ suggestedPort }` from `portInspector.findNextAvailablePort()` |
| `GET` | `/api/vhosts/:domain` | — | Reads raw Nginx configuration for a managed or brownfield domain (`readNginxConfigForDomain`) |
| `GET` | `/api/vhosts/:domain/config` | — | Explicit raw config reader used by `VHostConfigModal` (`{ domain, filePath, content, managed, enabled }`) |
| `PUT` | `/api/vhosts/:domain/config` | — | Validates and saves raw Nginx config with pre-change `/tmp` `.bak` backup, `nginx -t`, reload, and automatic rollback (`{ error, nginxStderr, rolledBack }` on HTTP `400`) |
| `POST` | `/api/vhosts` | `requireLicense()` | Creates a new virtual host (`proxy` \| `static` \| `redirect`) via atomic staging + `nginx -t` + reload; optionally triggers Certbot SSL |
| `PUT` | `/api/vhosts/:domain` | — | Updates a templated virtual host via atomic staging + `nginx -t` + rollback |
| `POST` | `/api/vhosts/:domain/toggle` | — | Toggles active/disabled state (`.conf` ↔ `.conf.disabled`) with `nginx -t` validation and rollback |
| `DELETE` | `/api/vhosts/:domain` | — | Safely removes a managed vHost (`.rmbak` backup → `nginx -t` → unlink → reload) |
| `POST` | `/api/vhosts/:domain/ssl` | — | Runs DNS pre-flight check (returns HTTP `422` with `isDnsWarning: true` unless `force: true`) and executes `certbot --nginx` |

### 5.2 Atomic Pipeline, Filesystem Paths & Audit Events
- **Config File Locations:**
  - Managed active: `/etc/nginx/conf.d/nexus_vhost_<domain>.conf`
  - Managed disabled: `/etc/nginx/conf.d/nexus_vhost_<domain>.conf.disabled`
  - Staging files (unlinked immediately after promote/rollback): `/tmp/nexus_vhost_stage.conf` and `/etc/nginx/conf.d/nexus_vhost_stage_<domain>.conf`
  - Pre-change backup during raw Monaco edits: `/tmp/nexus_nginx_<basename>.<timestamp>.bak` (stored outside `/etc/nginx/` so `nginx -t` never parses `.bak` files).
  - Brownfield search scope: `/etc/nginx/conf.d` and `/etc/nginx/sites-enabled` (symlinks verified to stay within `/etc/nginx/sites-available`).
- **Generated Reverse Proxy Defaults (`renderVHostTemplate`):**
  - Includes `location ^~ /.well-known/acme-challenge/ { allow all; root /var/www/html; }` on both HTTP and HTTPS server blocks so Let's Encrypt HTTP-01 renewals work even behind dotfile filters.
  - Sets `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `proxy_connect_timeout 60s`, `proxy_send_timeout 86400s`, `proxy_read_timeout 86400s` (or `300s` for App Hub profiles), optional WebSocket (`proxy_http_version 1.1`, `Upgrade`, `Connection "upgrade"`), and optional SSE (`proxy_buffering off`, `proxy_cache off`, `chunked_transfer_encoding off`).
  - HTTPS server blocks enable `http2 on;`, `ssl_protocols TLSv1.2 TLSv1.3;`, and automatic `301 https://$host$request_uri;` redirection from port `80`.
- **CLI Invocations (All via `execFile`, zero shell interpolation):**
  - `nginx -t`
  - `systemctl reload nginx` (fallback: `nginx -s reload`)
  - `certbot --nginx -d <domain> --non-interactive --agree-tos -m <email> --redirect` (`90s` timeout)
- **Audit Log Events (`auditLogger.logEvent`):**
  - `VHOST_CREATE`, `VHOST_UPDATE`, `VHOST_TOGGLE`, `VHOST_DELETE`, `NGINX_CONFIG_EDIT`, `SSL_ISSUE`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Unmanaged Config Protection:** `toggleVHost()` and `deleteVHost()` check the first 150 bytes of the file for `# Managed by NexusControl - Do Not Edit Manually Outside UI`. System files, default Nginx configs, and unmanaged panel vHosts cannot be toggled off or deleted through Domains & Proxy.
- **Strict Path & Symlink Sandboxing (`assertSafeNginxConfigPath`):** Rejects `..`, `/`, `\`, and null bytes in `:domain` parameters with HTTP `403`, and verifies both the path and `fs.realpathSync()` target remain strictly inside `/etc/nginx/conf.d`, `/etc/nginx/sites-enabled`, or `/etc/nginx/sites-available`.
- **Atomic Staging & Auto-Rollback:** Every create, update, raw Monaco edit, toggle, and delete backs up the previous file, validates via `nginx -t`, and restores the exact prior state automatically if validation or reload fails.
- **RFC Domain Validation:** All domain parameters must match `DOMAIN_REGEX` (`<= 253` chars, no whitespace or shell metacharacters).
- **Pre-Flight DNS Gate for SSL:** `POST /api/vhosts/:domain/ssl` verifies the domain's `A` record points to the host's public IPv4 before calling Certbot, returning HTTP `422` (`isDnsWarning: true`) to protect against Let's Encrypt rate-limit burn.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `Nginx syntax validation (nginx -t) failed — automatic rollback completed` | Typo, missing semicolon `;`, duplicate directive, or invalid upstream block entered in Monaco | Inspect the exact line number in the rose stderr `<pre>` banner, fix the directive in Monaco (or click **`Reset`**), and click **`Validate & Save`** again. Live traffic remained uninterrupted because the prior `.conf` was restored automatically. |
| `502 Bad Gateway` on AlmaLinux / RHEL even though upstream port works on `127.0.0.1` | SELinux enforcing mode blocks `httpd`/`nginx` outbound proxy connections by default | Run `sudo setsebool -P httpd_can_network_connect 1` via **Terminal** (`Alt+3`) so Nginx can proxy to local loopback ports. |
| `502 Bad Gateway` on any distro | Upstream application or Docker container is stopped or listening on a different port than `proxy_pass` | Verify the upstream target port in **App Manager** (`Alt+P`), **Docker** (`Alt+4`), or **Git Deployments** (`Alt+G`), and confirm the app binds `127.0.0.1:<port>` or `0.0.0.0:<port>`. |
| `conflicting server name "<domain>" on 0.0.0.0:80, ignored` | Another Nginx file in `/etc/nginx/conf.d` or `/etc/nginx/sites-enabled` declares the same `server_name` | Inspect the competing file via **Files** (`Alt+2`) or **Terminal** (`Alt+3`), disable/remove the duplicate `server_name`, and reload Nginx. |
| `bind() to 0.0.0.0:80 failed (98: Address already in use)` | Another web server (Apache `httpd`, Caddy, or a Docker container) is already bound to port `80` or `443` | Run `ss -tulpn \| grep -E ':80\|:443'` in **Terminal** (`Alt+3`) and stop the conflicting service before reloading Nginx. |
| `HTTP 402 Payment Required` when clicking `Create Virtual Host` | 14-day evaluation trial or commercial license has expired | Activate or renew a license under **License & Billing** (`Alt+L`); existing vHosts remain editable and operational. |
| DNS pre-flight check warns of IP mismatch (`HTTP 422`) when issuing SSL | DNS `A` record hasn't propagated, domain is proxied through Cloudflare orange-cloud, or `SERVER_PUBLIC_IP` needs explicit override | Wait for DNS propagation (or set Cloudflare DNS-only during HTTP-01 issuance), or set `SERVER_PUBLIC_IP=<your-ipv4>` in `/opt/NexusControl/backend/.env` and retry via **SSL & Certificates** (`Alt+S`). |
