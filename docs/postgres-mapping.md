# Mapping Existing PostgreSQL Tables

> Applies to the [PostgreSQL alternative](postgresql.md). On **SAP HANA Cloud** (default) CAP owns all tables in its own HDI container; objects from other schemas/HDI containers are made visible via `.hdbsynonym` + `.hdbgrants` files in `db/src/` — see [CAP: Add Existing SAP HANA Objects](https://cap.cloud.sap/docs/guides/databases/hana-native#add-existing-sap-hana-objects-from-other-hdi-containers).

If your target DB is pre-existing, use `@cds.persistence.exists` to prevent CAP from running `CREATE TABLE`. The template ships with the annotation commented out (clean greenfield). Uncomment when attaching to an existing table.

The sample entity uses `managed` for its ETag, which adds `createdAt`, `createdBy`, `modifiedAt` and `modifiedBy`. When you map onto an existing table, add these columns there, fill `modifiedAt` for every existing row (without it a row cannot be edited or deleted), or drop `managed` and `srv/annotations/TemplateServiceConcurrency.cds`.

## Table name mapping

CAP derives the physical table name from the CDS entity name — **no namespace = no prefix**:

| CDS                                    | PostgreSQL table |
| -------------------------------------- | ---------------- |
| no namespace + `entity items`          | `items`          |
| `namespace template;` + `entity items` | `template_items` |

> **`@cds.persistence.name` does not exist in CAP.** You cannot override the table name via annotation.
> The only way to match an existing table is to name the entity (and optionally namespace) so CAP derives the correct name naturally.

## PostgreSQL → CDS type mapping

| PostgreSQL                  | CDS                     |
| --------------------------- | ----------------------- |
| `uuid`                      | `UUID`                  |
| `varchar(n)` / `text`       | `String(n)` / `String`  |
| `integer` / `bigint`        | `Integer` / `Integer64` |
| `numeric(p,s)`              | `Decimal(p,s)`          |
| `boolean`                   | `Boolean`               |
| `date`                      | `Date`                  |
| `timestamp` / `timestamptz` | `Timestamp`             |
| `jsonb`                     | `cds.Map`               |

> **CAP v10:** `cds.features.ieee754compatible` now defaults to `true` — `Decimal`/`Int64` fields are returned as strings (not numbers) from SQLite/PostgreSQL to avoid precision loss. Convert with `Number(...)` before arithmetic, or compare against string values in tests.
