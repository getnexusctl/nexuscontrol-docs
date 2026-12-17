# Files (Enterprise File Manager & Monaco Code Editor)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `files`
- **Keyboard Shortcut:** `Alt+2` / `Ctrl+2` (or Spotlight `Cmd/Ctrl + K` → *Files*)
- **Category:** `06-storage-automation` — Files, Backups & Task Scheduling

---

## 1. Overview & Access Control

The **Files** module is NexusControl's full-featured Linux filesystem explorer and browser-based code editor. It combines desktop-grade file management—breadcrumb navigation with live path autocomplete, List and Grid views, drag-and-drop moving and uploading, multi-select bulk actions, recursive filename and content grep search, POSIX `chmod` editing, `.tar.gz`/`.zip` archiving and extraction, a reversible Recycle Bin (`.trash`), and background task tracking—with a built-in **Monaco Code Editor**, **Image Viewer**, **PDF Viewer**, and **Hex Viewer**.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Host filesystem browsing, syntax-highlighted editing (Monaco), resumable chunked uploads, single/batch archive downloads, POSIX `chmod`, `.tar.gz`/`.zip` compress & extract, recursive/grep search, and safe Recycle Bin deletion |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `custom` *(strictly hidden and blocked for `viewer`)* |
| **Granular Policy (FGAC)** | Requires `granular_policies.modules.files = true` **and** at least one path in `granular_policies.resources.allowed_directories` for `custom` users (`filesRouter.js` → `enforceDirectoryJail`). |
| **Read vs. Write Permissions** | `superadmin` and `operator` have full read/write access (excluding blocked paths like `/etc/shadow`, `/etc/gshadow`, and protected delete roots). `viewer` receives HTTP `403 Forbidden` on all `/api/files/*` routes. `custom` users are strictly jailed inside `allowed_directories`; any `..` traversal, null byte (`\0`), or out-of-jail path is rejected (`403` / `400`) and logged as **`SECURITY_VIOLATION`** in the SHA-256 audit ledger. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication, RBAC/FGAC, and directory-jail middleware. |
| **OS Compatibility** | Cross-distro Linux (`node:fs`, `du`, `chmod`, `tar`, `zip`, `unzip`, `/proc/mounts`, `/etc/passwd`, `/etc/group`). Works identically on Debian/Ubuntu and AlmaLinux/RHEL; batch downloads automatically stream `.zip` when `/usr/bin/zip` or `/bin/zip` is installed and fall back to `.tar.gz` via `tar`. |

---

## 2. Interface Layout (Section-by-Section)

All surfaces support Light Mode (`bg-white`, `bg-zinc-50`, `border-zinc-200`) and Dark Mode (`dark:bg-zinc-950`, `dark:border-zinc-800/80`) with emerald (`#10B981`) primary accents.

### 2.1 Left Navigation Sidebar (`FileSidebar`)
Docked on desktop (`w-64 sm:w-72`) and revealed via a mobile hamburger drawer button on `< md` viewports:
- **Quick Access:** Six built-in host bookmarks—**`Root (/)`**, **`Root Home`** (`/root`), **`NexusControl`** (`/opt/NexusControl`), **`Config (/etc)`**, **`System Logs`** (`/var/log`), and **`Operations (/opt)`**.
- **Pinned Folders:** Up to **`8`** user-pinned custom folders persisted in browser `localStorage` (`nx_fm_quick_access`), added/removed via any folder's context menu (`Add to Quick Access` / `Remove from Quick Access`) with a live `N/8` counter.
- **Storage Mounts:** Dynamically reads `/proc/mounts` (`GET /api/files/mounts`, excluding `/dev/loop*` snap/loop devices), displaying each mount point, a usage progress bar (emerald `<= 85%`, red `> 85%`), and free/total capacity. Clicking any mount jumps directly to it.
- **Trash Bin Footer:** Opens **`Recycle Bin (.trash)`** (`TrashModal`) with a live badge showing the count of recoverable items stored in `/opt/NexusControl/.trash`.

### 2.2 Top Navigation & Search Toolbar (`FileTopBar`)
- **Row 1 — Path & Primary Actions** *(two-row layout on mobile `< md`, unified single row on desktop)*:
  - **History Controls:** **`Back`** (`Alt+←`), **`Forward`** (`Alt+→`), and **`Parent Directory`** (`Alt+↑` / `Backspace`).
  - **Interactive Breadcrumb & Quick Path Bar:** Click any path segment to jump upward, or drag selected files/folders onto any breadcrumb segment to move them. Clicking empty bar space, tapping the **`Edit3`** pencil icon, or pressing **`P` / `Alt+D`** opens **`PathAutocomplete`** (live completion for directories and files via `/api/files/autocomplete?type=all`) with **`Go`** and **`Esc`** cancel.
  - **Contextual Bulk Actions (`Actions <N>`):** Appears in emerald whenever one or more items are selected, offering **`Copy to...`**, **`Move to...`**, **`Compress (.tar.gz)`**, **`Compress (.zip)`**, **`Download (Bundle)`**, **`Permissions (chmod)`**, and **`Delete Selected (<N>)`**.
  - **Creation & View Controls:** Desktop **`Folder`**, **`File`**, and emerald **`Upload`** buttons (moved to a floating action button on mobile), **`Show/Hide hidden files`** toggle (`Eye`/`EyeOff`, shortcut `.` or `H`), **`List View` / `Grid View`** toggle (`V`), **Refresh**, **`Full-Screen View`** (`F` / `Esc`), and **`Keyboard Shortcuts Guide`** (`?`).
- **Row 2 — Search & Grep Filter Bar:**
  - Search input (`/` or `Ctrl+F`) with live client-side filtering in the current folder or backend search when modifiers are toggled:
    - **`Recursive`** (`Alt+R`): Walks subdirectories recursively via `GET /api/files/search?recursive=true` (skips `/proc` and `/sys`).
    - **`Grep`**: Searches inside non-binary text files up to **`2 MB`** (`GET /api/files/search?content=true`), returning matched line numbers and up to 150-character snippets (capped at `200` results / `5s` timeout).

### 2.3 File & Directory Listing (`FileTable` & `FileContextMenu`)
- **Desktop List View (`>= md`):** Sticky sortable table with Select-All checkbox, **`Name`** (file-type icons + symlink target indicator), **`Size`** (formatted bytes), **`Mode`** (POSIX string e.g. `drwxr-xr-x` and octal), **`Owner:Group`** (resolved from `/etc/passwd` & `/etc/group`), **`Modified`** timestamp, and per-row action trigger. Supports multi-select (`Ctrl+Click`, `Shift+Click`, `Ctrl+A`) and HTML5 drag-and-drop moving into subdirectories or breadcrumbs.
- **Mobile List View (`< md`):** Stacked touch-friendly rows showing icon, filename, size/mode metadata, checkbox, and a three-dot menu trigger.
- **Grid View:** Responsive 2-to-8-column icon cards (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8`).
- **Context Menu (`FileContextMenu`):** Renders as a viewport-clamped floating menu on desktop right-click and as a full-width **Mobile Bottom Sheet** with a pull handle and **`Cancel`** footer on `< 768px` viewports. Actions adapt dynamically to selection count and file type: **`Open Folder`** / **`Preview Image`** / **`View PDF`** / **`Open`**, **`Edit with Monaco`**, **`View Hex Dump`**, **`Download File`**, **`Paste/Move into folder`**, **`Extract Archive`** (for `.zip`, `.tar`, `.tar.gz`, `.tgz`, `.tar.bz2`, `.tbz2`, `.tar.xz`, `.txz`), **`Copy`**, **`Copy To...`**, **`Cut`**, **`Duplicate`**, **`Rename`**, **`Permissions (chmod)`**, **`Compress to Archive`**, **`Add/Remove Quick Access`**, **`Details`**, **`Move to Trash`**, and **`Permanent Delete`**.

### 2.4 Monaco Code Editor & Built-In Viewers
- **Monaco Code Editor (`CodeEditorModal`):**
  - Full-viewport (`100dvh`) overlay synced to NexusControl's active theme (`nexus-dark` or `light` via `registerNexusMonacoTheme`) and JetBrains Mono font stack.
  - Header: file icon, full path (or short filename on `< 768px` mobile), amber **`Modified`** unsaved-changes badge, **`Wrap: ON/OFF`** toggle, emerald **`Save (Ctrl+S)`** button, and **`Close (Esc)`** button (prompts confirmation if unsaved changes exist).
  - Automatic syntax detection for 30+ languages/configs: `Dockerfile`, `.env*` (`ini`), JavaScript/TypeScript (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`), `json`/`jsonc`, `html`, `css`/`scss`/`less`, `python`, `shell` (`.sh`, `.bash`, `.zsh`, `.ksh`), `yaml`, `toml`/`conf`/`ini`/`cfg`, `sql`, `markdown`, `xml`/`svg`, `rust`, `go`, `c`/`cpp`, `java`, `php`, `ruby`, `lua`, and `plaintext`.
  - Mobile-adaptive options: `12px` font (`13px` on desktop) and minimap automatically disabled below `768px`.
  - Footer status bar: detected language, live UTF-8 byte size, total line count, live **`Ln X, Col Y`** cursor indicator, and `UTF-8`.
- **Media, Binary & Metadata Modals:**
  - **`ImageViewerModal`** & **`PdfViewerModal`:** Authenticated inline previews via `/api/files/download`.
  - **`HexViewerModal`:** Hexadecimal + ASCII dump preview modal.
  - **`FileDetailsModal`:** Displays `lstat` metadata (type, path, symlink target, permissions, octal mode, `owner:group`, UID/GID, MIME type, `mtime`/`atime`/`ctime`/`birthtime`) plus an on-demand **`Calculate Folder Size`** action (`du -sb` with `15s` timeout and instant `SIGTERM` abort when closed).
- **Footer Status Bar (`FileStatusBar`):** Displays total item count, selected item count and total byte size, clipboard status (`cut`/`copied`), **`Hotkeys`** button, and **`Tasks`** popover button (`TaskPopover`, tracking background `copy`, `move`, `archive`, and `extract` jobs).

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Folder` (`Shift+N`) / `File` (`N`) | Top Bar / Context Menu | Creates directory (`POST /api/files/mkdir`) or empty file (`POST /api/files/create`); strips `/` and `\` from names and rejects collisions | `superadmin`, `operator`, `custom` (`files` + jail) | Name input prompt; no audit event |
| `Upload` / Drag-and-Drop Overlay | Top Bar / Main Canvas | Resumable chunked upload (`UploadModal`: **1 MB** chunks with `Pause`/`Resume`/`Cancel`; Drag-and-Drop tray: **2 MB** chunks; backend `multer` cap: **100 MB per chunk**) staged in `/opt/NexusControl/.uploads` and assembled via `/api/files/upload/complete` | `superadmin`, `operator`, `custom` (`files` + jail) | Progress modal/tray; no audit event |
| `Edit with Monaco` → `Save (Ctrl+S)` | Context Menu / `CodeEditorModal` | Loads up to **`2 MB`** text via `GET /api/files/read` (rejects binary files containing null bytes in first `1024` bytes); writes UTF-8 via `POST /api/files/save` | `superadmin`, `operator`, `custom` (`files` + jail) | Unsaved-close confirm; Audit: **`FILE_WRITE`** |
| `Download File` / `Download (Bundle)` | Context Menu / Bulk Actions | Single file downloads via `GET /api/files/download`; multiple items or folders stream a live `.zip` (or `.tar.gz` fallback) via `POST /api/files/download-batch` | `superadmin`, `operator`, `custom` (`files` + jail) | None |
| `Rename` (`F2`) / `Duplicate` | Context Menu | Renames in place (`POST /api/files/rename`) or duplicates as `<name> (copy N)` (`POST /api/files/duplicate`) | `superadmin`, `operator`, `custom` (`files` + jail) | Rename input prompt; no audit event |
| `Copy` (`Ctrl+C`) / `Cut` (`Ctrl+X`) / `Paste` (`Ctrl+V`) / `Copy To...` / `Move to...` | Context Menu / Bulk Actions / Drag-and-Drop | Dry-runs conflicts (`/conflicts` or `/move/check`, rejecting self/descendant moves), opens `ConflictModal` (`overwrite`, `skip`, `keepBoth`), and executes copy/move (with cross-mount `EXDEV` copy+remove fallback) | `superadmin`, `operator`, `custom` (`files` + jail) | Conflict / Move confirm modal; Audit on move: **`FILE_MOVE`** |
| `Permissions (chmod)` → `Apply Permissions` | Context Menu / Bulk Actions → `ChmodModal` | Interactive 3×3 Owner/Group/Others (`r`/`w`/`x`) matrix updating single or batch paths via `POST /api/files/chmod` (optional `-R` recursive for directories) | `superadmin`, `operator`, `custom` (`files` + jail) | Modal; Audit: **`FILE_CHMOD`** |
| `Compress (.tar.gz)` / `Compress (.zip)` | Context Menu / Bulk Actions | Spawns background `tar -czf` or `zip -r` via `POST /api/files/archive` tracked in `Tasks` popover | `superadmin`, `operator`, `custom` (`files` + jail) | Archive name prompt; no audit event |
| `Extract Archive` | Context Menu (archives) | Extracts `.tar.gz`, `.tgz`, `.tar` (`tar -xf`) or `.zip` (`unzip -o`) via `POST /api/files/extract` tracked in `Tasks` | `superadmin`, `operator`, `custom` (`files` + jail) | Background task; Audit: **`ARCHIVE_EXTRACT`** |
| `Move to Trash` (`Delete`) | Context Menu / Bulk Actions | Moves items into `/opt/NexusControl/.trash` (`POST /api/files/trash`), reversible from `Recycle Bin (.trash)` | `superadmin`, `operator`, `custom` (`files` + jail) | Confirm modal; Audit: **`FILE_TRASH`** |
| `Permanent Delete` (`Shift+Delete`) | Context Menu / Trash Bin | Irreversibly removes files/folders via `DELETE /api/files` (`fsp.rm(..., { recursive: true, force: true })`) | `superadmin`, `operator`, `custom` (`files` + jail) | Destructive confirm; Audit: **`FILE_DELETE_PERMANENT`** |
| `Details` → `Calculate Folder Size` | Context Menu → `FileDetailsModal` | Fetches `lstat` metadata (`GET /api/files/stat`) and optionally runs `du -sb` (`GET /api/files/folder-size`, `15s` timeout) | `superadmin`, `operator`, `custom` (`files` + jail) | Instant; auto-aborts on modal close |

> **Ownership (`chown`) Note:** `Owner:Group` is displayed in both the file table and `FileDetailsModal`, but changing ownership (`chown`) is intentionally not exposed in `/api/files`. Use **Terminal** (`Alt+3`) as `superadmin` to run `chown user:group <path>`.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Edit an Application Configuration File in Monaco & Save
1. Press **`Alt+2`** (or **`Ctrl+2`**) to open **Files**.
2. Click the **`Edit3`** pencil icon on the breadcrumb bar (or press **`P`**) and type the target path (e.g., `/etc/nginx/conf.d/` or `/opt/myapp/.env`), using autocomplete suggestions, then click **`Go`**.
3. If editing a dotfile (like `.env`), toggle **`Show hidden files`** (press **`.`** or **`H`**).
4. Click the file row (or right-click → **`Edit with Monaco`**) to open `CodeEditorModal`.
5. Make your edits (Monaco highlights syntax automatically and displays the amber **`Modified`** badge). Toggle **`Wrap: ON/OFF`** if viewing long lines.
6. Press **`Ctrl+S`** (`Cmd+S` on macOS) or click **`Save (Ctrl+S)`**. Verify the green `"File saved: <filename>"` toast appears, **`Modified`** clears, and `FILE_WRITE` is recorded in the **Audit Log** (`Alt+6`).

### Workflow 2: Upload a Deployment Archive (`.tar.gz` or `.zip`) & Extract It
1. Navigate to your target deployment directory (e.g., `/var/www/app-release`).
2. Either drag-and-drop the `.tar.gz` / `.zip` file anywhere onto the file listing (2 MB chunked XHR upload tray) **or** click **`Upload`** in the top bar (1 MB chunked upload modal with **Pause / Resume** support), select the archive, and click **`Start Upload`**.
3. Once upload completes (`100%`), right-click the uploaded archive (or tap the three-dot menu on mobile) and click **`Extract Archive`**.
4. Open the **`Tasks`** button in the bottom status bar to monitor extraction progress until it reaches `completed`, then click **Refresh** to inspect the extracted files.

### Workflow 3: Update Script or Web Root Permissions (`chmod`)
1. Navigate to the target file or folder (or multi-select several scripts using checkboxes / `Ctrl+Click`).
2. Right-click the item → **`Permissions (chmod)`** (or open **`Actions <N>`** → **`Permissions (chmod)`** for a batch selection).
3. In **`ChmodModal`**, toggle the **Owner (u)**, **Group (g)**, and **Others (o)** checkboxes for `Read (r)`, `Write (w)`, and `Execute (x)`—for example:
   - Executable script: `0755` (`rwxr-xr-x`)
   - Standard config/web file: `0644` (`rw-r--r--`)
   - Private secret/key file: `0600` (`rw-------`)
4. If applying to a directory tree, check **`Apply recursively to all enclosed files & subdirectories (-R)`** cautiously.
5. Click **`Apply Permissions`**. Verify the new mode appears in the **`Mode`** column and **`FILE_CHMOD`** is logged to the **Audit Log**. *(To also change `owner:group`, run `sudo chown -R www-data:www-data <dir>` in **Terminal** `Alt+3`.)*

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

All routes are mounted at `/api/files` in `/opt/NexusControl/backend/server.js` behind `auth.authMiddleware`, `auth.requireRole(['superadmin', 'operator'], 'files')`, and `enforceDirectoryJail` (`backend/filesRouter.js`).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/files/list` | Lists directory contents (`?path=/&showHidden=false`), mount free/total space, and `parentPath` |
| `GET` | `/api/files/stat` | Returns `lstat` metadata, MIME type, symlink target, octal/symbolic mode, and resolved owner/group |
| `GET` | `/api/files/folder-size` | Runs `execFile('du', ['-sb', path])` with `15s` timeout and `SIGTERM` abort on client disconnect (`408` on timeout) |
| `GET` | `/api/files/autocomplete` | Prefix-completes directories (`type=dir`) or files + directories (`type=all`) inside allowed paths |
| `GET` | `/api/files/read` | Reads up to `2 MB` of file content (`?path=...&hex=true`); auto-detects binary null bytes (`0x00` in first `1024` bytes) and returns `hexRows` (`4096` bytes max) or UTF-8 `content` |
| `POST` | `/api/files/save`, `/api/files/write` | Writes UTF-8 content (`{ path, content }`), creating parent directories if needed; logs `FILE_WRITE` |
| `GET` | `/api/files/download` | Streams a single regular file download (`res.download`); rejects directories (`400`) |
| `POST` | `/api/files/download-batch` | Streams selected files/directories as `.zip` (`zip -q -r -`) or `.tar.gz` (`tar -czf -`), killing the child on client disconnect |
| `POST` | `/api/files/create`, `/api/files/mkdir` | Creates an empty file or directory (`{ path, name }`) |
| `POST` | `/api/files/rename`, `/api/files/duplicate` | Renames (`{ oldPath, newName }`) or duplicates (`{ path }`) an item |
| `POST` | `/api/files/chmod` | Applies POSIX permissions (`{ path \| paths, mode, recursive }`) via `fsp.chmod` or `execFile('chmod', ['-R', ...])`; logs `FILE_CHMOD` |
| `POST` | `/api/files/conflicts`, `/api/files/copy` | Dry-run conflict check (`409` if unresolved) and async background copy (`overwrite`/`skip`/`keepBoth`) |
| `POST` | `/api/files/move/check`, `/api/files/move` | Validates self/descendant moves and conflicts; moves items (with cross-device `EXDEV` fallback) and logs `FILE_MOVE` |
| `POST` | `/api/files/trash`, `GET /api/files/trash` | Moves items to `/opt/NexusControl/.trash` (`FILE_TRASH`) or lists trash metadata |
| `POST` | `/api/files/trash/restore`, `/trash/empty`, `/trash/delete` | Restores selected IDs (auto-renaming collisions), empties trash, or permanently deletes trashed IDs |
| `DELETE` | `/api/files`, `POST`/`DELETE /api/files/delete` | Permanent recursive deletion (`FILE_DELETE_PERMANENT`) or compatibility trash/delete alias (`permanent: true\|false`) |
| `POST` | `/api/files/archive`, `/api/files/extract` | Async background archive creation (`.tar.gz` / `.zip`) and extraction (`.tar.gz`, `.tgz`, `.tar`, `.zip`); extraction logs `ARCHIVE_EXTRACT` |
| `GET` | `/api/files/mounts` | Parses `/proc/mounts` (excluding `/dev/loop*`) + `fs.statfsSync` capacity metrics |
| `GET` / `POST` | `/api/files/search` | Recursive filename and/or `<= 2 MB` UTF-8 content grep search (`maxResults: 200`, `5s` timeout, skips `/proc` and `/sys`) |
| `GET` | `/api/files/tasks`, `/api/files/tasks/:id` | Lists in-memory background file tasks (pruned after 1 hour once finished) |
| `POST` | `/api/files/upload/chunk`, `/upload/complete`, `/upload/assemble`, `/upload/cancel`, `GET /upload/status` | Multipart chunked upload (`multer` `memoryStorage`, `100 MB` per-chunk cap) staged in `/opt/NexusControl/.uploads` |

### 5.2 Storage Paths, OS Commands & Audit Events
- **Staging & Trash Directories** (initialized on boot in `server.js`):
  - Recycle Bin: `/opt/NexusControl/.trash` (`metadata.json` tracks `{ id, originalPath, name, trashedName, isDirectory, size, trashedAt }`).
  - Upload Chunks: `/opt/NexusControl/.uploads/<uploadId>/chunk_<N>` (removed automatically on assembly or cancellation).
- **OS Binaries Invoked (strictly `execFile` / `spawn`, zero shell interpolation):** `du -sb`, `chmod -R`, `tar -czf` / `tar -xf`, `zip -r` / `zip -q -r -`, `unzip -o`.
- **Audit Log Events (`backend/filesRouter.js` → SHA-256 hash-chained ledger):**
  - `SECURITY_VIOLATION` (`NULL_BYTE_INJECTION`, `PATH_TRAVERSAL_ATTEMPT`, `DIRECTORY_JAILBREAK_ATTEMPT`)
  - `FILE_WRITE`, `FILE_CHMOD`, `FILE_MOVE`, `FILE_TRASH`, `FILE_DELETE_PERMANENT`, `ARCHIVE_EXTRACT`

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Path Traversal & Sensitive File Blocking:** `enforceDirectoryJail()` blocks null bytes (`\0`), any relative parent traversal (`..`), and direct access to `/etc/shadow` and `/etc/gshadow` for **all** roles.
- **Custom Role Directory Jail (FGAC):** Every query and body path field is normalized via `path.resolve('/', target)` and verified against `granular_policies.resources.allowed_directories` with directory-boundary prefix matching (`isPathInside`). Violations return `403` and emit `SECURITY_VIOLATION`. *(Security Best Practice: Because `enforceDirectoryJail` checks lexical `path.resolve` rather than `fs.realpath`, do not place symlinks inside a custom user's jailed directory that point to sensitive host paths outside the jail.)*
- **Protected Core Deletion Locks:**
  - `deletePermanent()` refuses to delete `/`, `/etc`, `/usr`, or `/boot`.
  - `moveToTrash()` refuses to trash `/`, `/opt`, `/opt/NexusControl`, or `/opt/NexusControl/.trash`.
- **Self-Move & Descendant Protection:** `POST /api/files/move` and `/move/check` block moving any folder onto itself, its current parent, or any of its own subdirectories.
- **Binary & Large-File Protections:** `readFileContent()` caps reads at **`2 MB`** (setting `truncated: true` if larger) and detects null bytes (`0x00`) in the first `1024` bytes so Monaco refuses to corrupt binary files (`Cannot edit binary files.`). `searchFiles()` skips `/proc`, `/sys`, symlinks, binary files, and files over `2 MB` with a `5s` deadline.
- **Broken Symlink Resilience:** `listDirectory()` and `getItemStat()` use `fsp.lstat()` + `fsp.readlink()`, safely skipping unreadable entries rather than failing the entire directory load.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`403 Forbidden: Path outside allowed directory policy`** | Logged in as a `custom` role whose `granular_policies.resources.allowed_directories` does not include the requested path (or the path contains `..`). | Navigate strictly within the assigned directories, or ask a `superadmin` to update `allowed_directories` in **Users & Roles** (`Alt+8`). |
| **`Cannot edit binary files.` alert when opening a file** | The file contains a null byte (`0x00`) within its first `1024` bytes (compiled binary, archive, image, or SQLite DB). | Use **`Download File`**, **`Preview Image`**, **`View PDF`**, or inspect on the host via **Terminal** (`Alt+3`). |
| **Editing a file larger than `2 MB` appears cut off** | `GET /api/files/read` enforces a `2 MB` (`2,097,152`-byte) buffer cap to keep browser memory responsive. | **Do not save** a truncated `> 2 MB` file from Monaco (saving would overwrite the file with only the first `2 MB`). Edit large logs/dumps via **Terminal** (`Alt+3`) or download them locally. |
| **`Folder is too large to calculate within 15s` (`408`)** | `du -sb` exceeded its `15s` timeout on a massive directory (e.g., `/`, `/var/lib/docker`, or deep `node_modules`). | Inspect disk usage on a narrower subdirectory or run `du -sh <path>` in **Terminal** (`Alt+3`). |
| **`EACCES` / `EPERM` permission denied when writing or chmodding** | Target file has immutable attributes (`chattr +i`), sits on a read-only mount, or the backend service user lacks write permissions. | Check mount options in **Storage Mounts** and verify attributes (`lsattr <file>`) in **Terminal** (`Alt+3`). |
| **Hex Viewer shows an empty table or Trash item permanent delete returns `404`** | Known `v1.16.7` frontend/backend parameter notes: `HexViewerModal` requests `encoding=hex` (whereas `/api/files/read` expects `hex=true` and returns `hexRows`), and `TrashModal` per-item permanent delete posts to `/api/files/trash/permanent` (whereas the router mounts `/api/files/trash/delete`). | For binary hex inspection, download the file or run `hexdump -C <file> \| head` in **Terminal** (`Alt+3`). In Trash Bin, use **`Empty Trash`** (which calls `/api/files/trash/empty`) or **`Restore`** items normally. |
| **Archive extraction fails with `Unsupported archive format` or `unzip: not found`** | Format is not `.tar.gz`/`.tgz`/`.tar`/`.zip` (e.g., `.7z`, `.bz2`, `.xz`), or `unzip`/`zip` binary is not installed on the host. | Install `zip` and `unzip` (`apt-get install -y zip unzip` or `dnf install -y zip unzip`), or extract `.bz2`/`.xz`/`.7z` archives via **Terminal** (`Alt+3`). |
