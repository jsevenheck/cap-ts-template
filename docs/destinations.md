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
npm add @sap-cloud-sdk/connectivity @sap-cloud-sdk/http-client
```

| Package                       | Purpose                                                 |
| ----------------------------- | ------------------------------------------------------- |
| `@sap-cloud-sdk/connectivity` | Resolves destinations from BTP Destination service      |
| `@sap-cloud-sdk/http-client`  | Executes HTTP requests through the resolved destination |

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

### Add the Destination service as a resource

```yaml
resources:
  - name: cap-template-destination
    type: org.cloudfoundry.managed-service
    parameters:
      service: destination
      service-plan: lite
```

### Bind it to the CAP backend module

```yaml
modules:
  - name: cap-template-srv
    requires:
      - name: cap-template-db
      - name: cap-template-ias
        ...
      - name: cap-template-destination   # add this
```

> If you also need to reach **on-premise systems via Cloud Connector**, add the Connectivity service the same way:
>
> ```yaml
> resources:
>   - name: cap-template-connectivity
>     type: org.cloudfoundry.managed-service
>     parameters:
>       service: connectivity
>       service-plan: lite
> ```
>
> And add `- name: cap-template-connectivity` to `cap-template-srv.requires`.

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
cds bind -a cap-template-srv
```

Or bind only the Destination service:

```bash
cds bind -2 cap-template-destination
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
          "instance": "cap-template-destination",
          "key": "cap-template-destination-key",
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

> **Prerequisite:** The `cap-template-destination` service instance must already exist in CF.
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
      "name": "LoggingTool",
      "url": "http://localhost:31300",
      "Authentication": "NoAuthentication"
    }
  ]
}
```

**Variant B — Real BTP Destination service via credentials**

The credentials come from a Service Key of the `cap-template-destination` instance:

1. BTP Cockpit → **Services → Instances** → `cap-template-destination`
2. **Service Keys** → Create (any name, no extra parameters)
3. Copy `clientid`, `clientsecret`, `uri`, `url` from the generated key

```json
{
  "VCAP_SERVICES": {
    "destination": [
      {
        "name": "cap-template-destination",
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

## 5. Using a Destination in a CAP Handler

### URL composition

The destination in BTP Cockpit holds the **base URL**. The `url` in your code is the **relative path** appended to it:

```
BTP Destination URL:  https://api.example.com/odata/v2
Code url:             /EmpJob
Result:               https://api.example.com/odata/v2/EmpJob
```

So for a SuccessFactors OData API you would configure `https://<tenant>.successfactors.com/odata/v2` in the destination and only write `/EmpJob`, `/PerPerson` etc. in the code.

### Example

```js
const { getDestination } = require('@sap-cloud-sdk/connectivity');
const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');

class TemplateService extends cds.ApplicationService {
  async init() {
    this.on('someAction', this.callExternalApi);
    await super.init();
  }

  async callExternalApi(req) {
    // Only the destination name is in the code.
    // Auth (OAuth token, Basic, etc.) is handled automatically
    // based on what is configured in BTP Cockpit → Connectivity → Destinations.
    const destination = await getDestination({ destinationName: 'MY_DESTINATION' });

    try {
      // BTP Destination URL: https://api.example.com/odata/v2
      // Resulting request:   POST https://api.example.com/odata/v2/EmpJob
      const response = await executeHttpRequest(destination, {
        method: 'POST',
        url: '/EmpJob',
        data: { key: 'value' },
      });
      return response.data;
    } catch (err) {
      req.error(502, `External API call failed: ${err.message}`);
    }
  }
}
```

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

- [ ] `@sap-cloud-sdk/connectivity` and `@sap-cloud-sdk/http-client` installed
- [ ] Destination created in BTP Cockpit (Connectivity → Destinations)
- [ ] `cap-template-destination` resource added to `mta.yaml`
- [ ] `cap-template-destination` bound to `cap-template-srv` in `mta.yaml`
- [ ] Local dev: `cds bind -a cap-template-srv` + `cds watch --profile hybrid`
- [ ] Handler code uses `getDestination` + `executeHttpRequest`
