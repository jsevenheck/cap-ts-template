# Using BTP Destinations in CAP Node.js

This guide explains how to configure and consume SAP BTP Destinations in the CAP backend to make outbound HTTP calls (e.g. POST to an external API).

---

## Architecture

```
CAP srv → Destination Service (BTP) → resolves target URL + auth → external API
```

For **internet-facing APIs**: only the Destination service is needed.
For **on-premise APIs via Cloud Connector**: additionally bind the Connectivity service.

---

## 1. Dependencies

```bash
npm add @sap-cloud-sdk/connectivity@4 @sap-cloud-sdk/http-client@4 @sap-cloud-sdk/resilience@4
```

| Package                       | Purpose                                                 |
| ----------------------------- | ------------------------------------------------------- |
| `@sap-cloud-sdk/connectivity` | Resolves destinations from BTP Destination service      |
| `@sap-cloud-sdk/http-client`  | Executes HTTP requests through the resolved destination |
| `@sap-cloud-sdk/resilience`   | Request timeout of CAP remote services                  |

---

## 2. BTP Cockpit — Create a Destination

In your BTP subaccount under **Connectivity → Destinations**, create a new destination:

| Field          | Value                                                                     |
| -------------- | ------------------------------------------------------------------------- |
| Name           | `MY_DESTINATION` (used in code)                                           |
| Type           | `HTTP`                                                                    |
| URL            | Target API base URL                                                       |
| Proxy Type     | `Internet` (or `OnPremise` for Cloud Connector)                           |
| Authentication | e.g. `NoAuthentication`, `BasicAuthentication`, `OAuth2ClientCredentials` |

---

## 3. MTA Configuration (`mta.yaml`)

Already done in the template: the resource `cap-ts-template-destination` (service `destination`, plan `lite`) exists and is bound to `cap-ts-template-srv`.

> If you also need to reach **on-premise systems via Cloud Connector**, add the Connectivity service the same way:
>
> ```yaml
> resources:
>   - name: cap-ts-template-connectivity
>     type: org.cloudfoundry.managed-service
>     parameters:
>       service: connectivity
>       service-plan: lite
> ```
>
> And add `- name: cap-ts-template-connectivity` to `cap-ts-template-srv.requires`.

---

## 4. Local Development

Two options depending on whether you need to reach a real BTP service or just test locally.

---

### Option 1 — `cds bind` + Hybrid Profile (SAP recommended)

This is the official SAP approach. CAP pulls service credentials directly from Cloud Foundry at runtime — **no credentials are stored on disk**.

#### Step 1 — CF login

```bash
cf login -a https://api.cf.<region>.hana.ondemand.com -o <org> -s <space>
```

#### Step 2 — Bind the Destination service

Bind all services of the deployed app at once:

```bash
cds bind -a cap-ts-template-srv
```

Or bind only the Destination service:

```bash
cds bind -2 cap-ts-template-destination
```

CAP writes a `.cdsrc-private.json` (already gitignored) with the binding metadata:

```json
{
  "requires": {
    "[hybrid]": {
      "destination": {
        "binding": {
          "type": "cf",
          "apiEndpoint": "https://api.cf.eu10.hana.ondemand.com",
          "org": "your-org",
          "space": "your-space",
          "instance": "cap-ts-template-destination",
          "key": "cap-ts-template-destination-key",
          "resolved": false
        }
      }
    }
  }
}
```

#### Step 3 — Start locally with BTP bindings

```bash
cds watch --profile hybrid
```

CAP runs locally but resolves credentials from CF on demand. The actual destination (URL, auth) is still read from BTP Cockpit → Connectivity → Destinations.

> **Prerequisite:** The `cap-ts-template-destination` service instance must already exist in CF.
> It is created automatically on first `cf deploy`, or manually via:
> BTP Cockpit → **Services → Service Marketplace** → `Destination` → Plan `lite` → Create.

---

### Option 2 — `default-env.json` (manual fallback)

Use this only when no CF access is available (e.g. fully offline, CI without CF login).
Credentials are stored in plain text — do not commit this file.

**Variant A — Local URL mock (no BTP connection at all)**

```json
{
  "destinations": [
    {
      "name": "MY_DESTINATION",
      "url": "http://localhost:31300",
      "Authentication": "NoAuthentication"
    }
  ]
}
```

**Variant B — Real BTP Destination service via credentials**

The credentials come from a Service Key of the `cap-ts-template-destination` instance:

1. BTP Cockpit → **Services → Instances** → `cap-ts-template-destination`
2. **Service Keys** → Create (any name, no extra parameters)
3. Copy `clientid`, `clientsecret`, `uri`, `url` from the generated key

```json
{
  "VCAP_SERVICES": {
    "destination": [
      {
        "name": "cap-ts-template-destination",
        "label": "destination",
        "tags": ["destination"],
        "credentials": {
          "uri": "https://destination-configuration.cfapps.eu10.hana.ondemand.com",
          "clientid": "<clientid>",
          "clientsecret": "<clientsecret>",
          "url": "https://<subaccount>.authentication.eu10.hana.ondemand.com"
        }
      }
    ]
  }
}
```

> The credentials give access to the _Destination service itself_. The actual target destination (name, URL, auth) is still configured in **BTP Cockpit → Connectivity → Destinations**.

---

### Comparison

|                     | `cds bind` (Option 1)        | `default-env.json` (Option 2) |
| ------------------- | ---------------------------- | ----------------------------- |
| Credentials on disk | No                           | Yes                           |
| CF login required   | Yes                          | No                            |
| SAP recommended     | **Yes**                      | Fallback only                 |
| Start command       | `cds watch --profile hybrid` | `cds watch`                   |

---

## 5. Using a Destination in CAP

Use a CAP remote service ([CAP service integration](https://cap.cloud.sap/docs/guides/integration/calesi)) instead of calling the HTTP client yourself. Name the destination in the configuration, not in the code (`package.json` or `.cdsrc.json`):

```json
"cds": {
  "requires": {
    "notifications": {
      "kind": "rest",
      "credentials": { "destination": "MY_DESTINATION", "path": "/api", "requestTimeout": 30000 }
    }
  }
}
```

`path` is appended to the URL of the destination. `requestTimeout` defaults to 60 seconds. Authentication follows the destination configuration.

### Side effects: call after the commit

Do not await the call inside `on` or `after` ([architecture.md](architecture.md#side-effects-in-handlers)):

```ts
this.after('CREATE', Items, (item, req) => {
  req.on('succeeded', async () => {
    try {
      const remote = await cds.connect.to('notifications');
      await remote.send({ method: 'POST', path: '/events', data: { id: item?.ID } });
    } catch (error) {
      // Message only: an HTTP error object can contain the Authorization header.
      cds.log('notifications').error('Call failed:', (error as Error).message);
    }
  });
});
```

This call is lost if the process stops. If it must not get lost, queue it with CAP's [event queues](https://cap.cloud.sap/docs/guides/events/event-queues).

### Rules

- Never log the error object of an HTTP client, only its message and status.
- Do not return the remote error text to the browser. Reject with your own message key.
- Test locally with a mock destination (option 2 above) or `cds watch --profile hybrid`.

---

## 6. Authentication Types

| Destination Auth Type     | Cloud SDK behavior                                   |
| ------------------------- | ---------------------------------------------------- |
| `NoAuthentication`        | Plain HTTP, no token                                 |
| `BasicAuthentication`     | Adds `Authorization: Basic ...` header automatically |
| `OAuth2ClientCredentials` | Fetches and caches OAuth token automatically         |
| `OAuth2UserTokenExchange` | Exchanges current user token (requires IAS/XSUAA)    |

For this project (IAS, no XSUAA): use `NoAuthentication` or `BasicAuthentication` for external APIs. `OAuth2ClientCredentials` works with any compliant token endpoint.

---

## 7. Checklist

- [ ] The three `@sap-cloud-sdk` packages installed
- [ ] Destination created in BTP Cockpit (Connectivity → Destinations)
- [ ] Local dev: `cds bind -a cap-ts-template-srv` + `cds watch --profile hybrid`
- [ ] Handler code uses `cds.connect.to`, outside the request transaction
