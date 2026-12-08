import cds, { Request } from '@sap/cds';
import { Items } from '#cds-models/TemplateService';

const { SELECT } = cds.ql;
type ItemRequest = Omit<Request, 'data'> & { data: { ID?: string; name?: string } };

export const validateItems = async (req: ItemRequest) => {
  const { name, ID } = req.data;

  if (name !== undefined && name.trim() === '') {
    req.reject(400, 'ITEM_NAME_EMPTY', 'name');
  }

  // Duplicate name check — kept as manual SELECT instead of @assert.unique so that
  // Fiori Elements surfaces the error inline on the field instead of as a raw
  // DB-level "UNIQUE constraint failed" message.
  if (name !== undefined) {
    const whereClause = req.event === 'UPDATE' ? { name, ID: { '!=': ID } } : { name };

    const existing = await SELECT.from(Items).where(whereClause);

    if (existing.length > 0) {
      req.reject(400, 'ITEM_NAME_EXISTS', 'name');
    }
  }
};

export const readUIPermissions = (req: Request) => ({
  canWrite: req.user.is('Admin') || req.user.is('TemplateUser'),
  canDelete: req.user.is('Admin'),
});

export const readUserContext = (req: Request) => ({
  roles: ['Admin', 'TemplateUser'].filter((role) => req.user.is(role)),
});
