# Notifications & Alerts (Webhook Alerting Worker)

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` follows the locked 6-section structure verified 1-to-1 against the live source code in `/opt/NexusControl`. All Discord webhook URLs, Telegram bot tokens/chat IDs, SMTP passwords, and email addresses shown below are sanitized placeholders.

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `alerts` (Sidebar Label: `Notifications & Alerts`; Page Heading: `Webhook Alerting Worker`)
- **Keyboard Shortcut:** `Alt+0` / `Ctrl+0` (or Spotlight `Cmd/Ctrl + K` → `Notifications & Alerts`)
- **Category:** `Maintenance` (`07-terminal-admin`)

---

## 1. Overview & Access Control

The **Notifications & Alerts** screen (`AlertsView.jsx`) configures NexusControl's built-in **Webhook Alerting Worker** (`backend/alertEngine.js`). It intercepts critical security events, backup and cloud-replication failures, and host CPU/RAM threshold spikes, dispatching color-coded notifications asynchronously across **Discord Webhooks**, **Telegram Bots (MarkdownV2)**, and **Email (SMTP via Nodemailer)**.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Configure multi-channel alert delivery (Discord, Telegram, SMTP Email), toggle security and backup event interceptors, tune stateful CPU/RAM utilization thresholds, and run live connectivity tests |
| **Allowed Roles (RBAC)** | **`superadmin`** in the UI sidebar (`navigation.js` restricts `alerts` to `['superadmin']`). `operator` and `viewer` receive HTTP `403 Forbidden` on all `/api/alerts/*` routes |
| **Granular Policy (FGAC)** | Hidden from the sidebar for `custom` users. *Backend note:* `server.js` mounts `/api/alerts` with `auth.requireRole(['superadmin'], 'overview')`, which checks `granular_policies.modules.overview` for `custom` tokens on direct API calls; keep sensitive `custom` accounts audited accordingly |
| **Read vs. Write Permissions** | Permitted users can both read masked configuration (`GET /api/alerts/config`) and update or test channels (`POST /api/alerts/config`, `POST /api/alerts/test`) |
| **License Tier & Behavior** | **Ungated** in `v1.16.7` — no `requireLicense()` middleware is enforced on `/api/alerts/*`, ensuring critical host and security alerts remain configurable regardless of license state |
| **OS Compatibility** | Fully platform-independent (Node.js 22 native `fetch`, `node:sqlite`, `node-cron`, and `nodemailer`). Requires outbound HTTPS (`443`) for Discord/Telegram and outbound TCP (`587`, `465`, or `25`) for SMTP |

> **Scope Note (`v1.16.7`):** NexusControl ships with a streamlined, zero-bloat singleton alerting configuration (`alerts_config` row `default_alerts`) supporting **Discord**, **Telegram**, and **SMTP Email**, two event interceptors (**Security Violations** and **Backup Failures**), and two stateful hardware thresholds (**CPU** and **RAM**). Slack, generic custom webhooks, Web Push, per-service/SSL custom rule tables, quiet-hours windows, and an in-page incident history table are not implemented in `v1.16.7`. Configuration updates (`ALERT_CONFIG_UPDATE`) and test runs (`ALERT_TEST_DISPATCHED`) are logged in the **Audit Log** (`Alt+6`).

---

## 2. Interface Layout (Section-by-Section)

The screen renders inside a centered container (`max-w-6xl mx-auto space-y-6 pb-16`) styled with Precision Infrastructure Light/Dark tokens (`bg-white dark:bg-zinc-900/80`, `border-[#E4E4E7] dark:border-zinc-800`).

### 2.1 Top Header Banner & Test Dispatch Results
- **Title & Status Pill:** Purple `Bell` icon paired with heading **`Webhook Alerting Worker`** and a live status pill:
  - **`Worker Active`** (emerald badge with pulsing dot) when the Master Switch is enabled.
  - **`Silenced`** (muted zinc badge) when the Master Switch is disabled.
- **Subtitle:** *"Interception worker that posts incident alerts and hardware threshold spikes to Discord, Telegram, and Email (SMTP) via lightweight native Node.js dispatch."*
- **Action Buttons (Right):**
  - **`Send Test Alert`** — Calls `POST /api/alerts/test` across all currently filled channels (Discord, Telegram, and Email). Disabled while testing/saving or when no channel credentials are present.
  - **`Save Settings`** — Purple primary CTA calling `POST /api/alerts/config` to persist all channel settings, toggles, and thresholds.
- **Conditional `Test Dispatch Results:` Bar:** Appears beneath a divider immediately after clicking **`Send Test Alert`**, rendering per-channel monospace pills (`Discord`, `Telegram`, `Email`) styled emerald (`Delivered`) on success or rose (`<exact error message>`) on failure.

### 2.2 Master Webhook Notification Switch
A full-width control bar (`Radio` icon) containing the **`Master Webhook Notification Switch`** toggle:
- **When ON:** Background CPU/RAM threshold checks and security/backup event hooks actively dispatch alerts to all configured channels.
- **When OFF:** All automatic incident hooks and resource threshold dispatches are immediately silenced (`{ skipped: true, reason: 'inactive' }`), while manual **`Send Test Alert`** / **`Test Email`** diagnostics remain usable.
- Remember to click **`Save Settings`** after flipping the switch to persist the state to SQLite.

### 2.3 Platform Channels Grid (`grid-cols-1 lg:grid-cols-2 gap-6`)

1. **Discord Webhook Card (Left Column):**
   - Indigo `MessageSquare` icon, heading **`Discord Webhook`**, external **`Docs`** link to Discord Webhooks documentation.
   - **`Discord Webhook URL`** password-masked monospace input with an eye visibility toggle (`Eye` / `EyeOff`), placeholder `https://discord.com/api/webhooks/...`, and setup path hint (`Channel Settings → Integrations → Webhooks → New Webhook → Copy Webhook URL`).
   - Color-coding footer legend: Red embed (`#EF4444`) for errors & security attacks, Amber (`#F59E0B`) for resource spikes, Emerald (`#10B981`) for recovery, Blue (`#3B82F6`) for info/tests.

2. **Telegram Bot Card (Right Column):**
   - Sky `Send` icon, heading **`Telegram Bot`**, external **`Docs`** link to Telegram Bots tutorial.
   - **`Telegram Bot Token`** password-masked input with eye toggle (`@BotFather` hint).
   - **`Chat ID or Channel ID`** text input (`@userinfobot` / negative group ID hint, e.g., `987654321` or `-100123456789`).
   - Footer note confirming native Telegram `MarkdownV2` formatting.

3. **Email (SMTP) Alerting Card (Full Width — `lg:col-span-2`):**
   - **Card Header:** Emerald `Mail` icon, heading **`Email (SMTP) Alerting`**, live **`Enabled`** (emerald pulsing) / **`Disabled`** (zinc) pill, inline test badge (**`SMTP Verified`** or rose error message), dedicated **`Test Email`** button (tests SMTP alone without pinging Discord/Telegram), and an independent **`Enable`** toggle (`email_enabled`).
   - **3-Column Responsive Form Grid (`grid-cols-1 md:grid-cols-3`):**
     - **`SMTP Host / Server`** (2 cols on desktop; e.g., `smtp.example.com`)
     - **`Port`** (numeric input; default `587` — `587` STARTTLS, `465` SSL/TLS, or `25`)
     - **`SMTP Username`** (optional for unauthenticated local relays)
     - **`SMTP Password / Secret`** (password-masked input with eye toggle)
     - **`From Address`** (optional; e.g., `"NexusControl" <alerts@example.com>`)
     - **`Target Alert Email Address (Recipient)`** (full 3-col width; supports single address or comma-separated recipients such as `admin@example.com, oncall@example.com`)
   - **Footer Info Bar:** Explains automatic SSL/TLS (`465`) vs. STARTTLS (`587`) handling and strict socket/connection timeouts.

### 2.4 Event Interceptors & Resource Thresholds Card
Amber `Sliders` header (**`Event Interceptors & Resource Thresholds`**) with two stacked 2-column grids (`grid-cols-1 md:grid-cols-2`):
- **Event Interceptor Toggles:**
  1. **`Security Violations`** (rose toggle, default **ON**): Alerts immediately on `SECURITY_VIOLATION` events (FGAC directory traversal, jailbreaks, blocked Docker host mutations) and any `AUTH_*_FAILED` login/2FA failures recorded by `auditLogger.js`.
  2. **`Backup Failures`** (amber toggle, default **ON**): Alerts immediately when local Zstandard backup generation fails or when S3 / Google Drive cloud replication fails in `backupEngine.js`.
- **Hardware Resource Threshold Sliders:**
  1. **`CPU Utilization Threshold`** (`Cpu` icon): Range slider `10%` to `100%` (step `5%`, default **`90%`**). Value pill shifts from emerald (`≤ 85%`) to rose (`> 85%`).
  2. **`RAM Utilization Threshold`** (`Activity` icon): Range slider `10%` to `100%` (step `5%`, default **`90%`**). Value pill shifts from sky (`≤ 85%`) to rose (`> 85%`).
- **Worker Cadence Note:** Footer explains that the background resource worker inspects host CPU & RAM every **5 minutes**, firing **once** on threshold breach and **once** on recovery to prevent alert storms.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Interactive Controls & Form Fields

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Send Test Alert`** | Header Banner | Calls `POST /api/alerts/test` with current form values for Discord, Telegram, and SMTP Email; displays inline delivery status pills | `superadmin` | Audit: `ALERT_TEST_DISPATCHED` |
| **`Save Settings`** | Header Banner | Persists all toggles, credentials, and thresholds via `POST /api/alerts/config`; preserves masked secrets (`••••`) untouched | `superadmin` | Toast; Audit: `ALERT_CONFIG_UPDATE` |
| **`Master Webhook Notification Switch`** | Section 2 Bar | Sets `active` boolean; silences all automatic dispatches when off | `superadmin` | Persisted on **`Save Settings`** |
| **`Discord Webhook URL` + Eye Toggle** | Discord Card | Configures Discord webhook endpoint; masked as `<first35>••••••••<last6>` on reload | `superadmin` | Persisted on **`Save Settings`** |
| **`Telegram Bot Token` + Eye Toggle & `Chat ID`** | Telegram Card | Configures Telegram Bot API credentials; token masked as `••••••••<last4>` on reload | `superadmin` | Persisted on **`Save Settings`** |
| **`Test Email`** | Email (SMTP) Card Header | Calls `POST /api/alerts/test` with **SMTP fields only** to verify mail delivery without pinging Discord/Telegram | `superadmin` | Inline badge + toast; Audit: `ALERT_TEST_DISPATCHED` |
| **Email `Enable` Toggle (`email_enabled`)** | Email (SMTP) Card Header | Enables or disables SMTP email delivery independently of Discord/Telegram (still requires Master Switch ON for live alerts) | `superadmin` | Persisted on **`Save Settings`** |
| **SMTP Form Fields (`Host`, `Port`, `User`, `Pass`, `From`, `Recipient`)** | Email (SMTP) Card | Configures Nodemailer transport; `smtp_pass` masked as `••••••••<last4>` on reload | `superadmin` | Persisted on **`Save Settings`** |
| **`Security Violations` Toggle** | Interceptors Card | Enables/disables `category === 'security'` alerts (`alert_on_security_violations`) | `superadmin` | Persisted on **`Save Settings`** |
| **`Backup Failures` Toggle** | Interceptors Card | Enables/disables `category === 'backup'` alerts (`alert_on_backup_failures`) | `superadmin` | Persisted on **`Save Settings`** |
| **`CPU` / `RAM Utilization Threshold` Sliders** | Interceptors Card | Sets `cpu_threshold_percent` and `ram_threshold_percent` (`10–100`, step `5`, backend clamped `10..100`) | `superadmin` | Persisted on **`Save Settings`** |

### 3.2 Supported Alert Triggers & Deduplication Matrix

| Trigger / Source Module | Category & Level | Trigger Condition | Anti-Spam / Deduplication |
| --- | --- | --- | --- |
| **Security Violations** (`auditLogger.js`) | `security` / `security` (Red `#EF4444`) | `action === 'SECURITY_VIOLATION'` (FGAC path traversal, directory/container jailbreak, host Docker mutation block) | Fires per event when `active` & `alert_on_security_violations` are ON |
| **Authentication Failures** (`auditLogger.js`) | `security` / `security` (Red `#EF4444`) | Any audit action matching `AUTH_*_FAILED` (password, TOTP 2FA, or Email OTP failure) | Fires per failed auth event when `active` & `alert_on_security_violations` are ON |
| **Local Backup Creation Failure** (`backupEngine.js`) | `backup` / `error` (Red `#EF4444`) | Zstandard archive creation throws an error | Fires once per failed backup run when `active` & `alert_on_backup_failures` are ON |
| **S3 Cloud Replication Failure** (`backupEngine.js`) | `backup` / `error` (Red `#EF4444`) | S3 upload throws an error | Fires once per failed upload when `active` & `alert_on_backup_failures` are ON |
| **Google Drive Replication Failure** (`backupEngine.js`) | `backup` / `error` (Red `#EF4444`) | Google Drive upload rejects | Fires once per failed upload when `active` & `alert_on_backup_failures` are ON |
| **High CPU Utilization** (`scheduler.js`) | `resource` / `warning` (Amber `#F59E0B`) → `success` (Emerald `#10B981`) | Evaluated every 5 min (`*/5 * * * *`): `cpuPercent >= cpu_threshold_percent` | **Stateful edge latch (`cpuAlertActive`):** Fires **once** when crossing above threshold; silent on subsequent ticks until usage drops below threshold, then fires **once** for recovery |
| **High Memory Utilization** (`scheduler.js`) | `resource` / `warning` (Amber `#F59E0B`) → `success` (Emerald `#10B981`) | Evaluated every 5 min (`*/5 * * * *`): `ramPercent >= ram_threshold_percent` | **Stateful edge latch (`ramAlertActive`):** Fires **once** when crossing above threshold; silent until recovery below threshold, then fires **once** |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Configure Discord and Telegram Channels & Verify Delivery
1. Press `Alt+0` (or `Ctrl+0`) as a `superadmin` to open **Notifications & Alerts**.
2. In the **Discord Webhook** card, paste your Discord channel webhook URL (`https://discord.com/api/webhooks/<ID>/<TOKEN>`).
3. In the **Telegram Bot** card:
   - Paste your Bot Token from `@BotFather` (`<BOT_ID>:<SECRET_TOKEN>`).
   - Enter your personal numeric user ID (from `@userinfobot`) or negative group/channel ID (e.g., `-1001234567890`) in **`Chat ID or Channel ID`**. *(Ensure you have sent `/start` to your bot or added it as an admin to the target group/channel.)*
4. Click **`Send Test Alert`** in the top-right header **before** or **after** saving—`POST /api/alerts/test` tests the live form inputs directly.
5. Verify the **`Test Dispatch Results:`** bar shows emerald pills **`Discord: Delivered`** and **`Telegram: Delivered`**, and confirm the **`🔔 NexusControl Test Alert`** message arrived in both apps.
6. Toggle **`Master Webhook Notification Switch`** ON and click **`Save Settings`**.

### Workflow 2: Configure SMTP Email Alerting (STARTTLS / SSL)
1. Scroll to the **Email (SMTP) Alerting** card.
2. Fill in **`SMTP Host / Server`** (e.g., `smtp.example.com`), **`Port`** (`587` for STARTTLS or `465` for implicit SSL/TLS), **`SMTP Username`**, **`SMTP Password / Secret`**, optional **`From Address`** (`"NexusControl" <alerts@example.com>`), and **`Target Alert Email Address (Recipient)`** (e.g., `ops@example.com`).
3. Click **`Test Email`** in the Email card header to test SMTP in isolation without notifying Discord/Telegram channels.
4. Confirm the inline pill displays **`SMTP Verified`** and check your inbox for `[NexusControl] 🔔 NexusControl Test Alert`.
5. Toggle **`Enable`** ON inside the Email card, verify **`Master Webhook Notification Switch`** is ON, and click **`Save Settings`**.

### Workflow 3: Tune CPU & RAM Thresholds Without Overwriting Saved Secrets
1. Open **Notifications & Alerts** (`Alt+0`). Notice that previously saved secrets (`Discord Webhook URL`, `Telegram Bot Token`, `SMTP Password / Secret`) are automatically loaded in masked form (containing `••••••••`).
2. Leave all masked credential inputs untouched.
3. Drag **`CPU Utilization Threshold`** (e.g., to `85%`) and **`RAM Utilization Threshold`** (e.g., to `80%`), and confirm **`Security Violations`** and **`Backup Failures`** are toggled ON.
4. Click **`Save Settings`**.
5. **Verification:** `saveAlertsConfig()` detects the `'••••'` mask marker and preserves your original credentials in SQLite intact while updating the thresholds. Confirm the `ALERT_CONFIG_UPDATE` entry in **Audit Log** (`Alt+6`).

### Workflow 4: Diagnose a Failed Delivery
1. Open **Notifications & Alerts** and click **`Send Test Alert`** (or **`Test Email`** for SMTP).
2. Inspect the exact error returned inside the rose status pill (e.g., `Telegram API Error: Bad Request: chat not found`, `Discord Webhook HTTP 404`, or `SMTP greeting/auth error`).
3. Cross-check **Audit Log** (`Alt+6`) by searching `ALERT_TEST_DISPATCHED` to inspect the structured `results` payload recorded for each channel (`discord`, `telegram`, `email`).
4. Correct the credential or port and re-test until every active channel reports `Delivered` / `SMTP Verified`, then click **`Save Settings`**.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

Mounted in `backend/server.js` as `app.use('/api/alerts', auth.authMiddleware, auth.requireRole(['superadmin'], 'overview'), alertRouter)`.

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/alerts/config` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | On view mount | Returns `{ success: true, config }` with masked secrets (`discordWebhookUrl`, `telegramBotToken`, `smtpPass`), thresholds, toggles, and SMTP metadata |
| `POST` | `/api/alerts/config` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | On `Save Settings` | Accepts snake_case or camelCase fields, preserves existing secrets when input contains `'••••'`, clamps CPU/RAM thresholds (`10..100`), persists singleton row `'default_alerts'`, logs `ALERT_CONFIG_UPDATE`, returns masked config |
| `POST` | `/api/alerts/test` | `authMiddleware` + `requireRole(['superadmin'], 'overview')` | On `Send Test Alert` / `Test Email` | Dispatches live test alerts to any supplied (or fallback stored) Discord, Telegram, and SMTP credentials; logs `ALERT_TEST_DISPATCHED`; returns `{ success: true, results: { discord, telegram, email } }` |

### 5.2 Data Storage, Payloads & Audit Events

- **SQLite Table (`/opt/NexusControl/backend/metrics.db` → `alerts_config`):**
  - Singleton row `id = 'default_alerts'` with columns: `discord_webhook_url`, `telegram_bot_token`, `telegram_chat_id`, `cpu_threshold_percent` (default `90`), `ram_threshold_percent` (default `90`), `alert_on_security_violations` (default `1`), `alert_on_backup_failures` (default `1`), `active` (default `0`), `smtp_host`, `smtp_port` (default `587`), `smtp_user`, `smtp_pass`, `smtp_from`, `alert_email_address`, `email_enabled` (default `0`).
  - **Secret Handling:** Stored directly in `metrics.db` (plaintext column values protected by host filesystem permissions on `/opt/NexusControl/backend/metrics.db`); **always masked** via SQL `CASE`/`substr` expressions in `GET /api/alerts/config` and `POST /api/alerts/config` responses (`••••`).
- **Outbound Channel Payloads & Timeouts (`backend/alertEngine.js`):**
  - **Discord (`dispatchDiscord`):** `POST <webhookUrl>` with `AbortSignal.timeout(5000)`, JSON body `{ username: 'NexusControl', avatar_url, embeds: [{ title, description, color, timestamp, footer: { text: 'NexusControl Webhook Alerting Worker' } }] }`.
  - **Telegram (`dispatchTelegram`):** `POST https://api.telegram.org/bot<token>/sendMessage` with `AbortSignal.timeout(5000)`, JSON body `{ chat_id, text, parse_mode: 'MarkdownV2', disable_web_page_preview: true }`. All 18 Telegram MarkdownV2 reserved characters (`_*[]()~`>#+-=|{}.!`) are automatically escaped by `escapeMarkdownV2()`.
  - **Email (`dispatchEmail`):** Uses `nodemailer.createTransport({ host, port, secure: port === 465, auth, tls: { rejectUnauthorized: false }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 })`. Sends multipart `text` + styled HTML card (`[NexusControl] <title>`) with severity header band.
- **Background Resource Monitor (`backend/scheduler.js`):**
  - Cron expression `*/5 * * * *` invokes `checkResourceThresholds()` every 5 minutes using `collector.getCPUStats()` (fallback `os.loadavg()[0] / os.cpus().length`) and `os.totalmem()` / `os.freemem()`.
- **Audit Log Events (SHA-256 Hash-Chained Ledger):**
  - `ALERT_CONFIG_UPDATE` — Logs booleans/thresholds only (`active`, `cpuThresholdPercent`, `ramThresholdPercent`, `alertOnSecurityViolations`, `alertOnBackupFailures`, `discordConfigured`, `telegramConfigured`, `emailConfigured`, `emailEnabled`) — **never logs raw webhook URLs, bot tokens, or SMTP passwords**.
  - `ALERT_TEST_DISPATCHED` — Logs per-channel `{ tested, success, error? }` result summary.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails

1. **Fire-and-Forget Non-Blocking Dispatch:** `sendAlert()` runs all active channel dispatches concurrently via `Promise.allSettled()` and catches all errors internally, guaranteeing that a down mail server, Discord outage, or Telegram timeout never crashes or slows down authentication, backups, or API requests.
2. **Strict Network Timeouts:** Discord and Telegram requests abort after **`5s`** (`AbortSignal.timeout(5000)`); SMTP enforces `5s` connection/greeting timeouts and an `8s` socket timeout so hung relays cannot exhaust Node.js sockets.
3. **Stateful Edge-Triggered Anti-Spam Latches:** CPU and RAM monitors track `cpuAlertActive` and `ramAlertActive` states in `scheduler.js`, emitting a single warning upon threshold breach and a single recovery notice when metrics return to normal.
4. **Masked Secret Preservation (`••••`):** Returning masked credentials in `GET /api/alerts/config` prevents accidental shoulder-surfing or clipboard leaks, while `saveAlertsConfig()` and `testAlerts()` detect `'••••'` so editing unrelated fields never overwrites stored secrets with placeholder dots.
5. **MarkdownV2 Injection Protection:** `escapeMarkdownV2()` escapes all 18 Telegram reserved characters in dynamic titles, file paths, IP addresses, and error messages so Telegram API never rejects alerts with `400 Bad Request: can't parse entities`.
6. **Zero Secrets in Audit Ledger:** `ALERT_CONFIG_UPDATE` records only boolean `discordConfigured` / `telegramConfigured` / `emailConfigured` flags—never plaintext credentials.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **Test alerts work, but automatic CPU/RAM or security alerts never arrive** | **`Master Webhook Notification Switch`** is OFF (`Silenced`), or you forgot to click **`Save Settings`** after toggling it ON (or `emailEnabled` is OFF for SMTP) | Enable **`Master Webhook Notification Switch`** (and **`Enable`** inside the Email card if using SMTP), then click **`Save Settings`** and confirm the header pill reads **`Worker Active`** |
| **Telegram returns `401 Unauthorized`** | Invalid or revoked Bot Token, or leading/trailing typo copied from `@BotFather` | Generate or re-copy the full `<digits>:<token>` string from `@BotFather`, replace the masked value in **Telegram Bot Token**, click **`Send Test Alert`**, then **`Save Settings`** |
| **Telegram returns `400 Bad Request: chat not found`** | You have not initiated a chat with your bot yet, or the group/channel ID is missing the `-100` supergroup prefix | Send `/start` to your bot in Telegram (or add the bot to the group/channel), verify the exact ID via `@userinfobot`, and re-test |
| **Discord returns `HTTP 404` or `HTTP 429`** | `404`: Webhook was deleted in Discord Server Settings. `429`: Discord rate-limited burst alerts (e.g., during an active brute-force attack triggering many `AUTH_*_FAILED` events) | For `404`, create a new webhook in Discord and update the URL. For `429`, enable Fail2ban in **Firewall & Shield** (`Alt+F`) to ban brute-forcing IPs at the firewall level and reduce repeated auth-failure noise |
| **SMTP fails with `Connection timeout`, `ECONNREFUSED`, or `Invalid login`** | Port mismatch (`465` SSL vs. `587` STARTTLS), cloud VPS provider blocking outbound port `25`, or Gmail/Microsoft requiring an App Password instead of account password | Use port **`587`** (STARTTLS) or **`465`** (SSL/TLS) instead of `25`; generate a provider **App Password** or transactional SMTP key (SendGrid/Postmark/Resend/SES); verify with **`Test Email`** |
| **CPU or RAM alert fires again immediately after restarting `nexuscontrol`** | The anti-spam latches (`cpuAlertActive` / `ramAlertActive`) are stored in process memory inside `scheduler.js` and reset to `false` on service restart | Expected behavior if host utilization is still above the configured threshold at the first 5-minute tick after restart; no action needed unless utilization remains persistently high |
| **Want to clear a previously saved Discord URL, Telegram Token, or SMTP Password** | Leaving the masked `••••••••` value in the field instructs the backend to keep the existing stored secret | Clear the input field completely (empty string) and click **`Save Settings`** to remove the stored credential |
