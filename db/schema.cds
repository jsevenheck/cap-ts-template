// Generic sample entity for the template.
//
// CAP derives the physical table name from the entity name:
//   no namespace + `entity items` → table `items`
//
// Adding a namespace prefixes the table name:
//   namespace template; + `entity items` → table `template_items`
//
// PostgreSQL alternative only (docs/postgresql.md): if the target DB already
// has a table with the same name and CAP must NOT recreate it, uncomment
// @cds.persistence.exists. On SAP HANA Cloud (default) CAP owns all tables
// in its HDI container — see docs/postgres-mapping.md.

// The application-layer check gives users a clear message; the DB constraint
// protects uniqueness from concurrent activations / writes.
using { managed } from '@sap/cds/common';

@assert.unique.name: [name]
entity items : managed {
  key ID          : UUID                            @title: '{i18n>ItemID}';
      name        : String(100) not null            @title: '{i18n>ItemName}'
                                                    @assert: (case when trim(name) = '' then 'ITEM_NAME_EMPTY' end)
                                                    @assert.unique.name: [name];
      description : String(500)                     @title: '{i18n>ItemDescription}';
      active      : Boolean default true not null   @title: '{i18n>ItemActive}';
}
