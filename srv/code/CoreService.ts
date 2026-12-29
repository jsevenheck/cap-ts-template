import type { Request } from '@sap/cds';

export const readUserContext = (req: Request) => ({
  roles: ['Admin', 'TemplateUser'].filter((role) => req.user.is(role)),
});
