using TemplateService as service from '../../srv/TemplateService';

annotate service.Items with {
  ID   @Core.Computed: true;
  name @Common.FieldControl: #Mandatory;
};

annotate service.Items with @odata.draft.enabled;

// Role-based button visibility via UIPermissions singleton.
// Fiori Elements reads canWrite/canDelete at runtime per user session.
// Backed by @restrict in srv/annotations/TemplateServiceAuth.cds (Admin-only for DELETE).
annotate service.Items with @(
  UI.CreateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.UpdateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.DeleteHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canDelete' } } }
);

// @Capabilities.X.Y notation (not @Capabilities: {...}) is the correct CDS syntax for OData terms.
annotate service.Items with @Capabilities.InsertRestrictions.Insertable: true;
annotate service.Items with @Capabilities.UpdateRestrictions.Updatable: true;
annotate service.Items with @Capabilities.DeleteRestrictions.Deletable: true;

annotate service.Items with @(
  UI.HeaderInfo: {
    TypeName       : '{i18n>Item}',
    TypeNamePlural : '{i18n>Items}',
    Title          : { Value: name }
  },
  UI.SelectionFields: [
    name,
    active
  ],
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: name        },
    { $Type: 'UI.DataField', Value: description },
    { $Type: 'UI.DataField', Value: active      }
  ],
  UI.FieldGroup #GeneralInfo: {
    $Type: 'UI.FieldGroupType',
    Label: '{i18n>ItemDetails}',
    Data : [
      { $Type: 'UI.DataField', Value: name        },
      { $Type: 'UI.DataField', Value: description },
      { $Type: 'UI.DataField', Value: active      }
    ]
  },
  UI.Facets: [{
    $Type  : 'UI.ReferenceFacet',
    ID     : 'GeneralInfo',
    Label  : '{i18n>GeneralInfo}',
    Target : '@UI.FieldGroup#GeneralInfo'
  }]
);
