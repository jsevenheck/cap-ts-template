using { CoreService } from '../CoreService';

// Every signed-in user may ask for their own roles, also before a policy is assigned.
annotate CoreService with @(requires: 'authenticated-user');
