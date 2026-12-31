# interbox-workspace

[![npm version](https://img.shields.io/npm/v/@health-samurai/interbox?logo=npm)](https://www.npmjs.com/package/@health-samurai/interbox)
[![Docker version](https://img.shields.io/docker/v/healthsamurai/interbox?sort=semver&label=docker&logo=docker&logoColor=white)](https://hub.docker.com/r/healthsamurai/interbox)
[![Helm chart](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fhealthsamurai.github.io%2Fhelm-charts%2Findex.yaml&query=%24.entries.interbox%5B0%5D.version&label=helm&logo=helm&logoColor=white&color=0F1689)](https://github.com/HealthSamurai/helm-charts/tree/main/interbox)
[![CI](https://img.shields.io/github/actions/workflow/status/HealthSamurai/interbox-workspace/ci.yml?branch=main&logo=github&logoColor=white&label=CI)](https://github.com/HealthSamurai/interbox-workspace/actions/workflows/ci.yml)
[![Docs](https://img.shields.io/badge/docs-health--samurai.io-blue)](https://www.health-samurai.io/docs/interbox)

A workspace for [Interbox](https://www.health-samurai.io/interbox), an extensible
integration engine. A workspace holds the pipelines Interbox runs, written in
TypeScript. Fork this repo, adjust the pipelines for your own data, and deploy.

It comes with four pipelines:

- `hl7-to-aidbox` takes HL7v2 over MLLP and writes it to Aidbox as FHIR.
- `ccda-to-fhir` takes C-CDA documents on a webhook and writes them to Aidbox as FHIR.
- `fhir-to-aidbox` polls a FHIR server and copies Encounters, with what they
  reference, to Aidbox. It is an example and is off by default.
- `bundle-to-aidbox` takes FHIR transaction Bundles on a webhook and writes each to
  Aidbox in one transaction. It is an example and is off by default.

## Quick start

```bash
cp .env.example .env
docker compose up
```

Open <http://localhost:3001> for the dashboard. Interbox and Aidbox each need a
license. Paste them into `INTERBOX_LICENSE` and `AIDBOX_LICENSE` in `.env`, or
leave both blank and activate them from the dashboard with your Health Samurai
account. Until Interbox has its license, the dashboard shows an activation screen
and the pipelines stay paused.

Then send HL7v2 over MLLP to `localhost:2575` and watch the messages flow through
to Aidbox.

## Send test traffic

If you have no real upstream to point at it yet, the bundled traffic generator
sends synthetic traffic from several independent sources at once: HL7v2 over
MLLP (ADT, ORU, SIU, MDM, RDE and RAS), and C-CDA documents POSTed to the
`ccda-to-fhir` webhook. Each source has its own pace, identity and MRN pool,
which exercises routing and per-source error handling. With the stack up:

```bash
bun run traffic-generator
```

That installs the traffic generator and opens its UI on <http://localhost:4003>,
already pointed at the MLLP and webhook ports compose publishes. Click
**Start all** and watch messages land in the dashboard. The sources it starts with
send HL7v2; add one of type **HIE** to send C-CDA.

[`utils/traffic-generator/`](utils/traffic-generator/) covers targets, source
types, fault injection and the generator CLI. It is a self-contained package with
its own dependencies, kept out of the root install so it costs you nothing if you
never use it.

## Convert C-CDA documents

`src/pipelines/ccda-to-fhir/index.ts` takes a C-CDA document on a webhook and
writes it to Aidbox as FHIR resources, with the content the Aidbox C-CDA module
gives the same document. With the stack up:

```bash
curl -X POST -H 'Content-Type: application/xml' -H 'x-interbox-secret: secret' --data-binary @document.xml http://localhost:3002/ccda-to-fhir
```

`secret` is the dev stack's `CCDA_WEBHOOK_SECRET`, and the webhook answers `401`
to a request without it. Every deployment needs this variable. Where it is unset,
the `ccda-to-fhir` pipeline does not run.

The mappings are TypeScript, in `src/mappers/ccda-to-fhir/`. `rules/rules.ts` says
which element of a document goes to which field of which resource, one line a
field, and `rules/engine.ts` applies them. `VALID_FHIR` in the pipeline repairs
what would not be valid FHIR R4, and each unit counts the repairs made to it by
kind. A resource is stored under `<document hash>-<id>`, so the same document sent
twice updates the same resources.

## Poll a FHIR server

`src/pipelines/fhir-to-aidbox/index.ts` is an example that copies Encounters from
a FHIR server to Aidbox, with the patients, practitioners, organizations and
locations they reference. Its `_include` brings most of them with the Encounters,
and `readReferences` reads the rest by id. A reference to any other type, such as
a Condition, is not followed, and Aidbox refuses the Encounter that holds it, as
below. Every minute it asks the server what is new or changed. It only reads from
the server.

It is off by default. To turn it on:

1. Set `EHR_FHIR_URL`, `EHR_USER` and `EHR_PASSWORD` in `.env`. To try it without
   an EHR, start an empty test server and use `http://ehr:8080/fhir` with any
   user and password. It keeps its data in memory only. `interbox-workspace` here
   is the name of this folder:

   ```bash
   docker run -d --name ehr --network interbox-workspace_default -p 8090:8080 hapiproject/hapi:latest
   ```

2. Run `docker compose up -d`, so the services get the variables.
3. Uncomment the import in `src/pipelines/index.ts`. In this order, because with
   one of the variables empty no pipeline of the workspace loads.

`src/systems/ehr.ts` says how to sign in. It uses a user and a password; for an
EHR that wants OAuth, change `auth` to `client-secret` or `jwt-assertion` and
`tokenUrl` to its token endpoint, as **Systems** in the
[docs](https://www.health-samurai.io/docs/interbox) shows.

`fhirSource` in `src/sources/fhir.ts` takes the searches to poll, written as the
server takes them, without its base URL:

```ts
fhirSource({
  system: ehr,
  searches: [
    "Encounter?status=finished&_include=Encounter:subject&_include:iterate=Patient:organization",
    "Observation?category=laboratory&_lastUpdated=ge2026-12-01T00:00:00Z",
  ],
  readReferences: ["Practitioner", "Location"],
  pollIntervalMs: 60_000,
})
```

Any parameter the server knows can be in a search. The source treats these in its
own way:

| Parameter | What to do with it |
| --- | --- |
| `_include`, `_include:iterate` | name the references to bring along; what no `_include` names is copied only if `readReferences` lists its type |
| `_lastUpdated=ge…` | where to start; without it the first poll reads everything |
| `_count` | resources per request, 100 when left out |
| `_sort` | leave it out; the source sorts by `_lastUpdated` to know where to go on from |

`readReferences` lists the types to read by id when a page references a resource
it does not hold. Left out, nothing is read by id. `pollIntervalMs` says how often
it asks (30 s when left out), and `overlapMs` how far behind the newest resource
each poll starts (2 min).

What to expect from it:

- A page of resources and the place to go on from are stored in one transaction.
  After a crash or a failed poll it goes on from the last page stored, and a
  version already stored is not stored again.
- A server can show a resource some time after its `lastUpdated`, so each poll
  reads the last `overlapMs` again. A resource that appears even later is missed.
- A search you edit is read from its start again. What is already stored is not
  stored again.
- A change to a resource that only an `_include` brings arrives with the next new
  or changed resource that references it. To get it sooner, give its type a
  search too. A resource that `_revinclude` brings is missed in the same way.
- With `readReferences`, a resource of a type it lists that a page references and
  does not hold is read from the server by id, and stored with the page. So is
  what that resource references in turn, if `readReferences` lists its type too. A
  resource stored before is not read again, and an `_include` saves the request.
  Only a reference written as `Type/id` is followed, not a `#contained` one, an
  absolute URL, a conditional reference or an identifier. The first poll of a
  server can copy many more resources than the searches find, so list only the
  types you need.
- The source does not ask Aidbox what it holds. A resource Aidbox already has, but
  this source has not stored, is read and written once more, as after taking over
  from another reader.
- Aidbox refuses a resource while it does not have what the resource references:
  a resource that neither an `_include` nor `readReferences` brings, one the server
  does not have, or one it refuses for good, as it does a type the token's scopes
  leave out. `limitMissingReferences` in
  `src/senders/limit-missing-references.ts` lets the sender try `maxRetries` times,
  30 seconds apart: about 5 minutes for 10. Then the unit ends at `error` with the
  name of what is missing. Once Aidbox has it, retry the unit in the dashboard.
  Other failed tries count toward the same limit.
- A search that fails does not stop the ones after it, but it is an error of the
  whole poll. The log names the search, and while it keeps failing the pause
  between polls can be up to a minute. With `readReferences`, a page whose
  references the server cannot give for now fails its search the same way, and the
  next poll reads it again.
- A server that ignores `_sort` leaves it out of its `self` link, as FHIR asks. The
  source then reads such a search to its end before it saves the place, and the
  next poll starts from when this one did, by the engine's clock. If that clock is
  ahead of the server's by more than `overlapMs`, updates are missed. A server
  whose `self` link lists a `_sort` it ignored can make the source miss resources.
- A resource keeps the id it has on the source server. Two servers that both have
  a `Patient/1` overwrite each other's in one Aidbox, so give each its own.
- It does not see deletions.
- Some EHRs refuse a search without a patient. Write one search per patient, or a
  source of your own.

For an API that is not FHIR, or an EHR like that, write the source on `pollSource`
in `src/sources/poll.ts`. You give it a `read` that yields pages, and it stores
each page with its cursor. Compared with a source written with `defineSource`
alone, as **Writing your own source** in the
[docs](https://www.health-samurai.io/docs/interbox) shows, it stores a whole page
and its cursor in one transaction, and with `identity` it does not store a version
of an item again:

```ts
pollSource<Result, string>({
  type: "lab-feed",
  async *read(token = "", signal) {
    for (let more = true; more; ) {
      const res = await fetch(`https://lab.example.com/results?after=${encodeURIComponent(token)}`, { signal });
      if (!res.ok) throw new Error(`the lab answered ${res.status}`);
      const page = (await res.json()) as { results: Result[]; next: string; more: boolean };
      ({ next: token, more } = page);
      yield { items: page.results, cursor: token };
    }
  },
});
```

## Write FHIR Bundles in one transaction

`src/pipelines/bundle-to-aidbox/index.ts` is an example that takes FHIR Bundles of
type `transaction` on a webhook and sends each to Aidbox as one transaction, so
Aidbox stores all of a Bundle or none of it. The `aidbox()` sender of the other
pipelines sends resources one by one: when Aidbox refuses one, the rest of the
message is stored without it. This example has a sender of its own instead,
`aidboxTransactions` in `src/senders/aidbox-transactions.ts`.

It is off by default. To turn it on, uncomment its import in
`src/pipelines/index.ts`. With the stack up, send it a sample:

```bash
curl -X POST -H 'Content-Type: application/fhir+json' -H 'x-interbox-secret: secret' --data-binary @src/pipelines/bundle-to-aidbox/samples/put.json http://localhost:3002/bundle-to-aidbox
```

`secret` is the dev stack's `BUNDLE_WEBHOOK_SECRET`. A deployment that turns the
example on needs this variable. The samples are in
`src/pipelines/bundle-to-aidbox/samples/`:

| Sample | What it shows |
| --- | --- |
| `put.json` | `PUT` entries with ids of the sending system, which reference each other by `Type/id` |
| `post.json` | `POST` entries without ids, which reference each other by `fullUrl`; the Patient is created only when no patient has its identifier (`ifNoneExist`) |
| `invalid.json` | one invalid Observation: nothing is stored, and the unit ends at `error` with what Aidbox said about it |

The webhook answers `200` once the message is stored as it came, before anything
checks it. So a message that is not a transaction Bundle ends at `error` in the
dashboard, and the sending system does not hear of it.

### Sending a Bundle again

When Aidbox stores a Bundle and its answer is lost, Interbox sends the Bundle
again. That must not create anything twice, so `transactionOf` in `bundle.ts`
checks each entry:

| Entry | What is sent |
| --- | --- |
| `PUT`, `DELETE`, and `POST` with `ifNoneExist` | the entry as it is |
| `POST` without `ifNoneExist` | a `PUT` with the id `<message hash>-<entry number>` |
| `PATCH`, `GET`, or a `POST` of an operation | nothing: the unit ends at `error` |
| any entry with `ifMatch` or `ifNoneMatch` | nothing: the unit ends at `error`, because the condition no longer holds once the Bundle is stored |

The same message sent twice, to the byte, writes the same resources. An id that a
`POST` entry carries is not used, as FHIR says, so other entries must reference it
by its `fullUrl`, a `urn:uuid:`. A sending system that sends a changed resource
again as a plain `POST` creates a second one; it should use `PUT` or `ifNoneExist`.

### The order of Bundles

Bundles with one key go out one at a time, in the order they came, and up to 8
with different keys at once. The key is the patient: the Bundle's Patient entry,
or else the first patient its resources reference. Know its limits:

- A Bundle with several patients is ordered by one of them only.
- One patient must be named the same way in every Bundle. `Patient/1` and
  `Patient?identifier=…` are two keys, and so are two Bundles that each create
  their patient with a plain `POST`.
- Resources that several patients share, such as an Organization, have no order.
  If their versions differ, an older one can be written last.
- A Retry in the dashboard sends the Bundle as it was. Retry an old Bundle after a
  newer one was sent, and the old values overwrite the new ones. No key prevents
  this.
- When Aidbox does not answer in 30 seconds, the sender sends the Bundle again, but
  Aidbox can still be working on the first request. If that one ends after a newer
  Bundle was stored, the old values overwrite the new ones. This is unlikely, and
  no key prevents it either.

To keep one order across all Bundles, give them one key in the pipeline:
`.withMeta(() => ({ key: "all" }))`. Then they go out one at a time, which is
slower, and while one is tried again, all the others wait behind it.

### When Aidbox does not take a Bundle

| What happened | What the sender does |
| --- | --- |
| Aidbox refuses the Bundle: an invalid resource, a reference to what it does not have, no access | ends the unit at `error` with Aidbox's message, and goes on with the next Bundle |
| Aidbox is down | waits without a limit, trying every 30 seconds |
| Aidbox is up but fails or does not answer in 30 seconds | tries 10 times, 30 seconds apart, then ends the unit at `error` |
| The Bundle lost to another transaction at the same time | sends it again at once, alone; if it loses again, counts it as one of the 10 tries |

Bundles with `ifNoneExist` lose to each other often, even when they share nothing,
because Aidbox runs them with stricter isolation. They are delivered all the same,
only slower.

What `aidbox()` does and this sender does not:

- It does not skip a resource Aidbox already has. Every Bundle is sent whole.
- It does not guard versions or apply write policies.
- It does not wait for a missing reference. The Bundle must hold what it
  references, or Aidbox must have it already.

## Edit pipelines from the dashboard

The dashboard's **Repository** screen browses this checkout, and it can edit it
too. A save goes straight into the directory compose mounts. The workspace service
publishes it within `INTERBOX_WORKSPACE_POLL_MS` (2 seconds in compose), and the
engine loads the new build without a restart.

`INTERBOX_WORKSPACE_ACCESS=apply` in `.env` turns editing on, and `.env.example`
already sets it, so the quick start is all it takes. Without the `.env` the
access falls back to `read`, which only browses, and the editor does not appear.

Know what `apply` grants before you run this stack somewhere shared. The
dashboard has a login of its own, but compose turns it off and publishes port
3001 on every interface, so anyone who can open the dashboard can change the code
the engine runs. To turn the login on, set `INTERBOX_AUTH_ENABLED=true` and an
`INTERBOX_AUTH_ADMIN_PASSWORD` in `.env`, as `.env.example` shows.

Edits live in your browser until you press **Save**, and committing what you
saved stays yours to do, in your own git. A deployment works the other way round.
Its workspace service owns a clone, so the dashboard commits and pushes a branch
instead. **The workspace** in the [docs](https://www.health-samurai.io/docs/interbox)
covers both, and what each access level allows.

## Deploy on Kubernetes

The Interbox Helm chart lives in
[HealthSamurai/helm-charts](https://github.com/HealthSamurai/helm-charts/tree/main/interbox)
and is published as the `healthsamurai` chart repository:

```bash
helm repo add healthsamurai https://healthsamurai.github.io/helm-charts
```

[`k8s/`](k8s/) has two deployments built on it, with the dashboard behind an
internal ingress, TLS and a single sign-on gate:

- [`k8s/k3d/`](k8s/k3d/) runs on [k3d](https://k3d.io) on your own machine with one
  command. It stands up the whole stack, with ingress-nginx, cert-manager,
  oauth2-proxy and Dex, so you can see it work before you move to a real cluster.
- [`k8s/aks/`](k8s/aks/) holds production templates for AKS: an internal load
  balancer, cert-manager with DNS-01 or an internal CA, Entra ID sign-in and
  managed Postgres.

**Securing dashboard access** in the
[docs](https://www.health-samurai.io/docs/interbox) covers the dashboard's own
login and single sign-on.

## Configure the dashboard assistant

The dashboard's assistant is a Claude Code agent that runs in the `assistant`
container, beside the workspace service. It needs engine 2.9.0 or later in
`INTERBOX_VERSION`. The agent can read that container's environment, so Compose
gives it only the Claude credentials from `.env`, and none of the database,
Aidbox or license settings. The assistant is optional. With all three settings
below cleared, the dashboard still works, and the assistant shows a "no
credentials" banner instead of answering.

| Path | Set in `.env` | Billing |
| --- | --- | --- |
| **Reuse host login** (default, Linux and Windows) | `CLAUDE_CONFIG_DIR=${HOME}/.claude`, which bind-mounts your existing login into the container | Your existing session |
| **Subscription token** (any OS) | `CLAUDE_CODE_OAUTH_TOKEN`, from `claude setup-token` on the host; on macOS, `./scripts/setup-claude-mac.sh` runs it for you | Claude Pro or Max subscription |
| **API key** | `ANTHROPIC_API_KEY=sk-ant-…` | Pay per token |

- `.env.example` ships with the host login path on, so a fresh copy works on a
  host that already has Claude Code, with no edit to `docker-compose.yaml`.
- That mount hands the container the whole config directory: your Claude
  settings, your session transcripts under `projects/`, and any MCP OAuth tokens
  the login file carries. Comment `CLAUDE_CONFIG_DIR` out to expose nothing. The
  mount then falls back to an empty managed volume, and you use a token or an API
  key instead.
- A token or an API key outranks the mounted login, so a leftover
  `CLAUDE_CODE_OAUTH_TOKEN` silently wins over your host session.
- macOS keeps Claude Code credentials in the Keychain, not in a file, so the host
  login path can't work there. Use the subscription token, which
  `./scripts/setup-claude-mac.sh` mints. The script needs the Claude Code CLI and a
  Pro or Max plan.

## Author pipelines

The engine has no built-in topology. It loads the pipelines declared here into
its own runtime, and loads them again when they change, without a restart.

Pipelines are written against [`@health-samurai/interbox`](https://www.npmjs.com/package/@health-samurai/interbox).
A pipeline is a chain: one source, any number of steps, one store, any number
of steps, one sender. Every part is referenced by value, so each step's input
is type-checked against the previous step's output. Secrets and deployment
values are referenced with `env()` and resolved from the engine's environment,
so definitions stay portable and hold no secrets.

The `hl7-to-aidbox` pipeline, in `src/pipelines/hl7-to-aidbox/index.ts`:

```ts
pipeline("hl7-to-aidbox")
  .source(mllpSource({ host: env("MLLP_HOST"), port: env("MLLP_PORT") }))
  .step((raws) => raws.withSearchText((raw) => raw))
  .store(postgresStore({ codec: "text" }), {
    index: { message_type: "btree", event_type: "btree", patient_id: "btree" },
    search: "trgm",
  })
  .step(hl7v2Parser())
  .step(v2ToFhir)
  .step(fhirItems())
  .step(skipUnchanged())
  .sender(
    aidbox({
      url: env("AIDBOX_URL"),
      auth: { kind: "basic", user: env("AIDBOX_CLIENT_ID", "root"), password: env("AIDBOX_CLIENT_SECRET") },
    }),
  );
```

The store keeps each MLLP message as raw text, and only then does the source
answer `AA`, so a Retry after a parser fix parses the original again. After
the store, `hl7v2Parser()` parses the message, `v2ToFhir` maps it to FHIR
resources, `fhirItems()` keys each one for Aidbox, and `skipUnchanged()` drops a
resource identical to the version already queued or delivered. `v2ToFhir` is
the mapping step in `src/mappers/v2-to-fhir/`. It routes each message to its
converter and adds one `Provenance` per message, targeting everything the
message produced.

`src/index.ts` imports every pipeline module for its registration side effect,
and re-exports the two registries the engine reads back. `SystemRegistry` holds
the external APIs declared with `defineSystem`, and `ChainRegistry` the
pipelines:

```ts
import "./pipelines";
export { SystemRegistry } from "@health-samurai/interbox";
export { ChainRegistry } from "@health-samurai/interbox/chain";
```

See **Pipelines** and **Steps, store and senders** in the
[docs](https://www.health-samurai.io/docs/interbox) for the methods a step can
use and what each part of the chain does.

## How the engine loads it

The engine does not build this repository itself. The workspace service, the
same image started with the `workspace` command, holds the workspace, bundles
`src/index.ts` into one self-contained build, checks it and publishes it to
PostgreSQL. Every engine replica runs the current build and switches to each new
one without a restart. In `docker-compose.yaml` that is the `workspace` service,
with this checkout mounted at `/workspace`.

`INTERBOX_WORKSPACE_GIT_URL` says where the workspace is, and
`INTERBOX_WORKSPACE_MODE` how the workspace service holds it. The URL scheme
only picks the default mode:

- `clone` is the default for a `git@`, `https://` or `ssh://` URL, and what a
  deployment runs. The workspace service clones `INTERBOX_WORKSPACE_GIT_REF`
  (`main` by default), installs its dependencies and owns that copy, so it may
  fetch, check out and reset it. For a private repository,
  `INTERBOX_WORKSPACE_GIT_KEY` holds a token for `https://` or an SSH private key
  for `git@` and `ssh://`.
- `worktree` is the default for a `file://` URL or a plain path, and what
  `docker-compose.yaml` sets. The workspace service builds the directory as it
  stands, uncommitted edits included, and never checks anything out or resets
  anything.

It looks for changes every `INTERBOX_WORKSPACE_POLL_MS` (30 seconds by default,
2 seconds in `docker-compose.yaml`). In `clone` mode, **Sync now** on the
dashboard's Repository screen checks at once. A build that fails a check of the
whole workspace is never published, so the replicas keep the build they run and
the Repository screen shows the error. A pipeline that fails only its own checks
is parked, and the rest of the build is published. **The workspace** in the
[docs](https://www.health-samurai.io/docs/interbox) covers the rest, such as
pinning a commit and what holds an update back.

## Develop

Working on this workspace locally needs [Bun](https://bun.sh) 1.4 or newer.
Older Bun cannot read `bun.lock`: `bun install` ignores it, resolves every
dependency again and rewrites it, and `bun install --frozen-lockfile`, as CI
runs it, fails.

```bash
bun install
bun run typecheck
bun test
```

Tests live in `test/`. `bunfig.toml` scopes `bun test` to that directory, so a
test file placed next to the code it covers will not run.
The bundled traffic generator under `utils/` is a separate package with its own
dependencies and its own suite; see its README.

`bun run e2e` checks the pipeline end to end against a running stack: it sends
an ADT^A01 and an ORU^R01 over MLLP, expects `AA` for each, and waits for the
Patient and the glucose Observation to appear in Aidbox. It needs the stack
from `docker compose up` with both licenses activated, since the pipeline stays
paused until then. It reaches MLLP at `localhost:2575`, Aidbox at
`http://localhost:8080` as `AIDBOX_CLIENT_ID` / `AIDBOX_CLIENT_SECRET`, and the
dashboard API at `INTERBOX_PUBLIC_URL`. Only those Aidbox credentials and
`INTERBOX_PUBLIC_URL` are read from `.env`, like the stack's own settings.
`E2E_MLLP_HOST`, `E2E_MLLP_PORT` and `E2E_AIDBOX_URL` point it elsewhere, and
`E2E_TIMEOUT_MS` (90 seconds by default) is how long each check waits for its
result.

`bun run e2e:bundles` does the same for the
[`bundle-to-aidbox`](#write-fhir-bundles-in-one-transaction) example, once it is on.
It posts to `http://localhost:3002`, or `E2E_WEBHOOK_URL`, and stops the stack's
Aidbox for about half a minute to check that a Bundle sent meanwhile arrives.

`bun run fhir-contract` checks the `fhirSource` tests' in-memory FHIR server against
HAPI at `FHIR_CONTRACT_HAPI_URL` and Aidbox at `FHIR_CONTRACT_AIDBOX_URL`, and skips
a server without a URL. Locally these are `http://localhost:8090/fhir`
([Poll a FHIR server](#poll-a-fhir-server)) and `http://localhost:8080/fhir`, signed
in as `AIDBOX_CLIENT_ID` / `AIDBOX_CLIENT_SECRET`.

## Track upstream releases

In a copy of this repo, a daily job keeps one PR open from the `upstream-sync`
branch that brings `main` up to the latest upstream release. Set the variable
`INTERBOX_UPSTREAM_SYNC=off` to stop it. When the PR includes a release with
breaking changes, it is labelled `breaking-change` and lists the upgrade notes
in its description.

A release that changes CI definitions for the job's own platform, such as
`.github/workflows/` on GitHub or `azure-pipelines/` on Azure, is never pushed
by the job. On GitHub the job opens an issue instead, and on Azure the run
fails. Both give you the command to run locally once you have looked at those
changes. The jobs run the CLI version pinned in `bun.lock`, so that version only
changes when you merge a sync PR.

A copy made before these files existed needs one sync from a local checkout,
with the latest `@health-samurai/interbox` release as `<version>`:

```bash
bunx @health-samurai/interbox@<version> workspace sync
```

It pushes `upstream-sync` with your own git credentials and prints the PR link
and description. On Azure, delete that branch once its PR completes, because
the pipeline can only rebuild a branch it created.

### GitHub

[`.github/workflows/upstream-sync.yml`](.github/workflows/upstream-sync.yml) needs:

- *Allow GitHub Actions to create and approve pull requests* turned on under
  *Settings → Actions → General*. If it's greyed out, an organization owner has
  to allow it in the organization settings first.
- A ruleset on the default branch and on the branch the engine deploys from
  (`INTERBOX_WORKSPACE_GIT_REF`). It should require a pull request with at
  least one approval and *Require approval of the most recent reviewable push*,
  require the `test` and `traffic-generator` checks, block force pushes and deletion,
  and give GitHub Actions no bypass.

The PR opens as a draft, and CI starts when you mark it ready for review.
GitHub doesn't count checks from runs that the workflow token starts, so this
is the run your required checks wait for. When the job pushes a newer release
to the branch, the PR goes back to draft. In a repo without draft PRs it opens
ready instead; close and reopen it to start CI.

Optional repository variables: `INTERBOX_UPSTREAM_SYNC=off` turns the job off,
and `INTERBOX_UPSTREAM_URL` points it at another upstream.

### Azure DevOps

[`azure-pipelines/`](azure-pipelines/) needs:

- On the repo, **Create branch** and **Contribute to pull requests** for
  `<Project> Build Service (<org>)`, and nothing more. Whoever creates a branch
  gets Contribute and Force push on it, which covers the sync branch.
- *Limit job authorization scope to current project for non-release pipelines*,
  *Protect access to repositories in YAML pipelines* and *Limit variables that
  can be set at queue time* turned on under *Project settings → Pipelines →
  Settings*.
- Both pipelines, created from a checkout of `main`:

  ```bash
  az pipelines create --name ci --yml-path azure-pipelines/ci.yml
  az pipelines create --name upstream-sync --yml-path azure-pipelines/upstream-sync.yml
  ```

- Branch policies on `main`: `ci` as build validation, at least one reviewer,
  requestors can't approve their own changes, the most recent pusher can't
  approve, and votes reset on new pushes.

Here a release with breaking changes opens as a draft PR.

The same two variables work as pipeline variables. Define them as not settable
at queue time.
