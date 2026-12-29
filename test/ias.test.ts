import { spawn, type ChildProcess } from 'node:child_process';
import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Sign-in as in production (kind `ias` plus AMS) with really signed tokens, in a server process of
// its own because the other tests use mocked users. The token contents follow the IAS and CAP
// documentation; they were not recorded from a real tenant.
const ROOT = path.join(__dirname, '..');
const CLIENT = 'own-client';
const TENANT = 'provider-tenant';
const HOST = 'tenant.accounts.example.com';

const own = generateKeyPairSync('rsa', { modulusLength: 2048 });
const foreign = generateKeyPairSync('rsa', { modulusLength: 2048 });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
function token(user: string, claims: object = {}, { privateKey } = own) {
  const now = Math.floor(Date.now() / 1000);
  const content = [
    { alg: 'RS256', typ: 'JWT', kid: 'k1' },
    {
      iss: `https://${HOST}`,
      aud: [CLIENT],
      iat: now,
      exp: now + 3600,
      jti: randomUUID(),
      app_tid: TENANT,
      sub: user,
      azp: CLIENT,
      sap_id_type: 'user',
      scim_id: user,
      ...claims,
    },
  ]
    .map(encode)
    .join('.');
  return `${content}.${createSign('RSA-SHA256').update(content).sign(privateKey, 'base64url')}`;
}

describe('Sign-in with IAS tokens', () => {
  let server: ChildProcess;
  let url: string;

  beforeAll(async () => {
    const env = {
      ...process.env,
      CDS_TYPESCRIPT: 'true',
      CDS_PLUGIN_UI5_ACTIVE: 'false', // only the API is needed
      CDS_CONFIG: JSON.stringify({
        requires: {
          auth: {
            kind: 'ias',
            credentials: {
              clientid: CLIENT,
              clientsecret: 'unused',
              url: `https://${HOST}`,
              domains: ['accounts.example.com'],
              app_tid: TENANT,
            },
          },
        },
      }),
      IAS_TEST: JSON.stringify({
        keys: [{ ...own.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }],
        assignments: { [TENANT]: { admin: ['cap.Admin'], editor: ['cap.TemplateUser'] } },
      }),
    };
    server = spawn(
      process.execPath,
      [
        ...['--require', 'tsx/cjs', '--require', path.join(__dirname, 'ias/preload.cjs')],
        require.resolve('@sap/cds/bin/serve.js'),
        ...['all', '--in-memory', '--port', '0'],
      ],
      { cwd: ROOT, env, stdio: 'pipe' },
    );
    url = await new Promise<string>((resolve, reject) => {
      let output = '';
      const read = (chunk: Buffer) => {
        output += chunk;
        const found = /server listening on .*?(http:\/\/[\w.]+:\d+)/s.exec(output);
        if (found) resolve(found[1]!);
      };
      server.stdout!.on('data', read);
      server.stderr!.on('data', read);
      server.on('exit', () => reject(new Error(`server did not start:\n${output}`)));
    });
    // AMS loads the compiled policies after the server listens; until then it answers 500.
    const headers = { Authorization: `Bearer ${token('admin')}` };
    while ((await fetch(`${url}/odata/v4/template/Items`, { headers })).status === 500) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  });
  afterAll(() => {
    server?.kill();
  });

  const call = async (jwt: string | undefined, target: string) =>
    (await fetch(url + target, { headers: jwt ? { Authorization: `Bearer ${jwt}` } : {} })).status;
  const items = (jwt?: string) => call(jwt, '/odata/v4/template/Items');

  it('refuses requests without a token that IAS issued for this app', async () => {
    expect(await items()).toBe(401);
    expect(await items(token('admin', {}, foreign))).toBe(401);
    expect(await items(token('admin', { aud: ['other'] }))).toBe(401);
    expect(await items(token('admin', { exp: 1 }))).toBe(401);
    expect(await items(token('admin', { iss: 'https://evil.example.org' }))).toBe(401);
  });

  it('gives users the roles of their AMS policies', async () => {
    expect(await items(token('admin'))).toBe(200);
    expect(await items(token('editor'))).toBe(200);
    expect(await items(token('nobody'))).toBe(403);
    expect(await call(token('nobody'), '/odata/v4/core/userContext()')).toBe(200);
  });
});
