# MySQL / MariaDB Manager

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `mysql` (Alias: `mariadb`)
- **Keyboard Shortcut:** `Alt+M` (or Spotlight `Cmd/Ctrl + K` → *MySQL / MariaDB*)
- **Category:** `05-databases` — Managed Data Stores

---

## 1. Overview & Access Control

The **MySQL / MariaDB Manager** is NexusControl's built-in database catalog supervisor, schema explorer, inline data editor, Monaco SQL query workbench, and zero-buffer logical dump engine—serving as a self-hosted phpMyAdmin alternative directly inside the control plane.

On backend startup (`server.js` → `mysqlEngine.initMysqlSuperuser()`), NexusControl automatically detects whether `mariadb` or `mysql` is installed on the host `PATH`. When `MYSQL_SUPER_URI` is not yet configured in the environment, it generates a random 128-bit hex password, executes local `sudo mariadb` (or `sudo mysql`) via Unix socket root authentication to create a dedicated `'nexuscontrol'@'localhost'` and `'nexuscontrol'@'127.0.0.1'` superuser with `ALL PRIVILEGES ON *.* WITH GRANT OPTION`, persists `MYSQL_SUPER_URI=mysql://nexuscontrol:<password>@127.0.0.1:3306/mysql` to `/opt/NexusControl/backend/.env` (and `/opt/NexusControl/.env` if present), and initializes `mysql2/promise` connection pools (`connectionLimit: 10`, `enableKeepAlive: true`).

### Runtime Prerequisites
- Local **MySQL** (`mysql-server`) or **MariaDB** (`mariadb-server`) daemon installed and listening on TCP `127.0.0.1:3306` (or the port specified in `MYSQL_PORT` / `MYSQL_SUPER_URI`).
- Client binaries `mysql` or `mariadb` on `PATH` (for superuser bootstrap and install checks) plus `mysqldump` or `mariadb-dump` (for streaming logical backups).
- Local `sudo` root `unix_socket` access during initial first-boot superuser provisioning (or a pre-configured `MYSQL_SUPER_URI` in `/opt/NexusControl/backend/.env`).
- Daemon start/stop/restart lifecycle is controlled from **Overview → Services** or via host `systemctl` (`mariadb` / `mysql` / `mysqld`); the MySQL Manager screen itself focuses on connection checks, catalogs, schemas, rows, queries, and dumps.

| Property | Value |
| --- | --- |
| **Primary Purpose** | MySQL / MariaDB instance monitoring, `utf8mb4` database provisioning/teardown, schema & privilege introspection, PK-safe inline table CRUD, CSV/SQL import/export, Monaco SQL Terminal, and streaming `mysqldump` / `mariadb-dump` backups |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | Sidebar visibility checks `granular_policies.modules.mysql`; backend `/api/mysql/*` routes enforce `requireRole(..., 'database')` (`granular_policies.modules.database`). `custom` users require **both** `mysql` and `database` enabled. |
| **Read vs. Write Permissions** | `GET /api/mysql/status` requires only valid JWT authentication. `viewer` (and permitted `custom` roles) can read databases, configs, privileges, triggers, foreign keys, tables/views, paginated table data, table schemas, per-table SQL export, and Global Search. Creating/dropping databases, altering configs, creating tables/views, row CRUD, CSV/SQL imports, table maintenance (`rename`, `duplicate`, `truncate`, `optimize`, `comment`), batch schema mutations, `POST /api/mysql/query`, and `GET /api/mysql/databases/:dbName/dump` strictly require `superadmin`, `operator`, or `custom` (`database`) (`403 Forbidden` for `viewer`). |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `apt-get install -y mariadb-server mariadb-client` (or `mysql-server`), `systemctl enable --now mariadb` / `mysql`. **AlmaLinux/RHEL:** `dnf install -y mariadb-server mariadb` (or `mysql-server`), `systemctl enable --now mariadb` / `mysqld`. |

---

## 2. Interface Layout (Section-by-Section)

All views adhere to NexusControl's Light Mode (`bg-white`, `border-zinc-200`, `text-zinc-900`) and Dark Mode (`dark:bg-[#121215]`, `dark:border-zinc-800/80`, `dark:text-zinc-100`) tokens with cyan (`#06B6D4`), emerald (`#10B981`), amber (`#F59E0B`), and rose (`#F43F5E`) status accents.

### 2.1 Cluster Dashboard (`MysqlManager`)
- **Loading State:** Centered pulsing cyan database icon with `"Connecting to MySQL / MariaDB engine..."`.
- **Graceful Fallback Screens:**
  - *Engine Not Installed:* Displays `"MySQL / MariaDB is not installed on this VPS"`, a copyable quick-install command (`sudo apt-get install -y mariadb-server mariadb-client`), **`Install via OS System Updates`** (jumps to `updates`), and **`Re-check Engine`**.
  - *Service Inactive:* Displays `"MySQL / MariaDB Service is Inactive"`, a start command snippet (`sudo systemctl start mariadb && sudo systemctl enable mariadb`), and **`Retry Connection`**.
- **Active Header Banner:** Displays **`MySQL / MariaDB Database Management`** with a pulsing emerald **`Active`** pill, subtitle (`Host instance supervisor, provisioner, and automated Superuser connection pool`), manual **Refresh** icon button, and primary cyan **`Create Database`** button. Stacks vertically on narrow mobile viewports (`flex-col sm:flex-row`).
- **4-Card KPI Strip (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`):**
  1. **`Total Databases`:** Count of user databases (excludes `information_schema`, `mysql`, `performance_schema`, and `sys`).
  2. **`Total Storage Used`:** Human-formatted aggregate storage footprint across all listed user catalogs.
  3. **`Connection Pool`:** Active superuser account (`nexuscontrol`) and live pool status indicator.
  4. **`Engine Release`:** Detected MySQL or MariaDB version banner returned by `SELECT VERSION()`.
- **Database Catalog Table:**
  - Toolbar with real-time search input (`Search databases by name, owner...`), clear button, and live match count (`Showing X of Y database(s)`).
  - Horizontally scrollable table (`overflow-x-auto`) with columns: **`Database Name`** (clickable button opening `MysqlWorkspace`, plus a **`System Catalog`** badge on protected schemas), **`Owner`**, **`Disk Size`**, **`Encoding`** (`charset`, e.g., `utf8mb4`), and **`Actions`** (**`Open`** button + **`Drop`** trash icon, hidden on system schemas).
- **Cluster Modals:**
  - *Provision New MySQL / MariaDB Database:* Single **`Database Identifier`** input (auto-lowercased and filtered to `[a-z0-9_]`), creating the database with default `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`.
  - *Drop Database Confirmation:* Destructive rose-accented modal warning of permanent data loss; requires typing the exact database name before **`Confirm Drop Database`** unlocks.

### 2.2 Per-Database Workspace (`MysqlWorkspace`)
Clicking **`Open`** (or a database name) enters a dedicated database workspace with a back arrow, breadcrumb (`MySQL / MariaDB > <dbName>`), **Refresh** icon, **`Settings`** button (opens `Database Configuration` modal), and a primary cyan **`SQL Console`** shortcut button.
- **6-Card Overview Stats Bar (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`):** `Owner`, `Size on Disk`, `Connections` (`<N> active`), `Conn Limit` (`Unlimited` or integer), `Encoding` (`charset`), and `Tables & Views` count.
- **7 Horizontally Scrollable Sub-Tabs:**
  1. **`Tables & Views (<N>)`:** Toolbar with **`New View`** and **`New Table`** buttons, plus an interactive catalog table listing `Table / View Name`, `Type`, `Owner`, `Estimated Rows`, `Total Size`, and **`Browse Data`** (opens `MysqlDataGrid`).
  2. **`Triggers (<N>)`:** Read-only table of triggers from `information_schema.TRIGGERS` (`Trigger Name`, `Target Table`, `Timing`, `Event`, `Procedure`).
  3. **`Foreign Keys (<N>)`:** Read-only table of constraints from `information_schema.KEY_COLUMN_USAGE` (`Constraint`, `Source Column`, `Foreign Target`).
  4. **`Privileges (<N>)`:** Read-only table of schema-level grants from `information_schema.SCHEMA_PRIVILEGES` (`Grantee`, `Table`, `Privilege`, `Grantable`). *Note:* Dedicated user creation, host-mask assignment (`'user'@'localhost'` vs. `'user'@'%'`), password rotation, and `GRANT` / `REVOKE` mutations are executed via the **`SQL Terminal`** tab using the `nexuscontrol` superuser (which holds `WITH GRANT OPTION`).
  5. **`Global Search` (`MysqlSearch`):** Cross-table substring search (`LIKE`) across all `varchar`, `char`, `text`, `tinytext`, `mediumtext`, `longtext`, and `json` columns in the selected database (up to `5` preview rows per matching column), with an **`Open Table`** jump button on every result card.
  6. **`SQL Terminal` (`MysqlTerminal`):** Interactive **Monaco Editor** (`language="mysql"`, synced to NexusControl Light / Dark theme via `registerNexusMonacoTheme`) with **`Load SQL Snippet...`** dropdown (**6 built-in diagnostic snippets**), **`Run Query`** button (`Ctrl+Enter` / `Cmd+Enter`), execution telemetry bar (`command`, `rowCount`, `durationMs`), **`Table`** vs. **`JSON`** result toggle, **Copy Results JSON** button, and structured error alert (`error`, `code`, `sqlState`).
  7. **`Export (mysqldump)`:** Three 1-click zero-buffer streaming download cards: **`Full Dump (.sql)`**, **`Schema Only (.sql)`**, and **`Data Only (.sql)`**.

### 2.3 Table Data Grid & Schema Builder (`MysqlDataGrid`)
Clicking **`Browse Data`** on any table opens a 2-tab table workbench with a breadcrumb (`<dbName> / <schema> / <tableName>`), total row/column/primary-key summary, sub-view switcher (**`Data View`** | **`Schema Builder (<N>)`**), and **Refresh** button.
- **`Data View` Tab:**
  - Action toolbar: **`Filter loaded rows...`** client-side filter, **`Add Row`** inline creator, **`Import`** button (opens CSV / SQL transactional import modal), contextual **`Delete (<N>)`** bulk delete button, and an Export group (**`CSV`**, **`JSON`** for the current page, and **`SQL`** for a full server-generated `DROP TABLE` + `CREATE TABLE` + `INSERT` dump).
  - Interactive data table (`max-h-[60vh]` scrollable): select-all/row checkboxes, amber Key icon on Primary Key columns, clickable column sort headers (`ASC` → `DESC` → default), **double-click inline cell editing** (`Enter` to save, `Esc` to cancel, emerald pulse on commit, empty string converted to `NULL`), and a pagination footer (`Rows per page`: `25`, `50`, `100`, `250`, plus First / Prev / Next / Last buttons).
- **`Schema Builder` Tab:**
  - Maintenance bar: **`Rename Table`**, **`Duplicate (Copy)`**, **`Table Comment`**, **`Optimize Table`**, **`Empty (Truncate)`**, and primary **`Save Schema Changes`** button.
  - Interactive column grid: Up/Down reorder arrows (generates native MySQL `ALTER TABLE ... MODIFY/ADD COLUMN ... FIRST / AFTER` statements inside a transaction), Column Name input, Data Type selector (**23 built-in `COMMON_MYSQL_TYPES`** plus any existing custom type), Nullable checkbox (disabled for Primary Keys), Default Value, Comment, Delete/Undo toggle (`Trash2` / `RotateCcw`), and **`Add Column`** button.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Create Database` → `Provision Database` | Cluster Header / Modal | Validates identifier (`^[a-zA-Z0-9_$]{1,64}$`; UI restricts to `[a-z0-9_]`) and runs ``CREATE DATABASE `<name>` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`` (API also accepts custom `charset` & `collation`) | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `MYSQL_DB_CREATE` |
| `Drop` (`Trash2`) → `Confirm Drop Database` | Database Table / Modal | Closes cached pool for the DB and executes `` DROP DATABASE `<name>` `` (blocked on system catalogs) | `superadmin`, `operator`, `custom` (`database`) | Exact DB name input; Audit: `MYSQL_DB_DROP` |
| `Settings` → `Save Configuration` | `MysqlWorkspace` Header | Calls `PUT /api/mysql/databases/:dbName/config` (backend runs ``ALTER DATABASE `<db>` CHARACTER SET ... COLLATE ...``) | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `MYSQL_DB_CONFIG_UPDATE` |
| `New Table` → `Generate & Create Table` | `Tables & Views` Tab | Visual column builder generating ``CREATE TABLE `<table>` (...) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`` (auto-maps PK `serial` → `INT AUTO_INCREMENT`) | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `MYSQL_TABLE_CREATE` |
| `New View` → `Create View` | `Tables & Views` Tab | Executes ``CREATE VIEW `<viewName>` AS <query>`` | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `MYSQL_VIEW_CREATE` |
| `Global Search` (`Search`) | `Global Search` Tab | Scans all text/char/varchar/json columns via parameterized `LIKE` (`LIMIT 5` per column) | `superadmin`, `operator`, `viewer`, `custom` (`database`) | None |
| `Run Query` (`Ctrl/Cmd + Enter`) & Snippets | `SQL Terminal` Tab | Executes arbitrary SQL on `POST /api/mysql/query` against the database pool; includes 6 built-in snippets (`Show Full Tables`, `Active Processlist`, `Table Status & Engine`, `Global Thread Status`, `MySQL / MariaDB Version`, `Character Set & Collation`) | `superadmin`, `operator`, `custom` (`database`) | No confirmation modal; not logged to audit ledger |
| `Full Dump` / `Schema Only` / `Data Only` | `Export (mysqldump)` Tab | Streams `mysqldump` (or `mariadb-dump`) with `--single-transaction --quick --skip-lock-tables` (`--no-data` for schema, `--no-create-info` for data) as `<db>_<type>_<ts>.sql` | `superadmin`, `operator`, `custom` (`database`) | Audit: `MYSQL_DB_DUMP` |
| Double-click Cell Edit / `Add Row` / `Delete (N)` | `MysqlDataGrid` (`Data View`) | Parameterized `UPDATE` (PK-guarded `WHERE`), `INSERT`, or `DELETE` | `superadmin`, `operator`, `custom` (`database`) | Delete confirmation modal; Audit: `MYSQL_ROW_UPDATE` / `INSERT` / `DELETE` |
| `CSV` / `JSON` / `SQL` Export | `MysqlDataGrid` (`Data View`) | Client-side page export (`CSV`/`JSON`) or backend `exportTableSql` (`DROP TABLE` + `SHOW CREATE TABLE` + `INSERT` batch) | `superadmin`, `operator`, `viewer`, `custom` (`database`) | None |
| `Import` → `Execute Import` | `MysqlDataGrid` (`Data View`) | Uploads `.csv`/`.sql`/`.txt` or pastes text; runs RFC-4180 CSV or `;`-split SQL inside `BEGIN` / `COMMIT` (`ROLLBACK` on error) | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `MYSQL_DATA_IMPORT` |
| `Rename Table` / `Duplicate (Copy)` / `Table Comment` | `MysqlDataGrid` (`Schema Builder`) | Runs `RENAME TABLE`, `CREATE TABLE ... LIKE` (+ optional `INSERT ... SELECT`), or `ALTER TABLE ... COMMENT = '...'` | `superadmin`, `operator`, `custom` (`database`) | Modal forms; Audit: `MYSQL_TABLE_RENAME` / `DUPLICATE` / `COMMENT` |
| `Optimize Table` | `MysqlDataGrid` (`Schema Builder`) | Executes `` OPTIMIZE TABLE `<table>` `` to defragment storage and refresh index statistics (also exposed at `/vacuum` alias) | `superadmin`, `operator`, `custom` (`database`) | Instant action; Audit: `MYSQL_TABLE_OPTIMIZE` |
| `Empty (Truncate)` → `Confirm Truncate Table` | `MysqlDataGrid` (`Schema Builder`) | Executes `` TRUNCATE TABLE `<table>` `` (wipes all rows and resets `AUTO_INCREMENT`) | `superadmin`, `operator`, `custom` (`database`) | Destructive checkbox modal; Audit: `MYSQL_TABLE_TRUNCATE` |
| `Save Schema Changes` | `MysqlDataGrid` (`Schema Builder`) | Applies transactional `ALTER TABLE` batch (`drop_column`, `add_column`, `alter_column` via `CHANGE`/`MODIFY COLUMN`) or full physical column reorder (`FIRST` / `AFTER`) | `superadmin`, `operator`, `custom` (`database`) | Audit: `MYSQL_SCHEMA_BATCH_MUTATION` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Provision a `utf8mb4` Application Database with a Dedicated Least-Privilege User
1. Press **`Alt+M`** (or open **MySQL / MariaDB** under **Data & Cache**) and click **`Create Database`**.
2. Enter a lowercase identifier (e.g., `app_prod`) and click **`Provision Database`**. NexusControl automatically creates the catalog with `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`.
3. Click **`Open`** on `app_prod`, then click **`SQL Console`** (or the **`SQL Terminal`** tab).
4. Create a dedicated local application user and grant database-scoped privileges (never share the `nexuscontrol` superuser with application workloads):
   ```sql
   CREATE USER 'appuser'@'localhost' IDENTIFIED BY '<STRONG_APP_PASSWORD>';
   CREATE USER 'appuser'@'127.0.0.1' IDENTIFIED BY '<STRONG_APP_PASSWORD>';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
     ON `app_prod`.* TO 'appuser'@'localhost';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
     ON `app_prod`.* TO 'appuser'@'127.0.0.1';
   FLUSH PRIVILEGES;
   ```
5. Press **`Ctrl+Enter`** (`Cmd+Enter` on macOS) to execute.
6. Switch to the **`Privileges`** tab (and click **Refresh**) to verify the new `'appuser'@'localhost'` and `'appuser'@'127.0.0.1'` entries appear in `information_schema.SCHEMA_PRIVILEGES`.
7. Configure your application with `mysql://appuser:<STRONG_APP_PASSWORD>@127.0.0.1:3306/app_prod`.

> **Password Rotation & Revocation:** To rotate a password or remove access later, run `ALTER USER 'appuser'@'localhost' IDENTIFIED BY '<NEW_PASSWORD>'; FLUSH PRIVILEGES;` or ``REVOKE ALL PRIVILEGES ON `app_prod`.* FROM 'appuser'@'localhost'; DROP USER 'appuser'@'localhost';`` in the **`SQL Terminal`**.

### Workflow 2: Take an On-Demand `mysqldump` Backup & Restore or Import Data
1. **Database-Level Logical Dump:**
   - Open your target database workspace and select the **`Export (mysqldump)`** tab.
   - Choose **`Full Dump (.sql)`**, **`Schema Only (.sql)`**, or **`Data Only (.sql)`**.
   - Alternatively (especially for automated scripts or when downloading directly with a Bearer token), stream the dump over HTTP:
     ```bash
     curl -fSL -H "Authorization: Bearer <JWT_TOKEN>" \
       "https://<PANEL_HOST>/api/mysql/databases/app_prod/dump?type=full" \
       -o app_prod_backup.sql
     ```
2. **Table-Level SQL/CSV Import (In-Panel):**
   - Open the target table in **`Tables & Views`** → **`Browse Data`**, then click **`Import`** in the `Data View` toolbar.
   - Select **`CSV`** or **`SQL Script`**, upload a `.csv`/`.sql` file (or paste content), and click **`Execute Import`**. All statements run inside a single `BEGIN` / `COMMIT` transaction and roll back automatically if any row fails.
3. **Full Database Restore (Host CLI):**
   - Because full multi-table `mysqldump` restores can contain `DELIMITER`, triggers, and large binary/text blocks, restore full `.sql` dumps safely from the host shell (or NexusControl **Terminal** `Alt+3`) using `MYSQL_PWD` so the password never appears in shell arguments:
     ```bash
     MYSQL_PWD='<DB_PASSWORD>' mysql -h 127.0.0.1 -P 3306 -u nexuscontrol app_prod < app_prod_backup.sql
     ```

### Workflow 3: Diagnose Active Connections, Table Sizes & Reorder Columns Safely
1. Open the target database workspace and click the **`SQL Terminal`** tab.
2. In **`Load SQL Snippet...`**, choose:
   - **`Active Processlist`** (`SHOW FULL PROCESSLIST;`) to inspect running queries, sleeping connections, and lock waits.
   - **`Table Status & Engine`** (`SHOW TABLE STATUS;`) to inspect InnoDB row estimates, `Data_length`, `Index_length`, and `Data_free` fragmentation.
   - **`Global Thread Status`** (`SHOW GLOBAL STATUS LIKE "Threads_%";`) to verify connection pool pressure.
3. To reclaim fragmented InnoDB table space or restructure columns:
   - Open the table via **`Tables & Views`** → **`Browse Data`**, then toggle **`Schema Builder`**.
   - Click **`Optimize Table`** to run `OPTIMIZE TABLE`, or use the **Order** Up/Down arrows and **`Add Column`** controls, then click **`Save Schema Changes`** to commit native `ALTER TABLE ... MODIFY/ADD COLUMN ... FIRST / AFTER` DDL inside a transaction.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

All endpoints are mounted at `/api/mysql` in `/opt/NexusControl/backend/server.js` behind `auth.authMiddleware`. There are no background polling timers or WebSocket streams; the UI fetches on mount and on manual refresh, while `/dump` streams directly over HTTP chunked transfer.

| Method | Endpoint | Auth / Role Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/mysql/status` | `authMiddleware` | Returns engine availability (`available`, `isInstalled`), `version`, `hostname`, `uptime`, `openConnections`, and `databasesCount` |
| `GET` | `/api/mysql/databases` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Lists non-system databases from `information_schema.SCHEMATA` + `TABLES` (`name`, `charset`, `collation`, `size`, `sizeBytes`, `tableCount`) |
| `POST` | `/api/mysql/databases` | `requireRole(['superadmin', 'operator'], 'database')` | Creates a database (`name`, optional `charset` default `utf8mb4`, `collation` default `utf8mb4_unicode_ci`) |
| `DELETE` | `/api/mysql/databases/:name` | `requireRole(['superadmin', 'operator'], 'database')` | Closes cached DB pool and drops a non-system database |
| `GET` | `/api/mysql/databases/:dbName/config` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Reads `DEFAULT_CHARACTER_SET_NAME` and `DEFAULT_COLLATION_NAME` from `information_schema.SCHEMATA` |
| `PUT` | `/api/mysql/databases/:dbName/config` | `requireRole(['superadmin', 'operator'], 'database')` | Alters database default `charset` and/or `collation` |
| `GET` | `/api/mysql/databases/:dbName/privileges` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Queries `information_schema.SCHEMA_PRIVILEGES` for the database |
| `GET` | `/api/mysql/databases/:dbName/triggers` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Queries `information_schema.TRIGGERS` for the database |
| `GET` | `/api/mysql/databases/:dbName/relations` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Queries foreign keys from `information_schema.KEY_COLUMN_USAGE` |
| `GET` | `/api/mysql/databases/:dbName/tables` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Lists base tables and views (`SHOW FULL TABLES` + `information_schema.TABLES` stats) |
| `POST` | `/api/mysql/databases/:dbName/tables/create` | `requireRole(['superadmin', 'operator'], 'database')` | Creates an `InnoDB` `utf8mb4` base table from column definitions |
| `POST` | `/api/mysql/databases/:dbName/views/create` | `requireRole(['superadmin', 'operator'], 'database')` | Creates a SQL view (``CREATE VIEW `<viewName>` AS <query>``) |
| `GET` | `/api/mysql/databases/:dbName/dump` | `requireRole(['superadmin', 'operator'], 'database')` | Streams `mysqldump` / `mariadb-dump` (`?type=full\|schema\|data`) directly to `res` (`application/sql`) |
| `GET` | `/api/mysql/databases/:dbName/tables/:tableName/data` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Paginated `SELECT *` with `limit`, `offset`, `sortColumn`, `sortOrder`, and `filterText` |
| `GET` | `/api/mysql/databases/:dbName/tables/:tableName/config` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Introspects `SHOW FULL COLUMNS` and `SHOW INDEX`, returning `columns`, `primaryKeys`, and `indexes` |
| `PUT` | `/api/mysql/databases/:dbName/tables/:tableName/data` | `requireRole(['superadmin', 'operator'], 'database')` | PK-safe inline row update (`UPDATE ... SET ... WHERE <pk> = ?`) |
| `DELETE` | `/api/mysql/databases/:dbName/tables/:tableName/data` | `requireRole(['superadmin', 'operator'], 'database')` | PK-safe single or multi-row delete (`DELETE ... WHERE <pk> IN (...)` or composite PK match) |
| `POST` | `/api/mysql/databases/:dbName/tables/:tableName/data/row` | `requireRole(['superadmin', 'operator'], 'database')` | Parameterized single-row `INSERT INTO` |
| `GET` | `/api/mysql/databases/:dbName/tables/:tableName/export/sql` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Generates `DROP TABLE` + `SHOW CREATE TABLE` + batched `INSERT INTO` `.sql` attachment |
| `POST` | `/api/mysql/databases/:dbName/tables/:tableName/import` | `requireRole(['superadmin', 'operator'], 'database')` | Transactional RFC-4180 CSV or `;`-delimited SQL import |
| `PUT` | `/api/mysql/databases/:dbName/tables/:tableName/rename` | `requireRole(['superadmin', 'operator'], 'database')` | Executes `` RENAME TABLE `<old>` TO `<new>` `` |
| `POST` | `/api/mysql/databases/:dbName/tables/:tableName/duplicate` | `requireRole(['superadmin', 'operator'], 'database')` | Executes `` CREATE TABLE `<newTable>` LIKE `<source>` `` (+ `INSERT INTO ... SELECT *` when `withData: true`) |
| `POST` | `/api/mysql/databases/:dbName/tables/:tableName/truncate` | `requireRole(['superadmin', 'operator'], 'database')` | Executes `` TRUNCATE TABLE `<table>` `` |
| `POST` | `/api/mysql/databases/:dbName/tables/:tableName/optimize` | `requireRole(['superadmin', 'operator'], 'database')` | Executes `` OPTIMIZE TABLE `<table>` `` (also mounted at `/vacuum` alias) |
| `PUT` | `/api/mysql/databases/:dbName/tables/:tableName/comment` | `requireRole(['superadmin', 'operator'], 'database')` | Executes ``ALTER TABLE `<table>` COMMENT = '...'`` |
| `PATCH` | `/api/mysql/databases/:dbName/tables/:tableName/schema/batch` | `requireRole(['superadmin', 'operator'], 'database')` | Transactional batch column `drop_column` / `add_column` / `alter_column` or native `FIRST`/`AFTER` reorder |
| `POST` | `/api/mysql/query` | `requireRole(['superadmin', 'operator'], 'database')` | Runs arbitrary SQL (`dbName`, `query` or `sql`), returning `type` (`SELECT`/`COMMAND`), `columns`, `rows`, `rowCount`, `affectedRows`, `insertId`, `executionTimeMs` |
| `GET` | `/api/mysql/databases/:dbName/search` | `requireRole(['superadmin', 'operator', 'viewer'], 'database')` | Cross-table `LIKE` search across `varchar`, `char`, `*text`, and `json` columns (`?query=` or `?term=`) |

### 5.2 Data Storage, Drivers & OS Commands
- **Node.js Driver:** `mysql2` (`^3.24.4`, `mysql2/promise`) with one default system pool (`defaultPool`) plus lazy-cached per-database pools (`dbPools` Map, `connectionLimit: 10` each).
- **Environment & Configuration Files:**
  - `/opt/NexusControl/backend/.env` (and `/opt/NexusControl/.env` if present): stores `MYSQL_SUPER_URI=mysql://nexuscontrol:<password>@127.0.0.1:3306/mysql` and optional `MYSQL_PORT`.
  - No separate local dump directory is used; logical dumps stream directly from `mysqldump` / `mariadb-dump` stdout to the HTTP response.
- **OS CLI Invocations (`backend/mysqlEngine.js`):**
  - Binary detection: `command -v mysql 2>/dev/null || command -v mariadb 2>/dev/null` and `command -v mysqldump 2>/dev/null || command -v mariadb-dump 2>/dev/null`.
  - First-boot superuser bootstrap: `sudo <mariadb|mysql> -e "CREATE USER IF NOT EXISTS 'nexuscontrol'@'localhost' ...; GRANT ALL PRIVILEGES ON *.* ... WITH GRANT OPTION; FLUSH PRIVILEGES;"` (`8000ms` timeout).
  - Streaming logical dump: `spawn(dumpBin, ['-h<host>', '-P<port>', '-u<user>', '--single-transaction', '--quick', '--skip-lock-tables', ...], { env: { ...process.env, MYSQL_PWD: password } })` (adds `--no-data` for `schema` and `--no-create-info` for `data`).
- **Audit Log Events (`backend/mysqlRouter.js` → SHA-256 hash-chained ledger):**
  - `MYSQL_DB_CREATE` (`INFO`), `MYSQL_DB_DROP` (`WARNING`), `MYSQL_DB_CONFIG_UPDATE` (`NOTICE`)
  - `MYSQL_TABLE_CREATE` (`INFO`), `MYSQL_VIEW_CREATE` (`INFO`), `MYSQL_DB_DUMP` (`INFO`)
  - `MYSQL_ROW_INSERT` (`INFO`), `MYSQL_ROW_UPDATE` (`NOTICE`), `MYSQL_ROW_DELETE` (`WARNING`), `MYSQL_DATA_IMPORT` (`INFO`)
  - `MYSQL_TABLE_RENAME` (`NOTICE`), `MYSQL_TABLE_DUPLICATE` (`INFO`), `MYSQL_TABLE_TRUNCATE` (`WARNING`), `MYSQL_TABLE_OPTIMIZE` (`INFO`, also logged for `/vacuum`), `MYSQL_TABLE_COMMENT` (`NOTICE`), `MYSQL_SCHEMA_BATCH_MUTATION` (`NOTICE`)
  - *(Note: `POST /api/mysql/query` does not currently write an audit ledger entry.)*

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Protected System Catalogs:** `dropDatabase()` hard-blocks dropping `information_schema`, `mysql`, `performance_schema`, and `sys` (returning HTTP `400`), and `listDatabases()` filters them out of user listings. Always avoid dropping or altering `root`, `mariadb.sys`, `mysql.sys`, or `nexuscontrol` accounts in the SQL Terminal.
- **Strict Identifier Validation:** `validateIdentifier()` enforces `^[a-zA-Z0-9_$]{1,64}$` on all database, table, view, and column identifiers before backtick-quoting, preventing SQL injection and shell metacharacter injection in `mysqldump` arguments. Charset and collation inputs are additionally stripped via `replace(/[^a-zA-Z0-9_]/g, '')`.
- **Primary-Key-Guarded Row Mutations:** `updateTableRow()` and `deleteTableRow()` reject requests missing primary keys (`Primary key(s) are required for safe row update/deletion`) and bind all values using `?` placeholders.
- **Transactional Integrity:** Multi-row CSV/SQL imports and batch schema mutations execute inside `conn.beginTransaction()` / `conn.commit()` with automatic `conn.rollback()` and `conn.release()` on error. *(Note: in MySQL/MariaDB, DDL statements such as `ALTER TABLE` trigger an implicit commit per statement, so always back up critical tables before multi-step column reorders.)*
- **Destructive UI Safeguards:** Dropping a database requires typing the exact database name; truncating a table requires explicitly checking `"I confirm I want to wipe all records and restart identity"`.
- **Process-List Credential Caution on Dumps:** `streamDatabaseDump()` sets `MYSQL_PWD` in the child environment **and** also passes `-p<password>` in `spawn` arguments when a password is present. On multi-tenant hosts where unprivileged local users can inspect `ps`, prefer scheduled backups via **Backups** or CLI dumps using `MYSQL_PWD` exclusively.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Access denied for user 'nexuscontrol'@'127.0.0.1'`** | Initial bootstrap ran before MySQL/MariaDB was installed, `sudo mysql` failed due to a non-socket `root` password, or the `nexuscontrol` user uses `caching_sha256_password` / mismatched password vs. `MYSQL_SUPER_URI`. | Create/update `'nexuscontrol'@'127.0.0.1'` and `'nexuscontrol'@'localhost'` directly via `sudo mysql` with the exact password in `/opt/NexusControl/backend/.env` (`MYSQL_SUPER_URI`), run `FLUSH PRIVILEGES;`, and restart `nexuscontrol`. On MySQL 8, if needed, set `IDENTIFIED WITH mysql_native_password BY '<pwd>'` or ensure `mysql2` connects over localhost TCP. |
| **Connection refused on `127.0.0.1:3306`** | `mariadb`/`mysql` service is stopped, bound only to Unix socket (`skip-networking`), or listening on a non-standard port. | Start the service (`sudo systemctl enable --now mariadb` or `mysql`), verify `bind-address = 127.0.0.1` in `/etc/mysql/mariadb.conf.d/50-server.cnf` (or `/etc/my.cnf`), or set `MYSQL_PORT=<port>` in `/opt/NexusControl/backend/.env` and restart `nexuscontrol`. |
| **UI shows "not installed" or "Service is Inactive" even though MariaDB/MySQL is running** | In `v1.16.7`, `GET /api/mysql/status` returns `{ available: true, isInstalled: true }` while `MysqlManager.jsx` checks `status.installed` / `status.active`. | Verify live engine health directly via `curl -H "Authorization: Bearer <TOKEN>" http://127.0.0.1:8787/api/mysql/status` and confirm `"available": true, "isInstalled": true`. Ensure `mysql` or `mariadb` binary is in the `systemd` unit `PATH` (`/usr/bin`). |
| **Clicking `Full Dump` / `Schema Only` / `Data Only` returns `401 Unauthorized`** | The Export cards render plain `<a href="/api/mysql/databases/.../dump">` links, which do not send the `Authorization: Bearer <JWT>` header required by `authMiddleware`. | Download dumps via `curl -fSL -H "Authorization: Bearer <TOKEN>" "https://<PANEL_HOST>/api/mysql/databases/<db>/dump?type=full" -o backup.sql`, or use per-table **SQL** export inside `MysqlDataGrid` (which uses authenticated `fetch`). |
| **`custom` role user gets `403 Forbidden` on `/api/mysql/*`** | The user's `granular_policies.modules` has `mysql: true` (showing the sidebar item) without `database: true` (checked by `mysqlRouter.js`). | In **Users & Roles** (`Alt+8`), enable **both** `mysql` and `database` module flags on the custom user's policy (or assign the `operator` / `viewer` role). |
| **`New Table` modal fails when selecting `JSONB` or `UUID`** | `MysqlWorkspace.jsx`'s New Table type dropdown lists PostgreSQL-style `JSONB` and `UUID` options alongside standard SQL types. | Pick `VARCHAR(255)`, `TEXT`, `INTEGER`, `BIGINT`, `SERIAL` (auto-mapped to `INT AUTO_INCREMENT` when PK), `BOOLEAN`, or `TIMESTAMP` during creation—or use MySQL-native `json` and `char(36)` in **`Schema Builder`** (`COMMON_MYSQL_TYPES`) or **`SQL Terminal`**. |
| **Remote app cannot connect to MySQL/MariaDB** | Default secure configuration binds only to `127.0.0.1`. | Keep `bind-address = 127.0.0.1` and tunnel over **Zero Trust VPN (WireGuard)** (`Alt+9`) rather than exposing TCP `3306` publicly; if remote access is required, bind to the WireGuard IP, restrict `3306/tcp` in **Firewall & Shield** (`Alt+F`), and scope grants to `'appuser'@'10.x.x.x'`. |
