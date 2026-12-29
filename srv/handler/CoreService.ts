import cds from '@sap/cds';
import { readUserContext } from '../code/CoreService';

class CoreService extends cds.ApplicationService {
  async init() {
    this.on('userContext', readUserContext);

    await super.init();
  }
}

export = CoreService;
