using { TemplateService } from '../TemplateService';

// Optimistic locking: a write based on an outdated version is rejected (412).
annotate TemplateService.Items with { modifiedAt @odata.etag };
