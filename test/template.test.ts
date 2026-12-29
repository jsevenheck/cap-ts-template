import { describe, it, beforeAll, beforeEach } from 'vitest';
import cds from '@sap/cds';

const BASE = '/odata/v4/template';
const USER_CONTEXT = '/odata/v4/core/userContext()';
// Items use ETags; the functional tests accept any version, "optimistic locking" checks the rest.
const ANY_VERSION = { 'If-Match': '*' };
const ADMIN = { auth: { username: 'admin', password: '' }, headers: ANY_VERSION };
const TEMPLATE_USER = { auth: { username: 'templateUser', password: '' }, headers: ANY_VERSION };
const NO_ROLE_USER = { auth: { username: 'noRoleUser', password: '' } };

// cds.test() must be inside a describe block — SAP best practice for Jest/Mocha portability.
// All suites share one server instance to avoid AMS DCN recompilation conflicts on Windows.
describe('TemplateService', () => {
  const test = cds.test(__dirname + '/..');
  const { GET, POST, PATCH, DELETE, expect } = test;

  // chai-as-promised@8 ships no .d.ts, and @types/chai-as-promised targets the
  // legacy `@types/chai` global namespace, not chai v6's own native `Assertion`
  // type — so `expect(...).to.be.rejectedWith` isn't typed. chai-as-promised is
  // already registered with chai at runtime by @cap-js/cds-test; this just
  // restores the missing type locally without pulling in the mismatched types.
  type RejectableAssertion = { to: { be: { rejectedWith(match: RegExp): Promise<void> } } };
  const rejects = (promise: Promise<unknown>) => expect(promise) as unknown as RejectableAssertion;

  // AMS loads its DCN bundle asynchronously after the server starts. On fast CI runners
  // the first request can hit AmsCapMiddleware before the bundle is ready → 500
  // "no authorization data loaded". Await the bundle once before any test runs.
  beforeAll(async () => {
    // Deep internal path, no type declarations — require() is the only way in.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const runtime = require('@sap/ams/src/cap/env/amsPluginRuntime');
    if (!runtime.mockedAuthActive) return;
    // A timeout fails here, not later as an unrelated 500 in the first test.
    await runtime.ams.whenReady(55);
  });

  // ── helpers ───────────────────────────────────────────────────────────────

  async function createDraft() {
    const { data } = await POST(`${BASE}/Items`, {}, ADMIN);
    return data;
  }

  async function patchDraft(id: string, data: Record<string, unknown>) {
    return PATCH(`${BASE}/Items(ID=${id},IsActiveEntity=false)`, data, ADMIN);
  }

  async function activate(id: string, language = 'en') {
    return POST(
      `${BASE}/Items(ID=${id},IsActiveEntity=false)/TemplateService.draftActivate`,
      {},
      { ...ADMIN, headers: { ...ANY_VERSION, 'Accept-Language': language } },
    );
  }

  it.each([
    ['en', 'Description'],
    ['de', 'Beschreibung'],
  ])('serves localized field labels in %s metadata', async (language, label) => {
    const { data } = await GET(`${BASE}/$metadata`, {
      ...ADMIN,
      headers: { 'Accept-Language': language },
    });
    expect(data).to.include(`Term="Common.Label" String="${label}"`);
  });

  // ── validateItems ──────────────────────────────────────────────────────────

  describe('validateItems', () => {
    beforeEach(test.data.reset);

    it('accepts a unique non-empty name', async () => {
      const draft = await createDraft();
      await patchDraft(draft.ID, { name: 'Brand New Item', description: 'desc', active: true });
      const { status } = await activate(draft.ID);
      expect(status).to.equal(201);
    });

    it('rejects empty name', async () => {
      const draft = await createDraft();
      await patchDraft(draft.ID, { name: '   ', description: 'x' });
      await rejects(activate(draft.ID)).to.be.rejectedWith(/400/);
    });

    it.each([
      ['en', /already exists/i],
      ['de', /bereits vorhanden/i],
    ] as const)('rejects duplicate names in %s', async (language, message) => {
      const draft = await createDraft();
      await patchDraft(draft.ID, { name: 'Sample Item One' }); // seeded
      await rejects(activate(draft.ID, language)).to.be.rejectedWith(message);
    });

    it('allows UPDATE with the same name on the same record', async () => {
      const seededId = '11111111-1111-1111-1111-111111111111';
      const { data: original } = await GET(
        `${BASE}/Items(ID=${seededId},IsActiveEntity=true)`,
        ADMIN,
      );

      await POST(
        `${BASE}/Items(ID=${seededId},IsActiveEntity=true)/TemplateService.draftEdit`,
        {},
        ADMIN,
      );

      await PATCH(
        `${BASE}/Items(ID=${seededId},IsActiveEntity=false)`,
        { name: original.name, description: 'Edited description' },
        ADMIN,
      );

      const { status } = await POST(
        `${BASE}/Items(ID=${seededId},IsActiveEntity=false)/TemplateService.draftActivate`,
        {},
        ADMIN,
      );
      // draftActivate on an EDIT draft updates the existing record → 200 OK
      expect(status).to.equal(200);
    });
  });

  // ── Items CRUD ─────────────────────────────────────────────────────────────

  describe('Items CRUD', () => {
    beforeEach(test.data.reset);

    it('full create flow: draft → patch → activate → readable', async () => {
      const draft = await createDraft();
      await patchDraft(draft.ID, {
        name: 'Created Item',
        description: 'Created via test',
        active: true,
      });
      await activate(draft.ID);

      const { data } = await GET(`${BASE}/Items(ID=${draft.ID},IsActiveEntity=true)`, ADMIN);
      expect(data).to.containSubset({
        ID: draft.ID,
        name: 'Created Item',
        description: 'Created via test',
        active: true,
      });
    });

    it('reads seeded items', async () => {
      const { data } = await GET(`${BASE}/Items?$filter=IsActiveEntity eq true`, ADMIN);
      expect(data.value.length).to.be.greaterThan(0);
    });

    it('admin can delete a record', async () => {
      const seededId = '33333333-3333-3333-3333-333333333333';
      const { status } = await DELETE(`${BASE}/Items(ID=${seededId},IsActiveEntity=true)`, ADMIN);
      expect(status).to.equal(204);
    });
  });

  describe('optimistic locking', () => {
    beforeEach(test.data.reset);

    const item = `${BASE}/Items(ID=11111111-1111-1111-1111-111111111111,IsActiveEntity=true)`;
    const remove = (headers: Record<string, string>) => DELETE(item, { auth: ADMIN.auth, headers });

    it('requires the version that was read', async () => {
      await rejects(remove({})).to.be.rejectedWith(/428/);
    });

    it('rejects an outdated version', async () => {
      await rejects(remove({ 'If-Match': 'W/"2000-01-01T00:00:00Z"' })).to.be.rejectedWith(/412/);
    });

    it('accepts the current version', async () => {
      const { data } = await GET(item, ADMIN);
      const { status } = await remove({ 'If-Match': data['@odata.etag'] });
      expect(status).to.equal(204);
    });
  });

  // ── UIPermissions ──────────────────────────────────────────────────────────

  describe('UIPermissions', () => {
    it('admin gets canWrite=true and canDelete=true', async () => {
      const { data } = await GET(`${BASE}/UIPermissions`, ADMIN);
      expect(data.canWrite).to.equal(true);
      expect(data.canDelete).to.equal(true);
    });

    it('templateUser gets canWrite=true and canDelete=false', async () => {
      const { data } = await GET(`${BASE}/UIPermissions`, TEMPLATE_USER);
      expect(data.canWrite).to.equal(true);
      expect(data.canDelete).to.equal(false);
    });
  });

  // ── userContext ────────────────────────────────────────────────────────────

  describe('userContext', () => {
    it('answers a user without any role with an empty list', async () => {
      const { data } = await GET(USER_CONTEXT, NO_ROLE_USER);
      expect(data.roles).to.deep.equal([]);
    });

    it('rejects an anonymous request', async () => {
      await rejects(GET(USER_CONTEXT)).to.be.rejectedWith(/401/);
    });

    it('returns Admin role for admin user', async () => {
      const { data } = await GET(USER_CONTEXT, ADMIN);
      expect(data.roles).to.include('Admin');
    });

    it('returns TemplateUser role (not Admin) for templateUser', async () => {
      const { data } = await GET(USER_CONTEXT, TEMPLATE_USER);
      expect(data.roles).to.include('TemplateUser');
      expect(data.roles).to.not.include('Admin');
    });
  });

  // ── Authorization ──────────────────────────────────────────────────────────

  describe('Authorization', () => {
    beforeEach(test.data.reset);

    it('unauthenticated request → 401', async () => {
      await rejects(GET(`${BASE}/Items`)).to.be.rejectedWith(/401/);
    });

    it('authenticated user without role → 403 (service-level @requires)', async () => {
      await rejects(GET(`${BASE}/Items`, NO_ROLE_USER)).to.be.rejectedWith(/403/);
    });

    it('templateUser can read items', async () => {
      const { data } = await GET(`${BASE}/Items?$filter=IsActiveEntity eq true`, TEMPLATE_USER);
      expect(data.value.length).to.be.greaterThan(0);
    });

    it('templateUser cannot delete → 403', async () => {
      const seededId = '11111111-1111-1111-1111-111111111111';
      await rejects(
        DELETE(`${BASE}/Items(ID=${seededId},IsActiveEntity=true)`, TEMPLATE_USER),
      ).to.be.rejectedWith(/403/);
    });

    it('admin can delete → 204', async () => {
      const seededId = '22222222-2222-2222-2222-222222222222';
      const { status } = await DELETE(`${BASE}/Items(ID=${seededId},IsActiveEntity=true)`, ADMIN);
      expect(status).to.equal(204);
    });
  });
});
