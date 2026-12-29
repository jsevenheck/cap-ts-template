# Recipes

Opt-in patterns that the template deliberately does not ship as code.

## Background jobs

For work that must survive restarts and run once across instances, use CAP's [event queues](https://cap.cloud.sap/docs/node.js/event-queues):

```cds
@impl: './handler/JobService'
@protocol: 'none' // not reachable from outside
service JobService {
  action cleanup();
}
```

```ts
cds.once('listening', async () => {
  const jobs = await cds.connect.to('JobService');
  await jobs.schedule('cleanup').every('17 2 * * *');
});
```

- A queued handler may await external calls: it does not run inside a user request.
- One task per name (event name or `.as(name)`); scheduling again overwrites it.
- A programming error such as a `TypeError` stops the process.
- Seen with `@sap/cds` 10.2: a task cut off by a crash during its **first** run is not picked up again. Scheduling it anew releases it, so make jobs idempotent and reschedule them at startup.

## API for other systems (machine-to-machine)

Give technical callers their own service, never a role that business users have:

```cds
// internal-user: service key of the app's own IAS instance
// cap-ts-template-ias-api: an IAS application that consumes the provided API
annotate InboundService with @(requires: ['internal-user', 'cap-ts-template-ias-api']);
```

- Callers use the `.cert.` route of `srv` with mTLS, not the approuter, so no `xs-app.json` route is needed.
- The API name comes from `provided-apis` of the IAS resource in `mta.yaml`; it arrives as a CAP role ([CAP: App-2-App](https://cap.cloud.sap/docs/guides/security/remote-authentication)).
- Limit the request size with `@cds.server.body_parser.limit`.
- For local tests, add mocked users with these roles.

## Limit a role to certain data (AMS attributes)

1. Define the attribute in `ams/dcl/schema.dcl`: `SCHEMA { Plant : String }`.
2. Allow restrictions in the policy: `ASSIGN ROLE TemplateUser WHERE Plant IS NOT RESTRICTED;`. Administrators derive restricted policies in IAS.
3. Map it on **every** entity that holds such data: `annotate TemplateService.Items with @ams.attributes: { Plant: (plant) };`

An entity without a mapping is not filtered. The filter applies to the entity that is read, not to what is expanded from it. Never remove `IS NOT RESTRICTED` or rename policies once assigned. Testing: [authentication.md](authentication.md#testing-attribute-based-policies).

## Audit events

`@cap-js/audit-logging` is installed; production needs the service first ([deployment.md](deployment.md#optional-btp-audit-log)). Changes of `@PersonalData` fields are logged automatically. Own events:

```ts
if (cds.env.requires['audit-log']) {
  const audit = await cds.connect.to('audit-log');
  await audit.log('ConfigurationModified', {
    object: { type: 'Item', id: { ID } },
    attributes: [{ name: 'active', old: 'true', new: 'false' }],
  });
}
```

In `SecurityEvent`, also put the acting user inside `data`: a top-level `user` does not reach every audit log backend.

## Telemetry

`npm add @cap-js/telemetry` adds OpenTelemetry tracing and metrics ([plugin](https://github.com/cap-js/telemetry#readme)). Traces can contain personal data from URLs and queries: decide what may leave the app before you connect an exporter.
