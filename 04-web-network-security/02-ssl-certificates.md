# SSL & Certificates (Let's Encrypt / Certbot)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `ssl` (Aliases: `certificates`, `letsencrypt`)
- **Keyboard Shortcut:** `Alt+S` (or Spotlight `Cmd/Ctrl + K` → *SSL & Certificates*)
- **Category:** `04-web-network-security` — Edge Proxy, TLS, Firewall & VPN

---

## 1. Overview & Access Control

The **SSL & Certificates** module (`SSL & Let's Encrypt Engine`) automates TLS certificate provisioning, expiry monitoring, renewal, revocation, and Nginx HTTPS orchestration via native **Certbot** (`python3-certbot-nginx`) and Node.js `crypto.X509Certificate` inspection.

Key architectural capabilities verified in the live engine:
- **Unified Inventory:** Merges all NexusControl-managed Nginx virtual hosts with all host-level Certbot certificates under `/etc/letsencrypt/live/` (including standalone/brownfield certificates such as the panel's own domain).
- **Serialized Async FIFO Job Queue:** Every provisioning, renewal, and revocation request returns HTTP `202 Accepted` with a background `jobId` and runs serially inside an in-memory FIFO worker guarded by a `certbotBusy` lock and a hard `180s` execution timeout—preventing Certbot lockfile collisions and HTTP gateway timeouts.
- **Self-Healing Legacy Webroot Migration:** Automatically inspects `/etc/letsencrypt/renewal/<domain>.conf` for `authenticator = webroot`, badges affected domains as `Legacy Webroot`, and seamlessly migrates them to the `--nginx` authenticator on renewal (both proactively and reactively if a webroot `403`/`unauthorized` error occurs).
- **Direct Nginx Config Inspection:** Launches the shared atomic Monaco `VHostConfigModal` directly from any certificate row (managed or brownfield) with `nginx -t` validation and automatic rollback.

### Runtime Prerequisites
- `certbot` and `python3-certbot-nginx` installed on the host (if absent, NexusControl displays copyable APT/DNF install commands and falls back to native X.509 filesystem inspection).
- Public DNS `A` record pointing the target domain to the VPS's public IPv4 address.
- TCP port `80` (and `443` for HTTPS traffic) reachable through the host firewall (`ufw`/`firewalld`) and cloud security group so Let's Encrypt HTTP-01 ACME challenges succeed.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Automated Let's Encrypt provisioning, expiry tracking, serialized renewal/force-renewal, legacy webroot self-healing, revocation, and Nginx TLS config editing |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `custom` *(hidden from `viewer`)* |
| **Granular Policy (FGAC)** | `granular_policies.modules.security` (enforced on `/api/ssl`) |
| **Read vs. Write Permissions** | `superadmin`, `operator`, and `custom` users granted `security` have full access to all `/api/ssl/*` endpoints (read, provision, renew, revoke, and raw Nginx config edit). `viewer` accounts cannot see the tab and receive HTTP `403 Forbidden`. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `apt install certbot python3-certbot-nginx`, auto-renewal detected via `certbot.timer` or `/etc/cron.d/certbot`. **AlmaLinux/RHEL/Rocky:** `dnf install epel-release && dnf install certbot python3-certbot-nginx`, auto-renewal detected via `certbot-renew.timer` or `certbot.timer` or `/etc/cron.daily/certbot`. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Page Header & Top Action Controls
- **Title Block:** Heading **`SSL & Let's Encrypt Engine`** with version pill (`v1.14.4`), a pulsing **`<N> active job(s) in queue`** pill whenever background FIFO jobs are running, subtitle, and `Last synced: <time>` timestamp.
- **Header Buttons:**
  - **`Refresh`** (`Syncing...` while loading) — Refreshes `/api/ssl/status`, `/api/ssl/certificates`, and `/api/ssl/jobs`.
  - **`Renew All Certs`** *(shown when Certbot is installed)* — Enqueues a non-forced batch `certbot renew --non-interactive` job.
  - **`Issue Certificate`** *(emerald CTA, shown when Certbot is installed)* — Opens the **Issue Let's Encrypt SSL** modal.
- **Global Concurrency Lock:** Action buttons disable automatically while an issuance, renewal, or revocation request is being submitted.

### 2.2 Certbot Missing Fallback Banner & Active FIFO Jobs Banner
- **Certbot Missing Banner (conditional):** Appears automatically when `certbotStatus.isInstalled === false`, presenting copyable install commands for **Ubuntu / Debian (APT)** and **AlmaLinux / RHEL / Rocky (DNF)**.
- **Active SSL Jobs (Async FIFO Queue) Banner (conditional):** Appears whenever `activeJobs.length > 0`, displaying serialized job cards (`1 → 2 → 3` columns) with domain, job type (`provision`, `renew`, `force_renew`, `renew_all`, `revoke`), live status (`Queued in FIFO`, `Certbot Running`, `Completed` / `Migrated & Done`, `Skipped`, or `Failed`), short job ID, and live status message. Polled every **`2s`** until completion.

### 2.3 KPI Metric Strip (4 Cards)
Responsive `2`-column mobile / `4`-column `lg+` metric grid:
1. **`Total Domains`:** Combined count of managed Nginx vHosts and standalone host certificates.
2. **`HTTPS Secured`:** Count of secured domains plus `<N>% encryption coverage` percentage.
3. **`Expiring Soon`:** Count of certificates with `< 30 days remaining` (highlighted amber when `> 0`).
4. **`Auto-Renewal Daemon`:** Displays **`Active (certbot.timer)`** (emerald) or **`Inactive / Manual`** (zinc) alongside the detected `Certbot v<version>`.

### 2.4 Search & Status Filter Bar
- **Search Input:** Placeholder *"Search by domain name or SAN..."* — filters client-side against primary `domain` and all covered Subject Alternative Names (`domains[]`).
- **Filter Pills:** **`All (<N>)`**, **`Secured (<N>)`** (healthy active certs excluding expiring soon), **`Expiring Soon (<N>)`**, and **`Unsecured (<N>)`**.

### 2.5 Certificates Inventory Table
Horizontally scrollable table (`overflow-x-auto`) with 6 columns:
- **`Domain & vHost`:** Lock/Unlock icon, domain name with external link (`https://` or `http://`), optional purple **`Legacy Webroot`** pill (hover tooltip explains automatic Nginx migration on renewal), and subtitle showing either `vHost: <type> • Enabled | Disabled` or `Host / Standalone Certificate`.
- **`Security Status`:**
  - **`Secured (HTTPS)`** (emerald) — `daysRemaining >= 30`
  - **`Expiring Soon`** (amber) — `1 <= daysRemaining < 30`
  - **`Expired`** (rose) — `daysRemaining <= 0`
  - **`HTTP Only`** (zinc) — Managed vHost without an active certificate
- **`Expiry Countdown`:** Displays `<N> days left` (or `0 days` when expired) plus a proportional 90-day progress bar (`emerald` / `amber` / `rose`).
- **`Valid Until`:** Formatted expiry date (`YYYY / Mon / Day`) or `—`.
- **`Covered SANs`:** Comma-separated list of all domains/SANs embedded in the certificate.
- **`Actions`:**
  - **`Nginx`** (`FileCode2`) — Opens the shared Monaco `VHostConfigModal` (`endpointMode="ssl"`) to inspect or atomically edit the domain's Nginx `.conf` file.
  - *For Unsecured rows:* **`Issue SSL`** (emerald button, opens the Issue modal pre-filled with that domain).
  - *For Secured rows:*
    - **`Renew`** — Enqueues standard renewal (`certbot renew --cert-name <domain>`); skips cleanly if `> 30` days remain.
    - **`Force`** (amber `Zap` icon) — Opens the **Force Certificate Renewal** confirmation modal with Let's Encrypt rate-limit warning.
    - **`Revoke`** (rose `Trash2` icon) — Opens the **Revoke Certificate** confirmation modal.

### 2.6 Modals
1. **Issue Let's Encrypt SSL Modal:** Inputs for **Target Domain `*`** (pre-filled when clicked from a row) and **Administrator Email `*`**, pre-flight ACME verification notice, inline error display, and **`Issue & Activate SSL`**.
2. **Force Certificate Renewal Modal:** Explains `--force-renewal`, displays an amber **Let's Encrypt Rate Limits** callout warning about the **5 duplicate certificates per week** cap, and submits via **`Force Renew Now`**.
3. **Revoke Certificate Modal:** Explains irreversible ACME revocation, certificate file deletion, and Nginx downgrade to HTTP port `80`, confirmed via **`Revoke & Revert to HTTP`**.
4. **Nginx Config Viewer & Editor (`VHostConfigModal`):** Reuses the theme-synced Monaco editor (`nexus-dark` / `light`, `Ctrl/Cmd+S`) wired to `/api/ssl/nginx-config/:domain` with atomic `nginx -t` rollback.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Refresh` | Page Header | Re-fetches `/api/ssl/status`, `/api/ssl/certificates`, and `/api/ssl/jobs` | `superadmin`, `operator`, `custom` (`security`) | None |
| `Renew All Certs` | Page Header | Enqueues `POST /api/ssl/renew` (`{ force: false }`) for all due certs (`< 30d`) | `superadmin`, `operator`, `custom` (`security`) | Async FIFO job; Audit: `SSL_RENEW` |
| `Issue Certificate` / `Issue SSL` | Header / Unsecured Row | Opens **Issue Let's Encrypt SSL** modal | `superadmin`, `operator`, `custom` (`security`) | Modal form |
| `Issue & Activate SSL` | Issue Modal | Enqueues `POST /api/ssl/provision` (DNS check → `certbot certonly --nginx` → enable Nginx SSL → reload) | `superadmin`, `operator`, `custom` (`security`) | Async FIFO job; Audit: `SSL_PROVISION` |
| Search Input & Status Pills (`All`, `Secured`, `Expiring Soon`, `Unsecured`) | Filter Bar | Filters certificate table client-side by domain, SAN, or security state | `superadmin`, `operator`, `custom` (`security`) | None |
| `Nginx` (`FileCode2`) | Table Row | Opens Monaco `VHostConfigModal` (`GET`/`PUT /api/ssl/nginx-config/:domain`) | `superadmin`, `operator`, `custom` (`security`) | Audit on save: `NGINX_CONFIG_EDIT` |
| `Renew` | Secured Table Row | Enqueues `POST /api/ssl/renew` (`{ domain, force: false }`); auto-migrates `Legacy Webroot` certs to `--nginx` | `superadmin`, `operator`, `custom` (`security`) | Async FIFO job; Audit: `SSL_RENEW` |
| `Force` → `Force Renew Now` | Secured Row / Force Modal | Enqueues `POST /api/ssl/renew` (`{ domain, force: true }`) passing `--force-renewal` | `superadmin`, `operator`, `custom` (`security`) | Rate-limit modal; Audit: `SSL_RENEW` |
| `Revoke` → `Revoke & Revert to HTTP` | Secured Row / Revoke Modal | Enqueues `DELETE /api/ssl/:domain` (revokes + deletes cert, reverts vHost to port `80`, reloads Nginx) | `superadmin`, `operator`, `custom` (`security`) | Destructive modal; Audit: `SSL_REVOKE` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Issue a Let's Encrypt Certificate for an Existing Nginx Domain
1. Verify your domain's DNS `A` record points to your server's public IPv4 (`203.0.113.42`) and port `80`/`443` is allowed in **Firewall & Shield** (`Alt+F`).
2. Open **SSL & Certificates** (`Alt+S`) and locate your unsecured domain (status **`HTTP Only`**), or click **`Issue Certificate`** in the top-right header.
3. Click **`Issue SSL`** on the domain row (domain pre-fills automatically).
4. Enter a valid **Administrator Email** (e.g., `admin@example.com`) and click **`Issue & Activate SSL`**.
5. Monitor the **Active SSL Jobs (Async FIFO Queue)** card as it transitions from `Queued in FIFO` → `Certbot Running` → `Completed`. NexusControl runs `certbot certonly --nginx`, enables HTTP/2 + `301` HTTPS redirection on the vHost (creating a default proxy vHost if none existed), reloads Nginx, and updates the row to **`Secured (HTTPS)`** (`90 days left`).

### Workflow 2: Check Renewal Status, Self-Heal Legacy Webroot, or Force Renew
1. **Standard Renewal Check:** Click **`Renew`** on a domain (or **`Renew All Certs`** in the header). If the certificate has more than `30` days remaining, Certbot exits safely and NexusControl displays a **`Skipped`** warning toast without consuming Let's Encrypt rate limits.
2. **Auto-Migrating a Legacy Webroot Certificate:** If a row displays the purple **`Legacy Webroot`** badge, simply click **`Renew`**. NexusControl detects `authenticator = webroot` in `/etc/letsencrypt/renewal/<domain>.conf`, automatically runs `certbot certonly --nginx -d <domain> --non-interactive --force-renewal`, reloads Nginx, and displays **`Migrated & Done`**.
3. **Force Renewal (Key Rotation / Recovery):** Click **`Force`** (`Zap`), review the Let's Encrypt 5-duplicates/week rate-limit warning, and click **`Force Renew Now`**.
4. **Testing Auto-Renewal Safely (`--dry-run`):** To simulate renewal against Let's Encrypt's staging environment without touching production certificates, open **Terminal** (`Alt+3`) and run `sudo certbot renew --dry-run`.

### Workflow 3: Inspect SANs / Nginx Config & Cleanly Revoke an Unused Certificate
1. Review the **`Covered SANs`** and **`Valid Until`** columns in the table, or click **`Nginx`** on any row to inspect `ssl_certificate` / `ssl_certificate_key` directives directly in Monaco.
2. To remove TLS from a domain cleanly, click **`Revoke`** on that row.
3. Read the confirmation dialog and click **`Revoke & Revert to HTTP`**.
4. NexusControl runs `certbot revoke --cert-path <cert> --delete-after-revoke --non-interactive`, downgrades the Nginx virtual host back to HTTP port `80` (`vhostEngine.disableSsl`), reloads Nginx so Nginx never fails on missing PEM files, and records `SSL_REVOKE` in the audit ledger.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints & Polling
All endpoints are mounted under `/api/ssl` behind `auth.authMiddleware` and `auth.requireRole(['superadmin', 'operator'], 'security')`.

| Method | Endpoint | HTTP Status / Polling | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/ssl/status` | `200` (on load / refresh) | Returns `{ isInstalled, autoRenewActive, version, isBusy }` |
| `GET` | `/api/ssl/certificates` | `200` (on load / refresh / job completion) | Merges `sslEngine.getCertificates()` with `vhostEngine.listVHosts()` and computes `stats` (`totalDomains`, `securedCount`, `expiringCount`, `unsecuredCount`) |
| `GET` | `/api/ssl/jobs` | `200` (on load / refresh) | Lists active and recent (last 1 hour) in-memory FIFO jobs |
| `GET` | `/api/ssl/jobs/:jobId` | `200` (polled every `2s` while active) | Returns live job state (`queued` \| `running` \| `completed` \| `skipped` \| `failed`), `selfHealed`, `message`, `error`, and last `2000` chars of `output` |
| `GET` | `/api/ssl/nginx-config/:domain` | `200` / `404` / `403` | Resolves and reads active Nginx `.conf` (managed or brownfield) via `vhostEngine.readNginxConfigForDomain()` |
| `PUT` | `/api/ssl/nginx-config/:domain` | `200` / `400` (`rolledBack`) | Atomically saves raw Nginx edits with `/tmp` `.bak` backup, `nginx -t`, reload, and rollback; logs `NGINX_CONFIG_EDIT` |
| `POST` | `/api/ssl/provision` | `202 Accepted` (`{ jobId }`) | Enqueues `provision` job (`{ domain, email, force }`) |
| `POST` | `/api/ssl/renew` | `202 Accepted` (`{ jobId }`) | Enqueues `renew` (when `domain` provided) or `renew_all` (when omitted) job (`{ domain?, force? }`) |
| `DELETE` | `/api/ssl/:domain` | `202 Accepted` (`{ jobId }`) | Enqueues `revoke` job for `:domain` |

### 5.2 Filesystem Paths, CLI Commands & Audit Events
- **Certificate & Renewal Paths:**
  - Live certificates (`LETSENCRYPT_LIVE_DIR`): `/etc/letsencrypt/live/<domain>/fullchain.pem`, `cert.pem`, and `privkey.pem`.
  - Renewal configs (`LETSENCRYPT_RENEWAL_DIR`): `/etc/letsencrypt/renewal/<domain>.conf`.
  - Auto-renewal detection checks (in order): `systemctl is-active certbot.timer` → `systemctl is-active certbot-renew.timer` → `/etc/cron.d/certbot` → `/etc/cron.daily/certbot`.
- **CLI Commands Executed via `execFile` (Argument Arrays — Zero Shell Interpolation for Certbot):**
  - Version & inventory: `certbot --version`, `certbot certificates` (`30s` timeout; falls back to native `crypto.X509Certificate` scan of `/etc/letsencrypt/live/`).
  - Provisioning: `certbot certonly --nginx --non-interactive --agree-tos -m <email> -d <domain>` (`180s` timeout), followed by `vhostEngine.enableSsl(domain)` and `vhostEngine.reloadNginx()`.
  - Renewal (single / all): `certbot renew --cert-name <domain> --non-interactive [--force-renewal]` or `certbot renew --non-interactive [--force-renewal]` (`180s` timeout), followed by `vhostEngine.reloadNginx()` only if a certificate actually renewed.
  - Legacy webroot self-heal: `certbot certonly --nginx -d <domain> --non-interactive --force-renewal` (`180s` timeout).
  - Revocation: `certbot revoke --cert-path <certPath> --delete-after-revoke --non-interactive` (`180s` timeout), followed by `vhostEngine.disableSsl(domain)` and `vhostEngine.reloadNginx()`.
- **Audit Log Events (`auditLogger.logEvent`):**
  - `SSL_PROVISION` (`targetResource: ssl:<domain>`, records `domain`, `email`, `success`, and `error` on failure).
  - `SSL_RENEW` (`targetResource: ssl:<domain>` or `ssl:all`, records `force`, `renewed`, `skipped`, `selfHealed`, `success`).
  - `SSL_REVOKE` (`targetResource: ssl:<domain>`, records `domain`, `success`).
  - `NGINX_CONFIG_EDIT` (when saving edits via the integrated Monaco modal).

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict Input Validation:** All domains must pass `vhostEngine.isValidDomain()` (RFC-compliant, max `253` chars, zero shell metacharacters) and all emails must pass `sslEngine.isValidEmail()` (max `254` chars, rejecting `; & \` $ | \s < > \`).
- **Single-Concurrency FIFO Serialization & `180s` Timeout:** Prevents concurrent Certbot processes from corrupting `/var/lib/letsencrypt/.certbot.lock` or hanging indefinitely. Direct calls hitting an active lock receive HTTP `409 Conflict` (`isBusy: true`).
- **Pre-Flight DNS Verification:** Before invoking Certbot during provisioning, NexusControl checks `dns.resolve4(domain)` against the VPS's public IPv4 to prevent wasted Let's Encrypt failed-validation attempts.
- **Safe HTTP Downgrade on Revocation:** Revoking a certificate always downgrades the domain's Nginx vHost to HTTP port `80` before reloading Nginx, preventing broken `ssl_certificate` references from crashing Nginx.
- **Rate-Limit Guardrails:** Standard **`Renew`** never passes `--force-renewal`, respecting Let's Encrypt's 30-day renewal window; **`Force`** requires an explicit confirmation modal detailing the 5-duplicates/week cap.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `Certbot & ACME Client Not Detected on Host` banner | `certbot` or `python3-certbot-nginx` is not installed | Copy and run the APT (Debian/Ubuntu) or DNF (AlmaLinux/RHEL) install snippet in **Terminal** (`Alt+3`), then click **`Refresh`**. |
| `DNS A-record for <domain> does not point to this server` | DNS has not propagated, points to another host, or is proxied behind Cloudflare orange-cloud | Point the `A` record directly to your VPS IPv4 (`203.0.113.42`), temporarily switch Cloudflare to **DNS Only** for initial HTTP-01 issuance, or set `SERVER_PUBLIC_IP` in `/opt/NexusControl/backend/.env` if behind NAT. |
| HTTP-01 ACME challenge fails (`Connection refused`, `Timeout during connect`, or `403`) | Port `80` blocked by UFW/firewalld or cloud security group, or legacy webroot mismatch | Open TCP port `80` and `443` in **Firewall & Shield** (`Alt+F`) and your cloud provider firewall. For `Legacy Webroot` certs, click **`Renew`** to trigger automatic `--nginx` migration. |
| `too many certificates (5) already issued for this exact set of domains` | Let's Encrypt rate limit hit (5 duplicate certs/week or 50 certs per registered domain/week) | Avoid repeated **`Force`** renewals. Wait for the rolling rate-limit window to reset, and use `sudo certbot renew --dry-run` in **Terminal** (`Alt+3`) when testing renewal behavior. |
| `Auto-Renewal Daemon` shows `Inactive / Manual` | Neither `certbot.timer` nor `certbot-renew.timer` (nor `/etc/cron.d/certbot`) is active | Enable the systemd timer in **Terminal** (`Alt+3`): `sudo systemctl enable --now certbot.timer` (Ubuntu/Debian) or `sudo systemctl enable --now certbot-renew.timer` (AlmaLinux/RHEL). |
| Certbot succeeded, but Nginx reload failed | Pre-existing syntax issue in another Nginx `.conf` file | Click **`Nginx`** on the affected row (or run `nginx -t` in **Terminal**, `Alt+3`) to inspect and fix the syntax error; `VHostConfigModal` validates via `nginx -t` on save. |
| `Certbot operation timed out` | Outbound HTTPS to `acme-v02.api.letsencrypt.org` or inbound port `80` stalled for `180s` | Verify host DNS/outbound internet access and port `80` reachability, then retry once the FIFO queue clears. |
