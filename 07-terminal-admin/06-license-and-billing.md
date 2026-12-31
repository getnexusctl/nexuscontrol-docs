# License & Billing (Ed25519 Activation & Server Migration)

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` follows the locked 6-section structure verified 1-to-1 against the live source code in `/opt/NexusControl`. Every UI label, tier name, API endpoint, and audit event below is verified against the running product. All license keys, tokens, and fingerprints shown are sanitized placeholders.

- **NexusControl Version:** `v1.16.10`
- **Route / Tab ID:** `license` (Alias: `billing`; also embedded as the 3rd sub-tab inside **System Updates** `Alt+U`)
- **Keyboard Shortcut:** `Alt+L` (or Spotlight `Cmd/Ctrl + K` → `License & Billing`)
- **Category:** `Maintenance` (`07-terminal-admin`)
- **Customer Portal:** `https://nexusctl.com/portal`
- **Documentation Hub:** `https://docs.nexusctl.org`

---

## 1. Overview & Access Control

The **License & Billing** screen (`LicenseView.jsx`) manages NexusControl's license, which is verified on your own server with an **Ed25519** signature. It displays the current plan tier, seat allocation, expiration/grace countdown, unlocked entitlements, and server machine fingerprint; enables SuperAdmins to activate either short online activation keys (`NX-PRO-XXXXXXXX`, `NX-AGY-XXXXXXXX`, `NX-ENT-XXXXXXXX`) or fully offline signed `NX1.*` tokens; and provides 1-click seat deactivation for seamless VPS migrations.

> **Architecture Note (`v1.16.10`):** NexusControl's panel UI is **offline-first with zero embedded third-party billing SDKs**—there is no checkout inside the panel. Subscriptions, invoices, payment methods, and remote seat management are handled through the **NexusControl Customer Portal** (`https://nexusctl.com/portal`), while activation keys (or air-gapped `NX1.*` tokens) are delivered by email and pasted into **License & Billing**.

| Property | Value |
| --- | --- |
| **Primary Purpose** | View license state, 14-day trial/grace countdowns, billing/seat health notices, unlocked capabilities, and SHA-256 machine fingerprint; activate commercial keys or air-gapped `NX1.*` tokens; refresh verification; and release seats for server migration |
| **Allowed Roles (RBAC)** | Sidebar tab visible to `superadmin`, `operator`, and `viewer`. Read status (`GET /api/license/status`) is open to all authenticated users; all mutating endpoints (`POST /activate`, `POST /refresh`, `DELETE /`) strictly require **`superadmin`** |
| **Granular Policy (FGAC)** | `POST /api/license/activate`, `POST /api/license/refresh`, and `DELETE /api/license` use `requireRole(['superadmin'])` without a `requestedModule` override—blocking `operator`, `viewer`, and `custom` users with HTTP `403 Forbidden` |
| **Read vs. Write Permissions** | **`superadmin`:** Full read/write (Activate, Replace/Upgrade, Online Heartbeat Refresh, Deactivate Seat). **`operator` / `viewer` / `custom`:** Read-only visibility of plan status, fingerprint, and unlocked capabilities; the activation form displays a SuperAdmin-only notice |
| **License Tier & Behavior** | Always accessible regardless of license state (even when `expired`) so administrators can activate or renew keys at any time |
| **Updates During the Trial** | A server with an active trial can install panel updates without a license key, from **System Updates** or with `update.sh`. After the trial ends, installing updates needs a license key. The panel, your sites and your services keep running |
| **OS Compatibility** | Works on every supported Linux system |

---

## 2. Interface Layout (Section-by-Section)

The screen renders four stacked `.nx-card` panels plus a confirmation modal and global status indicators in the application shell.

### 2.1 Global Shell Indicators (`TopHeader.jsx` & `App.jsx`)
Outside the `license` screen, NexusControl surfaces subtle, non-blocking reminders:
- **TopHeader Pill:**
  - **`Trial: <N> days left → Activate`** (amber pill) — appears only during the final **`5` days** of the 14-day trial (`trial_active && daysRemaining <= 5`).
  - **`Grace Period`** (amber pill) — appears when `state === 'grace_period'`.
  - **`License Expired → Activate`** (rose pill) — appears when `state === 'expired'`.
- **Non-Intrusive Top Banner (`App.jsx`):** Shown on all tabs except `license` whenever `state` is `grace_period` (amber, noting the remaining grace days) or `expired` (rose, confirming live services and backup restores remain unaffected), with a **`License & Billing →`** button.

### 2.2 Card 1 — Status Header, Notices, Metrics Grid & Unlocked Capabilities
- **Header Row:** Emerald `KeyRound` icon, **`License & Billing`** title, color-coded **Tier Badge** (`14-Day Free Trial` sky, `Pro · 1 Server` emerald, `Agency · Up to 5 Servers` purple, `Enterprise · Unlimited` amber, or `Unlicensed` zinc), **State Pill** (**`Active`** emerald, **`Grace Period`** amber, or **`Expired`** rose), optional **`Air-Gapped`** (`Lock`) pill for offline licenses, and **`Refresh Status`** (`Verifying...`) button.
- **Conditional Alert Banners (rendered inside Card 1 when active):**
  - **`System Clock Rollback Detected`** (amber): the server's clock looks wrong. Sync the time and click **`Refresh Status`**.
  - **`Subscription Payment Retrying`** (amber, when a renewal payment failed): *"Your recent billing payment is past due and automatically retrying. Your panel remains active during dunning — please update your payment method at `https://nexusctl.com/portal` to avoid interruption."*
  - **`Seat Allocation Exceeded`** (amber, when more servers are active than the plan allows): *"This license currently has `<activeSeats> / <maxNodes>` servers active following a plan change. Manage or detach extra servers at `https://nexusctl.com/portal`."*
- **3-Column Key Metrics Grid (`grid-cols-1 sm:grid-cols-3`):**
  1. **`Time Remaining`** (or **`Grace Window Remaining`** when in grace) — bold monospace day counter.
  2. **`Expiration Date`** — localized timestamp plus `ID: <licenseId>` (or `14-day evaluation period` during trial).
  3. **`Seat Allocation`** — `1 Server`, `Up to 5 Servers`, or `Unlimited Servers`, plus `Verified: <lastVerifiedAt>`.
- **`Unlocked Capabilities` Pills:** Lists active entitlement badges mapped from `status.features` (`S3 Two-Way Backup Sync`, `Google Drive Replication`, `Multi-User RBAC & FGAC`, `Cryptographic Audit Ledger`, `White-Label Branding`).

### 2.3 Card 2 — Server Machine Fingerprint
- Heading **`Server Machine Fingerprint`** (`Fingerprint` icon) + **`SHA-256`** monospace pill.
- Read-only `select-all` monospace box displaying the server's 64-character fingerprint paired with a **`Copy`** / **`Copied`** button (supports Clipboard API with `document.execCommand('copy')` fallback on HTTP contexts).
- Helper note explaining that the fingerprint is required for generating hardware-bound air-gapped Enterprise license keys.

### 2.4 Card 3 — Activate / Replace License & Seat Migration Form
- Dynamic title: **`Activate License`** (when on trial/unlicensed) or **`Replace or Upgrade License`** (when a license is already installed).
- **Non-SuperAdmin View:** Displays an informational callout (*"Only a SuperAdmin can activate or deactivate licenses on this server."*).
- **SuperAdmin Form:**
  - 3-row monospace textarea labeled **`Activation Key or Offline Signed Token (NX1.*)`** with placeholder `Paste your short activation key (e.g. NX-PRO-XXXXXXXX) or full signed offline token (NX1.eyJ...)...`.
  - Inline feedback banner (emerald success, rose error, or sky info).
  - Primary emerald submit button **`Activate License`** (`Verifying Signature...` while submitting).
  - Conditional right-aligned rose outline button **`Deactivate / Move Server`** (shown only when `status.licenseId` is present), opening the **`Deactivate Server License`** confirmation modal (`ConfirmModal`).

### 2.5 Card 4 — Zero-Disruption Operations Guarantee
Sky-tinted informational card affirming that live **Nginx reverse proxies, Docker containers, WireGuard VPN tunnels, Terminal, File Manager, Audit Log viewer, and Backup Restores** continue operating uninterrupted even if a license enters grace period or expires.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Interactive Controls

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Refresh Status`** | Status Header Card | For `superadmin`, triggers `POST /api/license/refresh` (checks the license again). For non-`superadmin`, re-reads `GET /api/license/status` | All roles (write refresh: `superadmin`) | Toast |
| **`Copy`** | Machine Fingerprint Card | Copies the server's fingerprint to the clipboard | All roles | Button flips to `Copied` + toast |
| **`Activate License`** | Activation Form | Activates a short key online, or an `NX1.*` token offline | `superadmin` | Inline feedback + toast; Audit: `LICENSE_ACTIVATE` |
| **`Deactivate / Move Server` → `Deactivate Seat`** | Activation Form → Confirm Modal | Releases this server's seat and removes the license from the panel | `superadmin` | Danger confirmation modal; Audit: `LICENSE_DEACTIVATE` |

### 3.2 License Key Formats, Tiers & Entitlements Matrix

Commercial activation keys follow the format **`NX-<TIER>-XXXXXXXX`** (`8` uppercase hexadecimal characters) and are delivered automatically by email after Paddle checkout (as well as listed inside the **Customer Portal** at `https://nexusctl.com/portal`):

| Tier Key | Key Format | Display Label | Max Nodes (`max_nodes`) | `s3_sync` | `gdrive_sync` | `rbac` | `audit_ledger` | `whitelabel` |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`trial`** | *(none — auto-provisioned)* | `14-Day Free Trial` (14 days) | `1` | ✅ | ✅ | ✅ | ✅ | ✅ |
| **`pro`** | `NX-PRO-XXXXXXXX` | `Pro · 1 Server` | `1` | ✅ | ✅ | ✅ | ✅ | — |
| **`agency`** | `NX-AGY-XXXXXXXX` | `Agency · Up to 5 Servers` | `5` | ✅ | ✅ | ✅ | ✅ | ✅ |
| **`enterprise`** | `NX-ENT-XXXXXXXX` *(or offline `NX1.*`)* | `Enterprise · Unlimited` | `-1` (Unlimited) | ✅ | ✅ | ✅ | ✅ | ✅ |

### 3.3 Exact Soft-Gating Enforcement (`requireLicense` Middleware)

Only **5 mutating configuration endpoints** are wrapped in `requireLicense()` in NexusControl. All allow `trial_active`, `licensed_active`, and `grace_period`, returning HTTP **`402 Payment Required`** (`LICENSE_EXPIRED` or `LICENSE_FEATURE_REQUIRED`) strictly when expired or when a tier excludes the feature:

| Protected Endpoint | Middleware Call | Behavior When Expired |
| --- | --- | --- |
| `POST /api/vhosts` | `requireLicense()` | Returns `402 LICENSE_EXPIRED` (existing Nginx proxies keep serving traffic) |
| `POST /api/users` | `requireLicense('rbac')` | Returns `402 LICENSE_EXPIRED` (existing users can still log in and be edited/deleted) |
| `POST /api/backups/jobs` | `requireLicense()` | Returns `402 LICENSE_EXPIRED` (manual backups & **all backup restores** remain unblocked) |
| `POST /api/backups/s3` | `requireLicense('s3_sync')` | Returns `402 LICENSE_EXPIRED` / `LICENSE_FEATURE_REQUIRED` |
| `POST /api/backups/gdrive` | `requireLicense('gdrive_sync')` | Returns `402 LICENSE_EXPIRED` / `LICENSE_FEATURE_REQUIRED` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Activate a Commercial License Key (Online or Air-Gapped `NX1.*` Token)
1. After purchasing a NexusControl **Pro**, **Agency**, or **Enterprise** plan via Paddle, copy your activation key (`NX-PRO-XXXXXXXX`, `NX-AGY-XXXXXXXX`, or `NX-ENT-XXXXXXXX`) from your confirmation email or from the **Customer Portal** (`https://nexusctl.com/portal`). *(For air-gapped Enterprise deployments, copy your 64-character **Server Machine Fingerprint** from **License & Billing** first so your offline `NX1.<payload>.<signature>` token can be signed for that host.)*
2. Open **License & Billing** (`Alt+L`) as a `superadmin`.
3. Paste the key or `NX1.*` token into **`Activation Key or Offline Signed Token (NX1.*)`** and click **`Activate License`**.
4. **Verification:**
   - Short keys are activated online (see [What the panel sends](#_5-2-how-licensing-works)). `NX1.*` tokens are checked on your server.
   - `LICENSE_ACTIVATE` is added to the Audit Log.
   - The Status Header updates immediately to your tier badge + emerald **`Active`** pill, and any trial/expiry banners disappear from `TopHeader`.

### Workflow 2: Migrate an Active License Seat to a New VPS
1. **Standard Migration (Old VPS Accessible):**
   - On the **old VPS**, open **License & Billing** (`Alt+L`) as a `superadmin`.
   - Click **`Deactivate / Move Server`**, then confirm inside **`Deactivate Server License`** by clicking **`Deactivate Seat`**.
   - Verify the confirmation message (*"License seat released from this server. You may now activate it on a new VPS."*). Your live Docker, Nginx, and WireGuard workloads on the old server remain running until you choose to decommission them.
2. **Self-Service Remote Detach (Old VPS Destroyed or Unreachable):**
   - Sign in to the **Customer Portal** at `https://nexusctl.com/portal` (see Workflow 3).
   - Locate your license's **Active Servers** list (identified by reported `hostname`, `panelVersion`, and `lastSeenAt`) and click **Deactivate / Detach** on the retired host to release the seat immediately.
3. **Activate on the New VPS:**
   - Install NexusControl on the new host (passing `--license-key <YOUR_KEY>` to `install.sh` for automatic first-boot activation, or activating inside **License & Billing** `Alt+L`).
   - Click **`Refresh Status`** on the new server to confirm **`Active`** status and the new host's **Server Machine Fingerprint**.

### Workflow 3: Manage Licenses, Seats, Invoices & Subscriptions in the Customer Portal
1. Open **`https://nexusctl.com/portal`** in your browser.
   - **Returning customers:** Enter the billing email address used at checkout to request a **passwordless magic sign-in link**. Click the one-time link in your inbox (valid for **15 minutes**; sessions stay signed in for **14 days** via a secure `HttpOnly` cookie).
   - **Immediately after checkout:** Buyers completing a new Paddle checkout are handed off directly into the portal within a **5-minute** one-time claim window (if the window expires, simply request a magic link).
2. Inside the Customer Portal you can:
   - **View Licenses & Install Commands:** Copy your `NX-*` activation keys, check tier/seat usage, and view the 1-line VPS installer command.
   - **Manage Active Server Seats:** Inspect every bound VPS (`hostname`, panel version, activation time, and last heartbeat time) and detach retired seats without SSH access.
   - **View Transactions & Download PDF Invoices:** Download official Paddle PDF invoices for billed transactions. *(Note: invoice numbers may be absent on `$0` trial or unbilled/non-invoiced records.)*
   - **Update Payment Method or Cancel Renewal:** Update your card directly via Paddle (especially if your panel displays the **`Subscription Payment Retrying`** dunning notice), or schedule cancellation effective at the **next billing period**—your license remains active through the end of the already-paid period.
3. After renewing an expiring or `past_due` subscription, your panel picks up the refreshed token automatically on the next **24-hour** heartbeat, or immediately when you click **`Refresh Status`** (`POST /api/license/refresh`) in **License & Billing** (`Alt+L`).

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

Mounted in `backend/server.js` as `app.use('/api/license', auth.authMiddleware, licenseRouter)`.

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/license/status` | `authMiddleware` | On app boot, view mount, and non-admin refresh | Returns the plan, status, days remaining, seats and billing notices |
| `POST` | `/api/license/activate` | `authMiddleware` + `requireRole(['superadmin'])` | On `Activate License` | Accepts `{ licenseKey }`, activates it, and logs `LICENSE_ACTIVATE` |
| `POST` | `/api/license/refresh` | `authMiddleware` + `requireRole(['superadmin'])` | On `Refresh Status`, after startup, and every 24 hours | Checks the license again and updates its status |
| `DELETE` | `/api/license` | `authMiddleware` + `requireRole(['superadmin'])` | On `Deactivate Seat` | Releases the seat, removes the license from the panel, and logs `LICENSE_DEACTIVATE` |

### 5.2 How Licensing Works

- **Checked on your server:** The license is signed with Ed25519, and the panel verifies it locally. It keeps working when the license server can't be reached, within the grace period below.
- **What the panel sends:** On activation and once every 24 hours, the panel sends the license ID or key, the server's machine fingerprint (a SHA-256 hash), its hostname and the panel version. During a trial it sends the fingerprint. It doesn't send your files, sites, databases or credentials. Air-gapped licenses never contact the license server.
- **Offline grace period:** If the panel can't reach the license server, it keeps full access for up to `14` days after the last successful check. After that it shows `Expired` until a check succeeds.
- **Failed renewal payment:** While Paddle retries the payment, the license stays active for up to `14` days past its expiry date, and **License & Billing** shows **`Subscription Payment Retrying`**.
- **Plan downgrade:** If a new plan allows fewer servers than you have active, existing servers keep running. New activations are blocked (`403 SEAT_LIMIT_REACHED`) and **`Seat Allocation Exceeded`** is shown until you detach servers at `https://nexusctl.com/portal`.
- **Audit Log Events (SHA-256 Hash-Chained Ledger):**
  - `LICENSE_ACTIVATE` — `{ tier, state, maxNodes, expiresAt, airGapped }` (never logs the raw token string)
  - `LICENSE_DEACTIVATE` — `{ previousTier, remoteReleased }`

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails

1. **Zero-Disruption Soft-Gating:** Expiration only gates the 5 write routes listed in Section 3.3 (`402 Payment Required`). Production Nginx vHosts, Docker containers, WireGuard tunnels, Terminal, File Manager, Audit Log, and Backup Restores remain 100% operational. Installing panel updates needs an active trial or license.
2. **14-Day Offline Grace Period:** If the license server can't be reached, or a renewal payment fails, you keep **full write access** for up to `14` days instead of being locked out by a temporary problem.
3. **Clock Check:** Licensing depends on the server's date. If the clock is wrong, the panel shows a warning and may limit access until the time is synced.
4. **One Trial per Server:** Each server can use the 14-day trial once.
5. **Clear Error Messages:** An invalid key returns HTTP `400`: `"Invalid license key format or signature. Please verify you copied the entire key and try again."`
6. **Air-Gapped Zero-Outbound Guarantee:** Air-gapped licenses are checked only on your server and never make outbound license requests.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Invalid license key format or signature. Please verify you copied the entire key and try again.`** | Truncated copy/paste of an `NX1.*` token, or extra spaces or characters | Re-copy the complete `NX1.<payload>.<signature>` string (all 3 dot-separated parts) or your `NX-<TIER>-XXXXXXXX` key from your email / `https://nexusctl.com/portal` and try again |
| **HTTP `403`: `This license token is bound to a different server machine fingerprint`** (`MACHINE_MISMATCH`) | The token was issued for another server, or this server was cloned from another VPS | Deactivate the seat on the old VPS (or detach it at `https://nexusctl.com/portal`), then activate your short key on the new VPS—or request a re-issued air-gapped token bound to the new host's **Server Machine Fingerprint** |
| **Activation fails with `SEAT_LIMIT_REACHED` (`HTTP 403`)** | All seats for your tier (`1` for Pro, `5` for Agency) are currently bound to active hosts | Open **License & Billing** (`Alt+L`) on an old server and click **`Deactivate / Move Server`**, or sign in to `https://nexusctl.com/portal` to detach a retired server remotely (or upgrade your plan) |
| **`Subscription Payment Retrying` amber banner (`past_due`)** | A recurring Paddle renewal payment failed and is currently retrying | Sign in to `https://nexusctl.com/portal` and update your payment method. Your panel remains active during the dunning window; click **`Refresh Status`** once payment clears |
| **`Seat Allocation Exceeded` amber banner (`overLimit`)** | Your subscription was downgraded to a tier with fewer seats than currently bound servers | Existing servers remain online without disruption, but new activations are blocked. Detach unused seats at `https://nexusctl.com/portal` until active seats are within your plan limit |
| **`Unable to reach license server` (`HTTP 502`) or stuck in `Grace Period` / expired after >14 days offline** | Outbound HTTPS (`443`) blocked by host firewall/egress policy, DNS failure, or a timeout | Test connectivity via SSH (`curl -I "https://license.nexusctl.com/health"`), allow outbound TCP `443`, then click **`Refresh Status`** to record a fresh heartbeat |
| **`System Clock Rollback Detected` amber warning** | The server's clock is wrong | Sync host time via NTP (`timedatectl set-ntp true` / `chronyc makestep`), then click **`Refresh Status`** |
| **Trial shows fewer than 14 days, or has already ended, on a new server** | A trial was used before on this server | Activate a license key, or email `support@nexusctl.com` with your **Server Machine Fingerprint** if you have never used a trial on this server |
| **Missing invoice number on a portal transaction** | `$0` trial or unbilled/non-invoiced record in Paddle | Normal for non-billed records; paid transactions include downloadable Paddle PDF invoices at `https://nexusctl.com/portal` |
| **API returns HTTP `402` (`LICENSE_FEATURE_REQUIRED`) on an active `Pro` license** | Attempted to use an entitlement excluded from `Pro` (such as `whitelabel`, which requires `Agency` or `Enterprise`) | Upgrade to **Agency** or **Enterprise** via `https://nexusctl.com/portal` or replace your key in **License & Billing** (`Alt+L`). For full documentation, visit `https://docs.nexusctl.org` |
