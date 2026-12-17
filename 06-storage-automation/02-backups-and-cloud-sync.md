# Backups & Cloud Sync (Local, S3 & Google Drive)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `backups`
- **Keyboard Shortcut:** `Alt+7` / `Ctrl+7` (or Spotlight `Cmd/Ctrl + K` → *Backups* / *Trigger Manual Snapshot*)
- **Category:** `06-storage-automation` — Files, Backups & Task Scheduling

---

## 1. Overview & Access Control

The **Backups & Cloud Sync** module (`Automated Backup & Snapshot Engine`) packages host files, configurations, and auto-discovered live database dumps into streaming **Zstandard-compressed, AES-256-GCM authenticated encrypted archives** (`.tar.zst.enc`), manages recurring `node-cron` backup schedules with coordinated local + S3 retention pruning, replicates snapshots off-site to **S3-compatible object storage** (Cloudflare R2, AWS S3, Contabo Object Storage, MinIO, DigitalOcean Spaces, Ceph, Backblaze B2) and **Google Drive**, and provides atomic staged restoration.

The entire stack runs with **zero external cloud SDKs**—using pure Node.js 22 `node:crypto` (AES-256-GCM & AWS SigV4), `node:http`/`node:https` zero-memory streaming, `node:sqlite`, and native host `tar --zstd`.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Encrypted local `.tar.zst.enc` snapshots with auto MySQL/PostgreSQL hot-dumps, cron schedules + retention pruning, off-site S3 & Google Drive replication, Remote S3 browser/pull, and atomic staged restores |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `custom` *(hidden and blocked with `403 Forbidden` for `viewer`)* |
| **Granular Policy (FGAC)** | Enforced at `/api/backups` via `auth.requireRole(['superadmin', 'operator'], 'backups')` (`granular_policies.modules.backups`). |
| **Read vs. Write Permissions** | All permitted roles (`superadmin`, `operator`, and `custom` with `modules.backups`) have full access to list, create, download, sync, pull, schedule, configure cloud targets, restore, and delete backups. `viewer` has no access. |
| **License Tier & Behavior** | **Zero-Disruption Soft Gating:** `POST /api/backups/jobs` (`requireLicense()`), `POST /api/backups/s3` (`requireLicense('s3_sync')`), and `POST /api/backups/gdrive` (`requireLicense('gdrive_sync')`) allow `trial_active`, `licensed_active` (`pro`, `agency`, `enterprise`), and `grace_period`, returning HTTP `402 LICENSE_EXPIRED` if expired. **Manual snapshots, downloads, S3 pulls, and restores are never license-gated**, ensuring disaster recovery always works. |
| **OS Compatibility** | Cross-distro Linux (Debian/Ubuntu & AlmaLinux/RHEL) with GNU `tar` + `zstd` (`apt-get install -y zstd` / `dnf install -y zstd`). Database auto-discovery checks both Debian/Ubuntu (`/var/run/mysqld/mysqld.sock`, `/var/run/postgresql/`) and RHEL/AlmaLinux (`/run/mysqld/mysqld.sock`, `mysqld`/`mariadb`/`postgresql` systemd units). |

---

## 2. Interface Layout (Section-by-Section)

All cards, tables, and modals follow Light Mode (`bg-white`, `border-zinc-200`, `text-zinc-900`) and Dark Mode (`dark:bg-[#121215]`, `dark:border-zinc-800/80`, `dark:text-zinc-100`) tokens with emerald (`#10B981`), blue (`#3B82F6`), amber (`#F59E0B`), and red (`#EF4444`) accents.

### 2.1 Header Banner & Storage Metrics Strip (`BackupsView`)
- **Header Banner:**
  - Title **`Automated Backup & Snapshot Engine`** with emerald **`AES-256-GCM + zstd`** security badge.
  - Repository subtitle showing active vault path (default `/opt/nexus_backups`) and **`Root-Only (0700)`** permission indicator.
  - Action buttons (wrap cleanly on mobile):
    - **`Setup Guide`** — Opens the interactive multi-tab `BackupSetupGuideModal` (Quickstart, provider-specific S3 walkthroughs for R2/Contabo/AWS/MinIO/B2, Google Drive OAuth2 setup, and Restore instructions).
    - **`Cloud Sync`** — Opens the **Cloud Replication & Off-Site Storage** configuration modal (displays a pulsing emerald indicator dot when S3 or Google Drive replication is active).
    - **Refresh** icon button (`Refresh Backups`).
    - Emerald **`Create Snapshot`** CTA (also reachable directly from Spotlight `Cmd/Ctrl + K` → *Trigger Manual Snapshot*).
- **3-Card KPI Strip (`grid-cols-1 sm:grid-cols-3`):**
  1. **`Total Archives`:** Count of recorded snapshots in SQLite.
  2. **`Storage Consumed`:** Formatted total bytes across local archives (`AES encrypted`).
  3. **`Replication & Profiles`:** Active scheduled job count plus live cloud sync status (`S3 & GDrive Active`, `S3 Active`, `GDrive Active`, or `Local only`).

### 2.2 Sub-Tabs Bar (`Available Archives`, `Scheduled Jobs`, `Remote S3`)
1. **`Available Archives (<N>)`:**
   - Search filter (`Search archives by name, path or filename...`) matching name, filename, or target paths.
   - Horizontally scrollable table (`overflow-x-auto`) showing:
     - **`Archive & Filename`** (display name + `nexus_backup_<name>_<ts>.tar.zst.enc`)
     - **`Type`** (`manual` blue, `auto` purple, or `s3_pull` blue)
     - **`Size & Security`** (lock icon for encrypted `.enc` archives + formatted size)
     - **`Cloud Sync`** (per-archive S3 pill: emerald **`Synced`**, pulsing amber **`Uploading`**, rose **`Failed`** with hover error tooltip, or `Local`; plus amber **`GDrive`** pill when Google Drive replication is enabled)
     - **`Created Date`**, **`Target Paths`** (tag chips)
     - **`Actions`:** **`Upload to S3` / `Retry S3 Upload`** (shown when S3 is configured and archive is not yet synced), **`Restore Archive`**, **`Download Encrypted Archive`**, and **`Delete Archive`**.
2. **`Scheduled Jobs (<N>)`:**
   - Header **`Add Backup Job`** CTA.
   - Table listing **`Job Name`**, **`Cron Schedule`** (5-field expression badge), **`Target Paths`**, **`Retention Limit`** (`Keep last N`), **`Last Run`**, interactive **`Active` / `Paused`** toggle, and **`Run Backup Now`** (`Play`) + **`Delete Job`** (`Trash2`) buttons.
3. **`Remote S3 (<N>)`** *(enabled once S3 credentials are configured)*:
   - Displays active bucket, optional prefix pill, **`Path-Style`** badge (if enabled), and **`Refresh Bucket`** button.
   - Lists remote `.tar.zst.enc` and `.tar.zst` objects via `ListObjectsV2` (up to `500` keys) with **`Object Filename & Key`**, **`Size`**, **`Last Modified`**, **`Local Status`** (`In Local Vault` vs. `Remote Only`), and actions (**`Pull to Local`** streaming download into `/opt/nexus_backups`, and **`Delete Remote S3 Object`**).

### 2.3 Interactive Configuration & Operation Modals
- **`Create Encrypted Zstandard Snapshot` (`Create Snapshot`):** Shows live **Database Auto-Discovery** banners (`PostgreSQL Engine Detected` / `MySQL / MariaDB Detected` — hot-dumped automatically), **`Snapshot Name`**, 6 **Preset Path Chips** (`/var/www`, `/etc/nginx`, `/etc/letsencrypt`, `/etc/systemd/system`, `/opt/nexus-demo-data`, `/opt/NexusControl`), custom absolute path adder, and **`Start Encrypted Snapshot`**.
- **`New Scheduled Backup Job` (`Add Backup Job`):** Database Auto-Discovery banner, **`Job Profile Name`**, **`Schedule Preset`** dropdown (`Daily at Midnight 0 0 * * *`, `Every 12 Hours 0 */12 * * *`, `Every 6 Hours 0 */6 * * *`, `Weekly on Sunday 0 0 * * 0`, `Hourly 0 * * * *`, or **`Custom Cron Expression...`**), **`Retention Limit`** range slider (`1 to 30` snapshots; backend allows `1–100`), preset + custom target paths, and **`Save Job Profile`**.
- **`Cloud Replication & Off-Site Storage` (`Cloud Sync`):** Two-tab modal:
  - **`Amazon S3 / R2` Tab:** `Cloud Storage Provider` selector (`Cloudflare R2`, `Amazon Web Services (AWS S3)`, `MinIO`, `DigitalOcean Spaces`, `Custom S3-Compatible Endpoint`), `Bucket Name`, `Region`, `Custom Endpoint URL`, `Key Prefix`, **`Force Path Style`** toggle, `Access Key ID`, `Secret Access Key`, **`Enable S3 Replication`** toggle, **`Test S3 Connection`**, and **`Save Configuration`**.
  - **`Google Drive` Tab:** `Google OAuth2 Client ID`, `Google OAuth2 Client Secret`, `Google OAuth2 Refresh Token`, optional `Target Folder ID` (empty = Drive Root), **`Enable Google Drive Replication`** toggle, **`Test GDrive Connection`**, and **`Save Configuration`**.
- **`CONFIRM FULL SYSTEM RESTORATION` (Red Restore Gate):** Displays archive filename & size, overwrite warning, **`Target Destination Directory`** (defaults to `/`), exact-match **`Type RESTORE to confirm`** input, and **`CONFIRM & RESTORE`** button.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Create Snapshot` → `Start Encrypted Snapshot` | Header / Modal | Validates paths, hot-dumps active PostgreSQL/MySQL, creates `tar --zstd` + AES-256-GCM `.tar.zst.enc`, fires async S3 & Google Drive uploads | `superadmin`, `operator`, `custom` (`backups`) | Modal form; Audit: **`BACKUP_CREATE_MANUAL`** |
| `Upload to S3` / `Retry S3 Upload` | Archives Row | Streams existing local archive to S3 via SigV4 `PUT` (`POST /api/backups/:filename/sync-s3`) | `superadmin`, `operator`, `custom` (`backups`) | Instant; Audit: **`BACKUP_S3_UPLOAD_SUCCESS`** / **`FAILED`** |
| `Download Encrypted Archive` | Archives Row | Streams `.tar.zst.enc` (or `.tar.zst`) binary via authenticated fetch (`GET /api/backups/:filename/download`) | `superadmin`, `operator`, `custom` (`backups`) | None |
| `Restore Archive` → `CONFIRM & RESTORE` | Archives Row / Red Modal | Decrypts + extracts to `/tmp/nexus_restore_stage_*` (`0700`) and copies into `destinationPath` (`POST /api/backups/:filename/restore`) | `superadmin`, `operator`, `custom` (`backups`) | Type **`RESTORE`**; Audit: **`BACKUP_RESTORE`** |
| `Delete Archive` | Archives Row / Modal | Deletes local archive file from disk and purges SQLite row (`DELETE /api/backups/:filename`) | `superadmin`, `operator`, `custom` (`backups`) | Confirm modal; Audit: **`BACKUP_DELETE`** |
| `Add Backup Job` → `Save Job Profile` | `Scheduled Jobs` Tab | Validates cron + target paths, saves to `backup_jobs` (`retentionLimit` 1–30 UI / 1–100 API), registers `node-cron` task | `superadmin`, `operator`, `custom` (`backups`); active license | Modal form; Audit: **`BACKUP_JOB_CREATE`** |
| `Active` / `Paused` Toggle & `Run Backup Now` | `Scheduled Jobs` Row | Pauses/resumes cron task (`/jobs/:id/toggle`) or triggers immediate execution with S3-before-prune coordination (`/jobs/:id/run`) | `superadmin`, `operator`, `custom` (`backups`) | Instant; Auto run logs **`BACKUP_CREATE_AUTO`** |
| `Delete Job` | `Scheduled Jobs` Row | Stops cron timer and removes job from `backup_jobs` (leaves existing archives intact) | `superadmin`, `operator`, `custom` (`backups`) | `ConfirmModal`; Audit: **`BACKUP_JOB_DELETE`** |
| `Test S3 Connection` / `Save Configuration` | `Cloud Sync` → `Amazon S3 / R2` | Tests `ListObjectsV2` (`MaxKeys=1`, `15s` timeout); encrypts `secret_key` with AES-256-GCM (`enc:v1:`) in `s3_configs` | `superadmin`, `operator`, `custom` (`backups`); `s3_sync` license | Audit on save: **`BACKUP_S3_CONFIG_UPDATE`** |
| `Pull to Local` / `Delete Remote S3 Object` | `Remote S3` Tab | Streams remote archive atomically via `.part` rename into `/opt/nexus_backups` (`POST /s3/pull`) or deletes object (`DELETE /s3/objects`) | `superadmin`, `operator`, `custom` (`backups`) | Delete uses `ConfirmModal`; Audit: **`BACKUP_S3_PULL`** / **`BACKUP_S3_DELETE`** |
| `Test GDrive Connection` / `Save Configuration` | `Cloud Sync` → `Google Drive` | Refreshes OAuth2 access token, verifies folder/Drive access; encrypts `client_secret` & `refresh_token` (`enc:v1:`) in `gdrive_configs` | `superadmin`, `operator`, `custom` (`backups`); `gdrive_sync` license | Audit on save: **`BACKUP_GDRIVE_CONFIG_UPDATE`** |

### Secrets Encryption at Rest (`backend/backupCrypto.js`)
- S3 `secret_key`, Google Drive `client_secret`, and Google Drive `refresh_token` are encrypted before SQLite storage using **AES-256-GCM** with key `SHA-256(BACKUP_ENCRYPTION_KEY)` in format `enc:v1:<12-byte-ivHex>:<16-byte-tagHex>:<cipherHex>`.
- `GET /api/backups/s3` and `GET /api/backups/gdrive` always mask stored secrets as `••••••••<last4>`. Submitting a masked placeholder (`••••...`) on subsequent saves preserves the existing encrypted secret without requiring re-entry.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Create an On-Demand Encrypted Snapshot & Download It
1. Press **`Alt+7`** (or **`Ctrl+7`**) to open **Backups**, then click **`Create Snapshot`** (or press `Cmd/Ctrl + K` → *Trigger Manual Snapshot*).
2. Check **Database Auto-Discovery** to confirm whether local PostgreSQL and/or MySQL/MariaDB engines will be automatically hot-dumped into the archive.
3. Enter a **`Snapshot Name`** (e.g., `pre_upgrade_prod`).
4. Toggle preset path chips (e.g., **`Web Roots (/var/www)`**, **`Nginx Config (/etc/nginx)`**, **`SSL Certs (/etc/letsencrypt)`**) and/or add custom absolute paths (e.g., `/opt/myapp`).
5. Click **`Start Encrypted Snapshot`**. NexusControl hot-dumps detected DBs, streams `tar --zstd` through AES-256-GCM into `/opt/nexus_backups/`, and kicks off off-site cloud replication if enabled.
6. In **`Available Archives`**, click the blue **`Download Encrypted Archive`** icon to save the `.tar.zst.enc` file locally. *(Back up `BACKUP_ENCRYPTION_KEY` from `/opt/NexusControl/.env` separately in your password manager—you need it to decrypt archives on a fresh host!)*

### Workflow 2: Connect Cloudflare R2 / AWS S3 / Contabo / MinIO or Google Drive
1. Click **`Cloud Sync`** in the top header (or click **`Setup Guide`** for step-by-step provider instructions).
2. **For S3-Compatible Storage (`Amazon S3 / R2` tab):**
   - Select your **Cloud Storage Provider** (e.g., `Cloudflare R2`, `AWS S3`, `MinIO`, `DigitalOcean Spaces`, or `Custom S3-Compatible Endpoint`).
   - Enter **`Bucket Name`**, **`Region`** (`auto` for R2, `us-east-1` for AWS/MinIO, or your provider's region), **`Custom Endpoint URL`** (e.g., `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` or `https://eu2.contabostorage.com`; leave blank for standard AWS S3), and optional **`Key Prefix`** (e.g., `backups/prod-eu-01/`).
   - Enable **`Force Path Style`** for Contabo Object Storage, MinIO, Ceph, or IP-based endpoints (keep off for standard AWS S3/R2 virtual-hosted buckets).
   - Paste **`Access Key ID`** and **`Secret Access Key`**, toggle **`Enable S3 Replication`** ON, click **`Test S3 Connection`** to confirm `ListObjectsV2` succeeds, then click **`Save Configuration`**.
3. **For Google Drive (`Google Drive` tab):**
   - Paste your **`Google OAuth2 Client ID`**, **`Client Secret`**, **`Refresh Token`**, and optional **`Target Folder ID`** (from the Drive folder URL).
   - Toggle **`Enable Google Drive Replication`** ON, click **`Test GDrive Connection`** to verify token refresh & folder access, then click **`Save Configuration`**.

### Workflow 3: Set Up a Nightly Automated Backup Schedule with Retention Pruning
1. Switch to the **`Scheduled Jobs`** tab and click **`Add Backup Job`**.
2. Enter **`Job Profile Name`** (e.g., `Nightly Production Backup`).
3. Choose **`Daily at Midnight (00:00 UTC) (0 0 * * *)`** (or pick `Custom Cron Expression...` such as `0 2 * * *`).
4. Drag **`Retention Limit`** to **`7`** snapshots (keeps the newest 7 snapshots per job).
5. Select target directories (e.g., `/var/www`, `/etc/nginx`, `/etc/letsencrypt`) and click **`Save Job Profile`**.
6. Click the green **`Run Backup Now`** (`Play`) button to verify an end-to-end run immediately. On every scheduled execution, NexusControl waits for S3 upload completion before pruning older archives both locally and from S3.

### Workflow 4: Safely Restore a Backup Archive (Local or Pulled from S3)
1. If restoring a disaster-recovery archive stored only in S3, open the **`Remote S3`** tab and click **`Pull to Local`** on the target object to stream it atomically into `/opt/nexus_backups/`.
2. In **`Available Archives`**, click the amber **`Restore Archive`** (`RotateCcw`) icon on the desired snapshot.
3. Review the archive filename and size, and set **`Target Destination Directory`**:
   - For a safe dry-run inspection without overwriting live files, enter a staging path such as `/tmp/restore_preview`.
   - For an in-place full system restore, leave as `/`.
4. Type **`RESTORE`** in the confirmation box and click **`CONFIRM & RESTORE`**. NexusControl authenticates the AES-256-GCM 28-byte footer, extracts via `tar --zstd` into an isolated `/tmp/nexus_restore_stage_*` (`0700`) staging directory, copies into the destination, and cleans up the staging folder.
5. If database dumps (`mysql_dump.sql` / `postgres_dump.sql`) were bundled, locate them in the restored temp dump folder and import them manually via `mysql` / `psql` when ready.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

Mounted at `/api/backups` in `/opt/NexusControl/backend/server.js` behind `auth.authMiddleware` and `auth.requireRole(['superadmin', 'operator'], 'backups')`. No SSE streams or polling timers are used.

| Method | Endpoint | Extra Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/backups` | — | Lists all SQLite `backups` rows (with `isEncrypted`, `existsOnDisk`, `s3Status`) and repository storage stats (`statfsSync`) |
| `POST` | `/api/backups/manual` | — | Creates an immediate encrypted `.tar.zst.enc` snapshot (`{ name, targetPaths }`); `409` if another backup is in progress |
| `POST` | `/api/backups/:filename/sync-s3` | — | Forces/retries S3 upload for a local archive (`pending` → `synced` \| `failed`) |
| `POST` | `/api/backups/:filename/restore` | — | Decrypts and stages extraction into `{ destinationPath }` (`403` on traversal/blocked paths) |
| `GET` | `/api/backups/:filename/download` | — | Streams local archive binary (`res.download`) |
| `DELETE` | `/api/backups/:filename` | — | Deletes local archive file and SQLite record |
| `GET` | `/api/backups/jobs` | — | Lists scheduled `backup_jobs` profiles |
| `POST` | `/api/backups/jobs` | `requireLicense()` | Creates and registers a `node-cron` backup job (`name`, `cronSchedule`, `targetPaths`, `retentionLimit`) |
| `DELETE` | `/api/backups/jobs/:id` | — | Stops cron task and deletes job profile |
| `POST` | `/api/backups/jobs/:id/toggle` | — | Pauses or resumes job (`{ isActive: true\|false }`) |
| `POST` | `/api/backups/jobs/:id/run` | — | Executes job immediately (`awaitS3: true`, followed by `enforceRetentionPolicy`) |
| `GET` | `/api/backups/detect-dbs` | — | Detects active local MySQL/MariaDB and PostgreSQL engines |
| `GET` | `/api/backups/s3` | — | Returns S3 config with masked `secretKey` |
| `POST` | `/api/backups/s3` | `requireLicense('s3_sync')` | Encrypts and saves S3 configuration (`s3_configs`) |
| `POST` | `/api/backups/s3/test` | — | Tests S3 credentials via SigV4 `GET ?list-type=2&max-keys=1` (`15s` timeout) |
| `GET` | `/api/backups/s3/objects` | — | Lists up to `500` remote `.tar.zst.enc` / `.tar.zst` objects in bucket/prefix |
| `POST` | `/api/backups/s3/pull` | — | Streams remote S3 object via `.part` atomic rename into `BACKUP_DIR` and registers it in `backups` (`type: 's3_pull'`) |
| `DELETE` | `/api/backups/s3/objects` | — | Deletes remote S3 object by `{ key }` |
| `GET` | `/api/backups/gdrive` | — | Returns Google Drive config with masked `clientSecret` & `refreshToken` |
| `POST` | `/api/backups/gdrive` | `requireLicense('gdrive_sync')` | Encrypts and saves Google Drive OAuth2 config (`gdrive_configs`) |
| `POST` | `/api/backups/gdrive/test` | — | Refreshes access token and verifies target folder (`drive/v3/files/:id`) or Drive user quota (`drive/v3/about`) |

### 5.2 Storage, SQLite Schema, OS Commands & Audit Events
- **Local Backup Vault:** `/opt/nexus_backups` (overridable via `BACKUP_DIR` env var), enforced mode `0700`; archive files written with mode `0600`.
- **Encryption Key:** `BACKUP_ENCRYPTION_KEY` in `/opt/NexusControl/.env` (auto-generated 256-bit random hex on first use if unset; hashed via SHA-256 to derive the 32-byte AES-256-GCM key).
- **SQLite Tables (`/opt/NexusControl/backend/metrics.db`):**
  - `backups` (`id`, `filename`, `name`, `size_bytes`, `type`, `job_id`, `status`, `created_at`, `paths`, `s3_status`, `s3_key`, `s3_synced_at`, `s3_error`)
  - `backup_jobs` (`id`, `name`, `cron_schedule`, `target_paths`, `retention_limit`, `created_at`, `last_run`, `next_run`, `is_active`)
  - `s3_configs` (`id`, `provider`, `endpoint`, `region`, `bucket`, `access_key`, `secret_key`, `active`, `prefix`, `force_path_style`)
  - `gdrive_configs` (`id`, `client_id`, `client_secret`, `refresh_token`, `folder_id`, `active`)
- **OS Binaries Invoked (zero shell interpolation via `spawn` / `execFileSync`):**
  - `tar --zstd -cpf - ...` (create) and `tar --zstd -xpf - -C <stagingDir>` (extract)
  - `mysqldump --all-databases --routines --events` (`300s` timeout)
  - `sudo -u postgres pg_dumpall` (fallback `pg_dumpall`, `300s` timeout)
  - `systemctl is-active <service>` (`2s` timeout)
- **Audit Log Events (`SHA-256` hash-chained ledger):**
  - `BACKUP_CREATE_MANUAL`, `BACKUP_CREATE_AUTO`, `BACKUP_RESTORE`, `BACKUP_DELETE`
  - `BACKUP_JOB_CREATE`, `BACKUP_JOB_DELETE`
  - `BACKUP_S3_CONFIG_UPDATE`, `BACKUP_S3_UPLOAD_SUCCESS`, `BACKUP_S3_UPLOAD_FAILED`, `BACKUP_S3_PULL`, `BACKUP_S3_DELETE`
  - `BACKUP_GDRIVE_CONFIG_UPDATE`, `BACKUP_GDRIVE_UPLOAD_SUCCESS`, `BACKUP_GDRIVE_UPLOAD_FAILED`
- **Automated Failure Alerts:** Backup creation, S3 replication, and Google Drive replication failures automatically trigger `alertEngine.sendAlert(..., 'error', 'backup')` to configured Telegram/Discord/SMTP channels.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict Path Validation (`validateSafePath`):** Both backup target paths and restore destinations must be non-empty absolute paths with zero null bytes (`\0`) and zero `..` segments; `/etc/shadow`, `/etc/gshadow`, `/proc`, `/sys`, and `/dev` are unconditionally blocked (`403`).
- **Concurrency & Overlap Locks:** Global `activeBackupLock` prevents concurrent snapshots from saturating disk I/O (`409 BACKUP_IN_PROGRESS`); per-job `runningJobs` prevents overlapping cron ticks.
- **Coordinated S3-Before-Prune Retention:** Scheduled runs await S3 upload completion (`awaitS3: true`) and `enforceRetentionPolicy()` waits on `pendingS3Uploads` before deleting an overflow local archive, then deletes the corresponding remote S3 object as well.
- **Authenticated Encryption & Atomic Staged Restore:** AES-256-GCM verifies the 16-byte authentication tag across the entire stream before finishing extraction; extraction happens in an isolated `/tmp/nexus_restore_stage_*` (`0700`) directory first, cleaned up unconditionally in `finally`.
- **Atomic S3 Downloads:** `downloadFromS3()` writes to `<filename>.<ts>.part` (`0600`) and atomically renames on completion, deleting the `.part` file on error.
- **Failure Cleanup:** Partial `.tar.zst.enc` archives and temporary `/tmp/nexus_db_dumps_*` folders are automatically unlinked/removed if snapshot creation fails.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`tar command failed` / `zstd: Cannot exec: No such file or directory`** | The `zstd` compression binary is not installed on the host. | Install `zstd`: `sudo apt-get install -y zstd` (Debian/Ubuntu) or `sudo dnf install -y zstd` (AlmaLinux/RHEL), then retry the snapshot. |
| **`AES-256-GCM authentication failed` during restore** | `BACKUP_ENCRYPTION_KEY` in `/opt/NexusControl/.env` differs from the key that created the archive (e.g., migrating to a new VPS), or the archive file was corrupted/truncated. | Restore the original `BACKUP_ENCRYPTION_KEY` into `/opt/NexusControl/.env`, restart `nexuscontrol`, and re-run restore. If the file came from S3, re-pull it to rule out disk corruption. |
| **S3 `SignatureDoesNotMatch`, `NoSuchBucket`, or TLS hostname mismatch** | Wrong `Region` (`auto` required for R2), missing/wrong `Force Path Style` setting, or stale VPS clock (`> 15 min` skew fails SigV4). | Enable **`Force Path Style`** for Contabo, MinIO, Ceph, or IP endpoints; disable it for AWS S3/R2. Confirm endpoint has no trailing bucket name, verify `timedatectl` NTP sync, and click **`Test S3 Connection`**. |
| **Google Drive `invalid_grant` or `Token has been expired or revoked`** | Google Cloud OAuth consent screen is still in **Testing** mode (refresh tokens expire after 7 days), or user revoked access. | Publish your Google Cloud OAuth app to **Production** (or re-issue a fresh refresh token via OAuth Playground following the built-in **`Setup Guide → Google Drive`**), update the Refresh Token in **Cloud Sync**, and run **`Test GDrive Connection`**. |
| **Snapshot fails with `ENOSPC` / root partition fills up** | `backupEngine` does not block snapshot creation with a hard free-space floor—large directories or DB dumps in `/tmp` + `/opt/nexus_backups` exhausted disk space. | Check `df -h` (and `Storage Consumed` card), prune old archives or lower job **Retention Limit**, or point `BACKUP_DIR` in `/opt/NexusControl/.env` to a larger attached volume and restart `nexuscontrol`. |
| **Multi-GB S3 upload times out after 15 minutes** | `uploadToS3()` and `downloadFromS3()` use a `15-minute` (`900s`) native HTTP streaming timeout. | Split very large paths into separate targeted backup jobs (e.g., separate web assets from databases) or verify VPS egress bandwidth to your chosen S3 region. |
| **Database auto-dump warning (`mysqldump` Access Denied)** | Root local `unix_socket` auth failed for `mysqldump --all-databases`. | Verify `sudo mysqldump --all-databases --no-data > /dev/null` works as the `nexuscontrol` service user (root by default) or configure `/root/.my.cnf` (`0600`) with local credentials. |
