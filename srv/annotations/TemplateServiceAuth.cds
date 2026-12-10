using { TemplateService } from '../TemplateService';

// Service-level: only users with an assigned AMS policy get access (not every IAS user)
annotate TemplateService with @(requires: ['TemplateUser', 'Admin']);

annotate TemplateService.Items with @(restrict: [
  { grant: 'READ',   to: ['TemplateUser', 'Admin'] },
  { grant: 'CREATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'UPDATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'DELETE', to: ['Admin'] }
]);
