import cds from '@sap/cds';
import { Items } from '#cds-models/TemplateService';
import { validateItems, readUIPermissions } from '../code/TemplateService';

class TemplateService extends cds.ApplicationService {
  async init() {
    this.on('READ', 'UIPermissions', readUIPermissions);

    this.before(['CREATE', 'UPDATE'], Items, validateItems);

    await super.init();
  }
}

export = TemplateService;
