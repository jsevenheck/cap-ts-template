using { items } from '../db/schema';

@impl: './handler/TemplateService'
service TemplateService {

  entity Items as projection on items { * };

  // Persistence-free singleton — Fiori Elements reads canWrite/canDelete
  // via $edmJson $Path to show/hide Create and Delete buttons per role.
  @odata.singleton
  @cds.persistence.skip
  entity UIPermissions {
    canWrite  : Boolean;
    canDelete : Boolean; // Admin only
  }

}
