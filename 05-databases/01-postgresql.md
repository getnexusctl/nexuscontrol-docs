# PostgreSQL Manager

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `database` (Alias: `postgres`)
- **Keyboard Shortcut:** `Alt+D` (or Spotlight `Cmd/Ctrl + K` → *PostgreSQL*)
- **Category:** `05-databases` — Managed Data Stores

---

## 1. Overview & Access Control

The **PostgreSQL Manager** is NexusControl's built-in cluster supervisor, schema explorer, inline data editor, SQL query workbench, and logical dump engine—serving as a zero-install, self-hosted pgAdmin alternative directly inside the control plane.

On startup (or first connection), `postgresEngine.initPostgresSuperuser()` automatically bootstraps a dedicated local superuser role named `nexuscontrol` via local Unix peer authentication (`sudo -u postgres psql`), generates a random 128-bit password, saves `PG_SUPER_URI=postgresql://nexuscontrol:<password>@127.0.0.1:5432/postgres` to `/opt/NexusControl/backend/.env`, and maintains dynamic per-database `pg.Pool` connection pools (`max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`).

### Runtime Prerequisites
- Local `postgresql` server and client binaries (`psql`, `pg_dump`) installed and listening on TCP `127.0.0.1:5432` (with password auth enabled for `127.0.0.1/32` in `pg_hba.conf`, e.g., `scram-sha-256` or `md5`).
- If `psql` is missing or the `postgresql` daemon is stopped, NexusControl renders dedicated graceful fallback screens with quick-install/start commands and a **Re-check Engine** / **Retry Connection** button.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Cluster monitoring, database provisioning/teardown, schema & privilege introspection, PK-safe table CRUD, CSV/SQL import/export, Monaco SQL Terminal, and streaming `pg_dump` backups |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | `granular_policies.modules.database` (enforced across `/api/postgres/*`) |
| **Read vs. Write Permissions** | `viewer` (and `custom` with `database`) can inspect status, databases, configs, tables/views, triggers, foreign keys, privileges, paginated table rows, column schemas, SQL table export, and Global Search. Creating/dropping databases, editing configs, DDL creation/mutations, row CRUD, CSV/SQL imports, table maintenance, `POST /api/postgres/query`, and `GET /api/postgres/databases/:db/dump` strictly require `superadmin`, `operator`, or `custom` (`database`) (`403 Forbidden` for `viewer`). |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `apt-get install -y postgresql postgresql-contrib`, `systemctl start postgresql`. **AlmaLinux/RHEL:** `dnf install -y postgresql-server postgresql-contrib`, `postgresql-setup --initdb`, `systemctl enable --now postgresql`. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Cluster Dashboard (`PostgresManager`)
- **Graceful Fallback Screens:**
  - *Not Installed:* Displays `psql` missing notice, `sudo apt-get install -y postgresql postgresql-contrib` snippet, **`Install via OS System Updates`** shortcut, and **`Re-check Engine`**.
  - *Service Inactive:* Displays stopped-daemon alert on port `5432`, `sudo systemctl start postgresql && sudo systemctl enable postgresql` snippet, and **`Retry Connection`**.
- **Active Header Banner:** `PostgreSQL Database Management` title with pulsing emerald `Active` badge, manual **Refresh**, and primary cyan **`Create Database`** button.
- **4-Card KPI Strip (`1 → 2 → 4` columns):**
  1. **`Total Databases`:** Count of non-template databases (`datistemplate = false`).
  2. **`Total Storage Used`:** Human-formatted aggregate cluster disk footprint across all listed databases.
  3. **`Connection Pool`:** Active pool role (`nexuscontrol`), port (`5432`), and `Pool Active` indicator.
  4. **`Engine Release`:** Parsed PostgreSQL major/minor version string from `SELECT version()`.
- **Database Catalog Table:** Search filter (`Search databases by name, owner...`) and horizontally scrollable table showing `Database Name` (clickable to enter `DatabaseWorkspace`, plus `System Catalog` badge on `postgres`), `Owner`, `Disk Size`, `Encoding` (`UTF8`), and `Actions` (**`Open`** and **`Drop`** trash icon—hidden for `postgres`).
- **Cluster Modals:**
  - *Provision New PostgreSQL Database:* Identifier input (auto-lowercased and sanitized to `[a-z0-9_]`, max `63` chars) → **`Provision Database`**.
  - *Drop Database Confirmation:* Destructive modal warning that active connections will be terminated; requires typing the exact database name before **`Confirm Drop Database`** unlocks.

### 2.2 Per-Database Workspace (`DatabaseWorkspace`)
Clicking **`Open`** on any database enters a dedicated workspace with breadcrumbs (`PostgreSQL > <dbName>`), **Refresh**, **`Settings`** (edit Owner, Connection Limit `-1` for unlimited, and Catalog Comment), and a quick **`SQL Console`** button.
- **6-Card Overview Stats Bar:** `Owner`, `Size on Disk`, `Connections` (`<N> active`), `Conn Limit` (`Unlimited` or integer), `Encoding`, and `Tables & Views` count.
- **7 Workspace Sub-Tabs (horizontally scrollable on mobile):**
  1. **`Tables & Views (<N>)`:** Lists user tables, views, materialized views, foreign tables, and partitioned tables (`schema`, `owner`, estimated `row_count`, `total_size`, `comment`), with **`New View`** and **`New Table`** visual DDL modals. Clicking any table opens `TableDataGrid`.
  2. **`Triggers (<N>)`:** Displays all non-internal triggers (`trigger_name`, `table_name`, `schema`, `BEFORE`/`AFTER`, event `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`, function name, enabled status).
  3. **`Foreign Keys (<N>)`:** Lists all foreign key constraints mapping source table/column to referenced table/column.
  4. **`Privileges (<N>)`:** Displays `information_schema.role_table_grants` (`grantee`, schema, table, `privilege_type`, `is_grantable`).
  5. **`Global Search` (`GlobalDbSearch`):** Searches a keyword across every `varchar`, `text`, and `char` column in user tables (`ILIKE`, up to `5` preview rows per column) with an **`Open Table`** jump button on every hit.
  6. **`SQL Terminal` (`SqlTerminal`):** Theme-synced Monaco SQL editor (`language="sql"`, `nexus-dark` / `light`, `Ctrl/Cmd + Enter` shortcut), **Load SQL Snippet...** dropdown (`Active Connections`, `Table Sizes`, `Installed Extensions`, `Database Version`), **`Run Query`** button, execution status bar (`command`, `rowCount`, `durationMs`), **`Table`** vs. **`JSON`** result viewer, **Copy Results JSON**, and structured PostgreSQL error cards (`code`, `position`, `detail`, `hint`).
  7. **`Export (pg_dump)`:** Three 1-click zero-buffer streaming download cards: **`Full Dump (.sql)`**, **`Schema Only (.sql)`**, and **`Data Only (.sql)`**.

### 2.3 Table Data Grid & Schema Designer (`TableDataGrid`)
Clicking any table inside a database opens a 2-tab table workspace:
- **`Data` Tab:** Paginated data grid (`1–500` rows per page, default `50`), sortable columns (`ASC`/`DESC`), inline Primary-Key-safe cell editing (`PUT`), **`Add Row`** parameterized insert (`POST`), PK-safe row deletion (`DELETE`), **`Export SQL`** (`INSERT INTO ...` file download), **`Import`** modal (drag-and-drop or paste **CSV** or **SQL** executed inside a single transaction), and table maintenance tools (**`Rename`**, **`Duplicate`** structure + data, **`Truncate`** with `RESTART IDENTITY` + confirmation checkbox, **`VACUUM ANALYZE`**, and **`Comment`**).
- **`Schema / Config` Tab:** Visual schema editor supporting batched `add_column`, `alter_column` (rename, type cast `USING`, `NOT NULL`, default value, comment), `drop_column`, and transactional physical column reordering (recreates table, copies data, restores non-PK indexes, and syncs `serial`/`bigserial` sequences).

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Create Database` → `Provision Database` | Cluster Header / Modal | Validates identifier (`^[a-zA-Z_][a-zA-Z0-9_]{0,62}$`) and executes `CREATE DATABASE "<name>"` | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `POSTGRES_DB_CREATE` |
| `Drop` (`Trash2`) → `Confirm Drop Database` | Database Table / Modal | Terminates active backends (`pg_terminate_backend`) and runs `DROP DATABASE "<name>" WITH (FORCE)` | `superadmin`, `operator`, `custom` (`database`) | Exact DB name match; Audit: `POSTGRES_DB_DROP` |
| `Settings` (Owner / Conn Limit / Comment) | `DatabaseWorkspace` Header | Executes `ALTER DATABASE` (`OWNER TO`, `CONNECTION LIMIT`) and `COMMENT ON DATABASE` | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `POSTGRES_DB_CONFIG_UPDATE` |
| `New Table` / `New View` | `Tables & Views` Tab | Generates and runs `CREATE TABLE` / `CREATE [MATERIALIZED] VIEW` DDL | `superadmin`, `operator`, `custom` (`database`) | Modal form; Audit: `POSTGRES_TABLE_CREATE` / `POSTGRES_VIEW_CREATE` |
| `Run Query` (`Ctrl/Cmd + Enter`) & Snippets | `SQL Terminal` Tab | Executes SQL via `POST /api/postgres/query` against the selected database pool | `superadmin`, `operator`, `custom` (`database`) | Audit: `POSTGRES_QUERY_EXECUTE` (logs first `500` chars + `durationMs`) |
| `Global Search` | `Global Search` Tab | Runs `ILIKE` search across all user text columns (`GET .../search?query=...`) | `superadmin`, `operator`, `viewer`, `custom` (`database`) | None |
| `Full Dump` / `Schema Only` / `Data Only` | `Export (pg_dump)` Tab | Pipes `spawn('pg_dump', ...)` directly to browser as `<db>_<type>_<ts>.sql` | `superadmin`, `operator`, `custom` (`database`) | Audit: `POSTGRES_DB_DUMP` |
| Inline Row Edit / `Add Row` / Delete Row | `TableDataGrid` (`Data` Tab) | Parameterized `UPDATE` (PK-guarded `WHERE`), `INSERT`, or `DELETE` | `superadmin`, `operator`, `custom` (`database`) | Audit: `POSTGRES_ROW_UPDATE` / `INSERT` / `DELETE` |
| `Export SQL` / `Import` (CSV or SQL) | `TableDataGrid` (`Data` Tab) | Downloads `INSERT` SQL file; imports RFC-4180 CSV or SQL inside a `BEGIN`/`COMMIT` transaction (`ROLLBACK` on error) | Export: any permitted; Import: `superadmin`/`operator` | Modal; Audit on import: `POSTGRES_DATA_IMPORT` |
| `Rename` / `Duplicate` / `Truncate` / `VACUUM` / `Comment` | `TableDataGrid` Maintenance | Runs `ALTER TABLE RENAME`, `CREATE TABLE (LIKE ... INCLUDING ALL)` + copy, `TRUNCATE ... RESTART IDENTITY`, `VACUUM ANALYZE`, or `COMMENT ON TABLE` | `superadmin`, `operator`, `custom` (`database`) | Modals (`Truncate` requires checkbox); Audit: `POSTGRES_TABLE_*` |
| Save Schema Changes | `TableDataGrid` (`Schema` Tab) | Applies atomic transactional batch column mutations and/or physical column reorder (`PATCH .../schema/batch`) | `superadmin`, `operator`, `custom` (`database`) | Audit: `POSTGRES_SCHEMA_BATCH_MUTATION` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Provision a New Application Database & Dedicated Least-Privilege Role
1. Open **PostgreSQL** (`Alt+D`) and click **`Create Database`**.
2. Enter an identifier (e.g., `app_prod`, lowercase alphanumeric and underscores only, max `63` chars) and click **`Provision Database`**.
3. Click **`Open`** on `app_prod` to enter its workspace, then switch to the **`SQL Terminal`** tab.
4. Create a dedicated least-privilege application role (rather than giving your app the `nexuscontrol` superuser) and grant ownership/privileges:
   ```sql
   CREATE ROLE app_user WITH LOGIN PASSWORD '<STRONG_PASSWORD>';
   ALTER DATABASE app_prod OWNER TO app_user;
   GRANT ALL PRIVILEGES ON DATABASE app_prod TO app_user;
   ```
5. Press `Ctrl/Cmd + Enter` (or click **`Run Query`**) and confirm `SUCCESS`. Your app can now connect using `postgresql://app_user:<STRONG_PASSWORD>@127.0.0.1:5432/app_prod`.

### Workflow 2: Create a Streaming `pg_dump` Backup & Restore Data
1. Inside the target database's workspace, click the **`Export (pg_dump)`** tab.
2. Click **`Full Dump (.sql)`** (or **`Schema Only (.sql)`** / **`Data Only (.sql)`**). NexusControl spawns `pg_dump` and streams `<dbName>_full_<timestamp>.sql` directly to your browser without buffering large dumps in RAM.
3. **Restoring a Table Dump or CSV:** Open a table in `Tables & Views`, click **`Import`**, choose `SQL` or `CSV`, drop/paste the file, and run the transactional import (automatically rolled back on any row error).
4. **Restoring a Full Multi-Table Database Dump:** Upload the `.sql` file via **Files** (`Alt+2`) and run `sudo -u postgres psql -d <target_db> -f /path/to/backup.sql` in **Terminal** (`Alt+3`), or schedule automated recurring database backups in **Backups & Cloud Sync** (`Alt+7`).

### Workflow 3: Run Diagnostic Queries & Inspect Database Sizes / Active Connections
1. Open any database (such as `postgres` or your app database) and click **`SQL Console`** in the top-right header.
2. Open the **`Load SQL Snippet...`** dropdown and select **`Active Connections`** (runs `SELECT pid, usename, client_addr, state, query FROM pg_stat_activity;`) or **`Table Sizes`**.
3. Press `Ctrl/Cmd + Enter` to execute. Inspect results in **`Table`** mode or toggle **`JSON`** and click **Copy Results JSON** to export diagnostics.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints
All routes are mounted under `/api/postgres` behind `auth.authMiddleware`.

| Method | Endpoint | Role Middleware (`database` FGAC) | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/postgres/status` | `authMiddleware` | Returns `{ installed, active, version, currentUser, database, port, dbCount, uriConfigured }` |
| `GET` / `POST` / `DELETE` | `/api/postgres/databases`, `/databases/:name` | `GET`: `+viewer`; `POST`/`DELETE`: `superadmin`/`operator` | List, create, or force-drop databases |
| `GET` / `PUT` | `/api/postgres/databases/:db/config` | `GET`: `+viewer`; `PUT`: `superadmin`/`operator` | Inspect or update owner, connection limit, active connections, and comment |
| `GET` | `/api/postgres/databases/:db/privileges`, `/triggers`, `/relations`, `/tables`, `/search` | `superadmin`, `operator`, `viewer` | Introspect grants, triggers, foreign keys, tables/views, and global text search |
| `POST` | `/api/postgres/databases/:db/tables/create`, `/views/create` | `superadmin`, `operator` | Execute visual `CREATE TABLE` or `CREATE [MATERIALIZED] VIEW` DDL |
| `GET` (Stream) | `/api/postgres/databases/:db/dump?type=<full\|schema\|data>` | `superadmin`, `operator` | Streams native `pg_dump` directly to HTTP response (`Content-Type: application/sql`) |
| `GET` / `PUT` / `DELETE` / `POST` | `/api/postgres/databases/:db/tables/:t/data`, `/data/row`, `/config` | `GET`: `+viewer`; mutations: `superadmin`/`operator` | Paginated row reads (`1–500`), column metadata, PK-safe row update/delete, parameterized row insert |
| `GET` / `POST` | `/api/postgres/databases/:db/tables/:t/export/sql`, `/import` | Export: `+viewer`; Import: `superadmin`/`operator` | Download table `INSERT` SQL; transactional CSV/SQL import |
| `PUT` / `POST` / `PATCH` | `/api/postgres/databases/:db/tables/:t/rename`, `/duplicate`, `/truncate`, `/vacuum`, `/comment`, `/schema/batch` | `superadmin`, `operator` | Table maintenance operations and transactional batch schema mutations |
| `POST` | `/api/postgres/query` | `superadmin`, `operator` | Executes SQL string on `{ dbName, sql }` via target `pg.Pool` |

### 5.2 Driver, CLI Invocations & Audit Events
- **Node.js Driver & Pools:** Uses `pg` (`Pool`, `max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`) authenticated via `PG_SUPER_URI` in `/opt/NexusControl/backend/.env`.
- **CLI Invocations:**
  - Bootstrap (`initPostgresSuperuser`): `command -v psql` and `sudo -u postgres psql -c "..."` (creates/updates `nexuscontrol` superuser role if `PG_SUPER_URI` is unset).
  - Logical Dump (`streamDatabaseDump`): `spawn('pg_dump', ['-h', host, '-p', port, '-U', user, '-d', cleanDb, '--schema-only' | '--data-only'])` with `PGPASSWORD` passed via child `env` (never in command-line arguments).
- **Audit Log Events (`auditLogger.logEvent`):**
  - `POSTGRES_DB_CREATE`, `POSTGRES_DB_DROP`, `POSTGRES_DB_CONFIG_UPDATE`, `POSTGRES_DB_DUMP`, `POSTGRES_TABLE_CREATE`, `POSTGRES_VIEW_CREATE`, `POSTGRES_ROW_INSERT`, `POSTGRES_ROW_UPDATE`, `POSTGRES_ROW_DELETE`, `POSTGRES_DATA_IMPORT`, `POSTGRES_TABLE_RENAME`, `POSTGRES_TABLE_DUPLICATE`, `POSTGRES_TABLE_TRUNCATE`, `POSTGRES_TABLE_VACUUM`, `POSTGRES_TABLE_COMMENT`, `POSTGRES_SCHEMA_BATCH_MUTATION`, `POSTGRES_QUERY_EXECUTE`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Protected System Databases:** `dropDatabase()` hard-blocks dropping `postgres`, `template0`, and `template1` (and the UI hides the Drop button for `postgres`), while non-system drops require typing the exact database name.
- **Strict SQL Identifier Validation (`validateIdentifier`):** Every database, schema, table, column, and owner identifier must match `^[a-zA-Z_][a-zA-Z0-9_]{0,62}$` and is double-quoted (`"..."`), while all row values use parameterized `$1, $2...` bindings.
- **Primary-Key-Safe Inline Edits & Deletes:** `updateTableRow()` dynamically queries `information_schema.table_constraints` for the table's `PRIMARY KEY` columns and rejects updates lacking primary key values so inline edits can never overwrite multiple rows accidentally.
- **Transactional Rollback on Imports & Schema Mutations:** `importTableData()`, `duplicateTable()`, and `batchSchemaMutation()` wrap all statements in `BEGIN` / `COMMIT` with automatic `ROLLBACK` on any error.
- **Zero-Arg Password Passing for `pg_dump`:** `streamDatabaseDump()` passes `PGPASSWORD` strictly through child environment variables (`env`) rather than CLI flags.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `PostgreSQL is not installed on this VPS` | `psql` binary is not on the system `PATH` | Install PostgreSQL (`sudo apt-get install -y postgresql postgresql-contrib` on Debian/Ubuntu, or `sudo dnf install -y postgresql-server && sudo postgresql-setup --initdb` on AlmaLinux/RHEL), start the service, and click **`Re-check Engine`**. |
| `PostgreSQL Service is Inactive` / `password authentication failed for user "nexuscontrol"` | Daemon stopped, or AlmaLinux/RHEL `pg_hba.conf` defaults `127.0.0.1/32` to `ident` instead of `scram-sha-256`/`md5` | Start the service (`sudo systemctl enable --now postgresql`). On AlmaLinux/RHEL, edit `/var/lib/pgsql/data/pg_hba.conf`, change `host all all 127.0.0.1/32 ident` to `scram-sha-256` (or `md5`), run `sudo systemctl reload postgresql`, and click **`Retry Connection`**. |
| `DROP DATABASE` fails with active connection error on older PostgreSQL (`< 13`) | `WITH (FORCE)` was added in PostgreSQL 13, or a client reconnected immediately after `pg_terminate_backend` | Stop the app/container connected to the database (via **App Manager**, **Git Deployments**, or **Docker**) and retry the drop. |
| Inline row edit rejected (`This table has no primary key` or `Primary Key "<col>" value is required`) | Safety guard prevents ambiguous multi-row `UPDATE` on tables without a primary key | Add a primary key column via the **`Schema / Config`** tab or run an explicit `UPDATE ... WHERE ...` in **`SQL Terminal`**. |
| `403 Forbidden` when creating a database, editing rows, downloading `pg_dump`, or running SQL | Signed in as a `viewer` or a `custom` user without `granular_policies.modules.database` | Use an `operator` or `superadmin` account, or grant the `database` module in **Users & Roles** (`Alt+8`). |
