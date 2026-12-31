# Installation, Login & Multi-Step Authentication

- **NexusControl Version:** `v1.16.10`
- **Route / Entry Surface:** `AuthGate` (rendered automatically when unauthenticated), `TwoFactorBanner`, `TwoFactorModal`, and host provisioning scripts (`install.sh`, `scripts/stabilize-vps.sh`, `health.sh`)
- **Keyboard Shortcut:** N/A (Pre-authentication gate; `Enter` submits active step)
- **Category:** `00-getting-started`

---

## 1. Overview & Access Control

This guide covers end-to-end provisioning of NexusControl on a Linux VPS via `install.sh`, first-boot SuperAdmin and Trial/License initialization, and the 3-step Defense-in-Depth authentication gate (`AuthGate`) protecting every panel session.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Automated zero-bloat VPS provisioning (`systemd`, Node.js 22, Nginx, Certbot, Docker, OOM stabilization) and multi-layer session authentication (IP Whitelist → Password → TOTP 2FA → Email OTP) |
| **Supported Operating Systems** | **Ubuntu** `22.04` / `24.04` / `26.04+`, **Debian** `11` / `12+`, **AlmaLinux / RHEL / Rocky Linux** `9` / `10+` (`x86_64` and `aarch64` / ARM64) |
| **System Prerequisites** | Root privileges (`root` or `sudo`), **`systemd` as PID 1** (`/run/systemd/system` required by `install.sh`), **Node.js `22+`** (auto-installed via NodeSource if missing/older), and `>= 2 GB` free disk space (`>= 12 GB` recommended for automatic 4 GB swapfile) |
| **Initial Bootstrap Account** | First boot seeds SuperAdmin username **`admin`** (`role: 'superadmin'`, `two_factor_enabled = 0`) into SQLite `users` using `ADMIN_PASSWORD` from `backend/.env` (auto-generated 16-char password if `--password` is omitted; fallback `nexus2026!` only if `.env` lacks `ADMIN_PASSWORD`) |
| **License & Trial First-Boot Behavior** | **With `--license-key`:** `install.sh` downloads the pre-built commercial tarball (skipping on-server `vite build`), writes `LICENSE_KEY` + `LICENSE_SERVER_URL` into `backend/.env`, and `licenseEngine.js` auto-activates the Ed25519 `NX1.*` license on first boot.<br>**Without `--license-key`:** `install.sh` starts a **14-day Trial** (full feature set) and installs the same verified release. The server needs outbound HTTPS during installation. |
| **Perimeter Access Control** | `ipWhitelistMiddleware` runs before every route (except public `/api/webhooks/git/*` and `/api/webhooks/docker/*`). Loopback (`127.0.0.1`, `::1`, `localhost`) is always allowed; external access is governed by `ALLOWED_IPS`. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Automated Installer (`install.sh`) & Provisioning Pipeline

#### One-Line Commercial Install
```bash
# Interactive installation
curl -fsSL https://license.nexusctl.com/install.sh | sudo bash

# Non-interactive installation with domain, SSL, and commercial license key
curl -fsSL https://license.nexusctl.com/install.sh | sudo bash -s -- \
  --domain panel.example.com \
  --email admin@example.com \
  --license-key "<LICENSE_KEY>" \
  --allow-all \
  --non-interactive
```

#### Supported CLI Flags (`install.sh`)
| Flag | Default | Behavior |
| --- | --- | --- |
| `--domain <fqdn>` | *(empty — IP-only)* | Configures `/etc/nginx/conf.d/<fqdn>.conf` reverse proxy and binds backend to `HOST=127.0.0.1`. When omitted, backend binds `0.0.0.0` and serves directly on `http://<PUBLIC_IP>:<PORT>`. |
| `--email <email>` | *(empty)* | Sets `ADMIN_EMAIL` in `backend/.env` (used for Let's Encrypt registration, Email OTP, and alerts). |
| `--password <pass>` | Auto-generated 16-char random string | Sets initial `ADMIN_PASSWORD` for user `admin`. |
| `--port <port>` | `8787` | Sets backend listen `PORT` (validated `1..65535`). |
| `--allow-all` | Off (prompts to restrict to SSH IP) | Sets `ALLOWED_IPS="0.0.0.0/0"` without prompting. |
| `--no-ssl` | Off | Skips Certbot / Let's Encrypt provisioning (HTTP-only or IP-only). |
| `--no-docker` | Off | Skips Docker CE (`docker-ce`, `docker-ce-cli`, `containerd.io`) installation. |
| `--license-key <key>` | *(empty — starts the 14-day trial)* | Authenticates against the release server (`X-License-Key`, automatically extracting `license_id` if given a full `NX1.*` token), downloads and SHA-256 verifies the pre-built release tarball, skips `vite build`, and writes `LICENSE_KEY` into `backend/.env` for first-boot auto-activation. |
| `--license-server <url>` | `https://license.nexusctl.com` (or `$NEXUS_LICENSE_SERVER`) | Overrides the commercial license and release server base URL. |
| `--non-interactive` | Off | Runs unattended with zero TTY prompts. |
| `-h`, `--help` | — | Prints CLI usage and exits `0`. |

#### What `install.sh` Configures Automatically
1. **Re-Install & Data Preservation Guards:** If `/opt/NexusControl/backend/server.js` and `update.sh` already exist, redirects automatically to `update.sh`. If preserved `.env`, `metrics.db*`, or `nexus_audit.log` files remain from a non-purge uninstall, stages and restores them intact, and reuses the saved `LICENSE_KEY` unless you pass a new one. License or trial access is checked **before** any existing file is moved or removed.
2. **Pre-Flight Checks & Logging:** Captures all installer output to `/var/log/nexuscontrol-install.log` (`chmod 0600`), verifies `systemd` as PID 1, checks disk space (`< 2048 MB` warning), and prompts to create a 2 GB `/swapfile.nexus` on low-RAM hosts (`< 1536 MB` RAM & `< 512 MB` swap) when running interactively.
3. **OS Toolchain, Node.js 22 & Docker CE:** Installs `curl`, `ca-certificates`, `git`, `nginx`, `certbot`, `python3-certbot-nginx`, `zstd`, `wireguard`/`wireguard-tools`, `iptables`, build tools (`build-essential` or `gcc`/`gcc-c++`/`make`), `python3`, `tar`, `gzip`, `procps`/`procps-ng`, `openssl`, Node.js 22 LTS (via NodeSource), and Docker CE (unless `--no-docker`).
4. **Directory & Secret Scaffolding:**
   - Application root: `/opt/NexusControl` (`.trash`, `.uploads`, executable `0755` scripts).
   - Root-only backup vault: `/opt/nexus_backups` (`chmod 0700`).
   - Environment file: `/opt/NexusControl/backend/.env` (`chmod 0600`, symlinked to `/opt/NexusControl/.env`) with randomly generated 32-byte hex `JWT_SECRET` and `BACKUP_ENCRYPTION_KEY`.
   - Kernel WireGuard forwarding: `/etc/sysctl.d/99-nexuscontrol-vpn.conf` (`net.ipv4.ip_forward=1`).
5. **Dependencies, Systemd Daemon & VPS OOM Stabilization:**
   - Runs `npm install --omit=dev` in `backend/` (and rebuilds `node-pty`/`bcrypt`). Skips frontend `npm install` + `vite build` whenever a pre-built `frontend/dist/index.html` is present from the commercial tarball.
   - Writes `/etc/systemd/system/nexuscontrol.service` (`User=root`, `ExecStart=/usr/bin/node server.js`, `Environment=NODE_ENV=production`, `Restart=always`, `RestartSec=5`, `LimitNOFILE=65536`).
   - Invokes **`scripts/stabilize-vps.sh --no-restart`** idempotently: creates a 4 GB `/swapfile` (if `>= 12 GB` free on `/`) or 2 GB `/swapfile` (if `6–11 GB` free) + persists `vm.swappiness=10` in `/etc/sysctl.d/99-nexuscontrol-swap.conf`, writes `/etc/systemd/system/nexuscontrol.service.d/oom-protect.conf` (`OOMScoreAdjust=-500`), and installs/tunes `earlyoom` (`/etc/default/earlyoom` or `/etc/sysconfig/earlyoom`) to protect core daemons (`systemd`, `sshd`, `dockerd`, `containerd`, `nginx`, `mariadbd`, `postgres`) while targeting runaway build processes (`node`, `npm`, `jest`, `vite`, `esbuild`, `tsserver`).
6. **Firewall, SELinux, Nginx & SSL:** Opens `80/tcp`, `443/tcp`, `51820/udp` (and `${PANEL_PORT}/tcp` in IP-only mode) if UFW or `firewalld` is active; sets SELinux `httpd_can_network_connect=1` on Enforcing RHEL/AlmaLinux; deploys `/etc/nginx/conf.d/<domain>.conf` with `client_max_body_size 0`, WebSocket headers, and `proxy_buffering off`; runs `certbot --nginx --redirect` (unless `--no-ssl`); and verifies `http://127.0.0.1:<PORT>/health`.

### 2.2 Authentication Gate (`AuthGate.jsx`) {#auth-gate}
A centered, single-card login surface (`max-w-md`) styled with Precision Infrastructure Light/Dark tokens (`bg-[#FAFAFA] dark:bg-[#09090B]` canvas, `bg-[#FFFFFF] dark:bg-[#111114]` card, responsive `px-4` padding on mobile) and subtle cyan/emerald ambient glows.

- **Brand Header:** Geometric `NexusLogo`, **`NexusControl`** title with **`Precision`** pill, and subtitle *"Defense-in-Depth Operations Gate"*.
- **3-Step Pipeline Indicator:** Visual progress strip across the top of the card: `1 Password ── 2 TOTP 2FA ── 3 Email OTP` (completed/active steps highlighted in emerald).
- **Error Callout:** Rose alert banner shown inline on invalid credentials, expired challenge, rate-limit `429`, or SMTP dispatch failure.
- **Step 1 — Primary Credentials (`step === 1`):**
  - **Username** text input (pre-filled with `admin`).
  - **Password** masked input (`autoFocus`).
  - Submit button **`Proceed to 2FA`** (note: when the account does not have 2FA enabled and `TOTP_ENFORCED !== 'true'`, submitting Step 1 completes login immediately and opens the dashboard).
  - Caption note beneath the button referencing brute-force rate limiting.
- **Step 2 — Authenticator TOTP (`step === 2`, shown when 2FA is active):**
  - Header **`Step 2: Authenticator TOTP`** with **`6-Digit Code`** badge.
  - Centered numeric 6-digit input (`maxLength={6}`, non-digits stripped automatically) with helper hint for Google Authenticator, Authy, or password managers.
  - **`Back`** button (resets to Step 1) and **`Verify 2FA Token`** primary button.
  - *(Note: Static TOTP backup/recovery codes are not implemented in `v1.16.7`; see Section 6.2 for SSH recovery steps.)*
- **Step 3 — Perimeter Email Verification (`step === 3`, shown after Step 2 on unrecognized client IPs when `EMAIL_OTP_ENFORCED !== 'false'`):**
  - Header **`Step 3: Perimeter Email Verification`** with **`10m Expiry`** badge.
  - Sky-blue info callout displaying the masked destination address (e.g., `a***n@example.com`).
  - Centered 6-digit numeric OTP input, **`Cancel`** button (restarts from Step 1 to generate a new challenge), and **`Authorize Session`** button. *(Note: There is no dedicated resend button/cooldown timer in `v1.16.7`; clicking `Cancel` and re-authenticating issues a fresh 6-digit code.)*
- **Security Footer:** Displays **`IP Whitelist Enforced`** with shield icon and **`Defense-in-Depth`**.

### 2.3 Post-Login 2FA Onboarding (`TwoFactorBanner.jsx` & `TwoFactorModal.jsx`) {#two-factor-onboarding}
- **SuperAdmin 2FA Banner:** Displayed at the top of the main viewport exclusively for `superadmin` accounts when `two_factor_enabled === false` (`Security Action Required: Two-Factor Authentication is Disabled`, `High Priority` badge, **`Enable 2FA`** CTA, and per-session dismiss `X` stored in `sessionStorage['nx_dismiss_2fa_banner']`).
- **2FA Setup Modal (`TwoFactorModal`):** Accessible from the banner or the `2FA DISABLED` / `2FA ACTIVE` badge in the Overview `HeaderProfile`. Walks through **Step 1: Scan with Authenticator App** (QR code data URL), **Step 2: Or enter key manually** (Base32 secret + Copy button), and **Step 3: Enter 6-digit confirmation code** with **`Verify & Activate 2FA`**.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Proceed to 2FA`** | `AuthGate` Step 1 | Calls `POST /api/auth/step1` (`{ username, password }`); either signs in directly (`COMPLETE`) or advances to Step 2 (`2FA_REQUIRED`) | Public (whitelisted IP) | Logs `AUTH_LOGIN_SUCCESS`, `AUTH_STEP1_SUCCESS`, or `AUTH_STEP1_FAILED` |
| **`Verify 2FA Token`** | `AuthGate` Step 2 | Calls `POST /api/auth/step2-2fa` (`{ tempToken, totpCode }`); completes login for verified IPs / non-enforced email OTP, or dispatches 6-digit Email OTP | Pending Step 1 challenge | Logs `AUTH_LOGIN_SUCCESS` or `AUTH_2FA_FAILED` |
| **`Authorize Session`** | `AuthGate` Step 3 | Calls `POST /api/auth/step3-email-otp` (`{ tempToken, emailOtp }`); adds client IP to `verifiedIps` and issues JWT | Pending Step 2 challenge | Logs `AUTH_LOGIN_SUCCESS` or `AUTH_EMAIL_OTP_FAILED` |
| **`Back` / `Cancel`** | `AuthGate` Steps 2 & 3 | Clears `tempToken`, inputs, and errors and returns to Step 1 | Public | None |
| **`Enable 2FA`** / **`2FA DISABLED`** | `TwoFactorBanner` / `HeaderProfile` | Opens `TwoFactorModal` and calls `GET /api/auth/2fa/setup` to generate a fresh TOTP secret + QR code | Any authenticated user (banner is `superadmin` only) | None |
| **`Verify & Activate 2FA`** | `TwoFactorModal` | Calls `POST /api/auth/2fa/enable` (`{ secret, code }`), validates the 6-digit TOTP code, and persists `two_factor_enabled = 1` in SQLite | Any authenticated user | Logs `2FA_ENABLED` |
| **Disable 2FA API** | `POST /api/auth/2fa/disable` | Clears `two_factor_enabled = 0` and `totp_secret = NULL` for the current authenticated user | Any authenticated user | Logs `2FA_DISABLED` |
| **Sign Out (`LogOut` icon)** | `HeaderProfile` & Sidebar | Calls `POST /api/auth/logout` (blacklists current JWT in memory), closes SSE stream, clears `localStorage['nx_token']`, returns to `AuthGate` | Any authenticated user | Logs `AUTH_LOGOUT` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Fresh VPS Installation & First Login
1. SSH into your clean Ubuntu, Debian, or AlmaLinux/RHEL VPS as `root` (or a sudo-enabled user).
2. Run the official installer.

   **Free 14-day trial (no key or account needed).** Press `Enter` when asked for a license key:
   ```bash
   curl -fsSL https://license.nexusctl.com/install.sh | sudo bash
   ```
   **With a license key and a domain:**
   ```bash
   curl -fsSL https://license.nexusctl.com/install.sh | sudo bash -s -- \
     --domain panel.example.com \
     --email admin@example.com \
     --license-key "<LICENSE_KEY>"
   ```
3. Record the **Dashboard URL**, username (`admin`), and **Initial Password** printed at the end of installation. Immediately back up `BACKUP_ENCRYPTION_KEY` from `/opt/NexusControl/backend/.env` into a password manager.
4. Verify service health from the shell:
   ```bash
   /opt/NexusControl/health.sh
   ```
   Confirm `✅ ALL SYSTEMS GO: NexusControl is healthy.`
5. Open your Dashboard URL in a browser, enter `admin` and the initial password on `AuthGate` Step 1, and click **`Proceed to 2FA`**. Because `two_factor_enabled` defaults to `0`, you will land directly on the **Overview** screen.

### Workflow 2: Enabling TOTP 2FA & Verifying Email OTP Behavior
1. After signing in as `admin`, click **`Enable 2FA`** on the amber security banner (or click **`2FA DISABLED`** in the Overview header).
2. Scan the QR code with Google Authenticator, 1Password, Authy, or Apple Keychain (or click **`Copy`** to enter the Base32 secret manually).
3. Enter the current 6-digit code in **Step 3** and click **`Verify & Activate 2FA`**. Confirm the badge changes to **`2FA ACTIVE`**.
4. *(Optional SMTP Setup for Step 3 Email OTP):* Ensure `ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` are configured in `/opt/NexusControl/backend/.env` (or set `EMAIL_OTP_ENFORCED=false` if you only want Password + TOTP without Email OTP on new IPs), then run `sudo systemctl restart nexuscontrol`.
5. Click **Sign Out** and log back in to verify the full multi-step challenge (`Password` → `TOTP 2FA` → `Email OTP` on first login from a new IP).

### Workflow 3: Signing Out & Rotating / Invalidating All Active Sessions
- **Single-Browser Sign Out:** Click the **Sign Out** (`LogOut`) button in the Overview header or sidebar. NexusControl sends `POST /api/auth/logout`, adds the current token to `revokedTokens`, closes the SSE stream, and removes `nx_token` from `localStorage`.
- **Force-Invalidate All Active Sessions Host-Wide:**
  1. Generate a new 32-byte hex secret on the VPS: `openssl rand -hex 32`.
  2. Replace `JWT_SECRET="<NEW_SECRET>"` in `/opt/NexusControl/backend/.env` (`chmod 0600`).
  3. Restart the daemon: `sudo systemctl restart nexuscontrol`. Every previously issued JWT immediately fails signature verification with HTTP `401`.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 Authentication REST Endpoints (`backend/server.js` & `backend/auth.js`)

| Method | Endpoint | Middleware | Request Body | Response Schema |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/step1` *(legacy alias: `/api/auth/login`)* | `ipWhitelistMiddleware`, `authLimiter` | `{ username?: string, password: string }` (`username` defaults to `'admin'`) | Direct login (`200`): `{ success: true, step: 'COMPLETE', token, user: { id, username, role, two_factor_enabled } }`<br>2FA needed (`200`): `{ success: true, step: '2FA_REQUIRED', tempToken, username }`<br>Failure (`401`): `{ error }` |
| `POST` | `/api/auth/step2-2fa` | `ipWhitelistMiddleware`, `authLimiter` | `{ tempToken: string, totpCode: string }` | Verified IP / Email OTP disabled (`200`): `{ success: true, step: 'COMPLETE', token, user }`<br>New IP (`200`): `{ success: true, step: 'EMAIL_OTP_REQUIRED', tempToken, maskedEmail }`<br>SMTP failed (`500`): `{ error, tempToken, step: 'EMAIL_OTP_REQUIRED', maskedEmail }` (OTP printed to journal) |
| `POST` | `/api/auth/step3-email-otp` | `ipWhitelistMiddleware`, `authLimiter` | `{ tempToken: string, emailOtp: string }` | Success (`200`): `{ success: true, step: 'COMPLETE', token, user }`<br>Failure (`401`): `{ error }` |
| `GET` | `/api/auth/check` | `ipWhitelistMiddleware`, `authMiddleware` | None | `200`: `{ authenticated: true, user }` (live role & 2FA state refreshed from SQLite) |
| `POST` | `/api/auth/logout` | `ipWhitelistMiddleware`, `authMiddleware` | None | `200`: `{ success: true }` (revokes presented Bearer JWT in memory) |
| `GET` | `/api/auth/2fa/setup` | `ipWhitelistMiddleware`, `authMiddleware` | None | `200`: `{ success: true, secret, otpUri, qrCodeDataUrl }` |
| `POST` | `/api/auth/2fa/enable` | `ipWhitelistMiddleware`, `authMiddleware` | `{ secret: string, code: string }` | `200`: `{ success: true, message }` or `400` if invalid TOTP |
| `POST` | `/api/auth/2fa/disable` | `ipWhitelistMiddleware`, `authMiddleware` | None | `200`: `{ success: true, message }` |
| `GET` | `/health` | `ipWhitelistMiddleware` *(loopback always allowed)* | None | `200`: `{ status: 'ok', uptime, timestamp }` |

### 5.2 Cryptographic, Session & Rate-Limit Internals

- **Password Hashing:** `bcrypt` (`bcrypt.hashSync(password, 10)` — 10 salt rounds) stored in `users.password_hash` inside `/opt/NexusControl/backend/metrics.db`.
- **JWT Token Format, Storage & TTL:**
  - Signed with `jsonwebtoken` (`HS256`) using `JWT_SECRET` (fallback `SESSION_SECRET`).
  - Default TTL: `JWT_EXPIRES_IN` = **`24h`**.
  - **Client Storage:** Stored in browser `localStorage` under key `nx_token` (NexusControl does **not** set `Set-Cookie` headers from auth endpoints; API calls use `Authorization: Bearer <token>`, and SSE/WebSocket streams pass `?token=<jwt>`). `authMiddleware` also accepts a cookie named `nx_token` if sent by a custom client.
  - **Challenge TTLs:** Step 1 → Step 2 `tempToken` expires in **5 minutes** (`300000 ms`); Step 3 Email OTP expires in **10 minutes** (`600000 ms`). Expired challenges are swept every `60s`.
- **Brute-Force Rate Limiter (`authLimiter` in `backend/server.js`):**
  - Enforced on `/api/auth/step1`, `/api/auth/login`, `/api/auth/step2-2fa`, and `/api/auth/step3-email-otp`.
  - **Window & Limit:** `20` requests per `15` minutes per non-loopback IP (loopback `127.0.0.1` / `::1` is skipped; returns HTTP `429` with `RateLimit-*` standard headers).
- **IP Whitelist Resolution (`backend/ipWhitelist.js`):**
  - Resolves client IP in priority order: first entry in `X-Forwarded-For` → `X-Real-IP` → `req.socket.remoteAddress`, stripping any `::ffff:` IPv6-mapped IPv4 prefix.
  - Always permits `127.0.0.1`, `::1`, `localhost`; permits all external IPs when `ALLOWED_IPS` includes `0.0.0.0/0`, `*`, or `all`.
- **Auth Audit Ledger Events:**
  - `AUTH_STEP1_SUCCESS`, `AUTH_STEP1_FAILED`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_2FA_FAILED`, `AUTH_EMAIL_OTP_FAILED`, `AUTH_LOGOUT`, `2FA_ENABLED`, `2FA_DISABLED`.
  - Any `AUTH_*_FAILED` event also triggers an asynchronous `'security'` alert via `alertEngine.sendAlert(...)`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Anti-Lockout Email OTP Fallback:** If SMTP is misconfigured or unreachable during Step 3, `auth.js` prints the 6-digit OTP directly into the systemd journal (`[CRITICAL AUTH FALLBACK] EMAIL DISPATCH FAILED`) and still advances the UI to Step 3 so a root SSH operator is never locked out.
- **`.env` Password Sync Recovery for `admin`:** If the `admin` user's password in SQLite no longer matches what you expect, updating `ADMIN_PASSWORD` in `/opt/NexusControl/backend/.env` and restarting `nexuscontrol` lets `handleStep1Password` verify against `process.env.ADMIN_PASSWORD` and automatically re-hash it into SQLite.
- **Nginx Validation & Auto-Cleanup:** During installation, if `nginx -t` fails on `/etc/nginx/conf.d/<domain>.conf`, `install.sh` removes the invalid vHost file immediately to protect any pre-existing sites on the host.
- **Container-Safe Swap Handling:** `scripts/stabilize-vps.sh` checks free disk space before creating `/swapfile` and cleanly skips swap activation without failing installation if `swapon` is restricted (e.g., unprivileged LXC/OpenVZ containers).

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`403 Access Denied`** HTML/JSON before login screen | Your current public IP is not listed in `ALLOWED_IPS` inside `/opt/NexusControl/backend/.env` (or a reverse proxy is not forwarding `X-Forwarded-For`) | SSH into the VPS, add your IP (comma-separated) or `0.0.0.0/0` to `ALLOWED_IPS` in `/opt/NexusControl/backend/.env`, ensure your reverse proxy sends `X-Forwarded-For` / `X-Real-IP`, and run `sudo systemctl restart nexuscontrol`. |
| **HTTP `429 Too Many Requests`** on login | Exceeded `authLimiter` threshold (`20` attempts in `15` minutes from the same external IP) | Wait 15 minutes for the sliding window to reset, or restart `nexuscontrol` (`sudo systemctl restart nexuscontrol`) via SSH to clear the in-memory rate-limit store immediately. |
| **Lost Authenticator App (TOTP 2FA Lockout)** | `two_factor_enabled = 1` is set on your user in `metrics.db` and you no longer have the TOTP device | SSH into the VPS as `root` and disable 2FA for `admin` in SQLite, then restart: `node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('/opt/NexusControl/backend/metrics.db'); db.prepare(\"UPDATE users SET two_factor_enabled=0, totp_secret=NULL WHERE username='admin'\").run();" && sudo systemctl restart nexuscontrol`. Re-enroll 2FA immediately after login. |
| **Email OTP never arrives in inbox** | SMTP credentials are blank, blocked by VPS port 25/587 egress rules, or rejected by the mail provider | Read the fallback 6-digit OTP immediately via `sudo journalctl -u nexuscontrol -n 40 --no-pager \| grep -A 5 "CRITICAL AUTH FALLBACK"`. To disable Step 3 Email OTP permanently, add `EMAIL_OTP_ENFORCED=false` to `/opt/NexusControl/backend/.env` and restart `nexuscontrol`. |
| **`install.sh` stops with `The 14-day trial for this server has ended`** | A trial was already used on this server | Run the installer again with `--license-key "<LICENSE_KEY>"`. If you have never used a trial on this server, email `support@nexusctl.com`. Existing NexusControl data is left in place. |
| **`install.sh` stops with `License server request failed (HTTP 000)`** | The server could not reach `license.nexusctl.com` (blocked outbound HTTPS or DNS failure) | Allow outbound TCP `443`, test with `curl -I https://license.nexusctl.com/health`, then run the installer again. |
| **`install.sh` warns about swap or skips `/swapfile`** | Host has `< 6 GB` free disk space on `/` or runs inside an LXC/OpenVZ container where `swapon` is disallowed | Non-fatal warning—installation continues normally. Free disk space if needed or rely on `OOMScoreAdjust=-500` and `earlyoom` (re-run `sudo /opt/NexusControl/scripts/stabilize-vps.sh` anytime). |
| **Backend fails to start (`EADDRINUSE` on port `8787`)** | Another process is already listening on TCP port `8787` | Inspect with `sudo ss -tulpn \| grep :8787`. Either stop the conflicting service or reinstall/reconfigure with `--port <PORT>` (updating `PORT=` in `backend/.env` and `proxy_pass` in `/etc/nginx/conf.d/<domain>.conf`). |
| **Checking Service & API Health after Install** | Need to confirm daemon, Nginx, and `/health` are live | Run `/opt/NexusControl/health.sh`, `systemctl status nexuscontrol`, and `curl -fsS http://127.0.0.1:8787/health` (expected JSON: `{"status":"ok",...}`). Inspect `/var/log/nexuscontrol-install.log` or `journalctl -u nexuscontrol -n 50` if unhealthy. |
