import cds from '@sap/cds';
import { Items } from '#cds-models/TemplateService';
import { validateItems, readUIPermissions, readUserContext } from '../code/TemplateService';

class TemplateService extends cds.ApplicationService {
  async init() {
    this.on('READ', 'UIPermissions', readUIPermissions);
    this.on('userContext', readUserContext);

    this.before(['CREATE', 'UPDATE'], Items, validateItems);

    await super.init();
  }
}

export = TemplateService;
