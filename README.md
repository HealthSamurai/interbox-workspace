# interbox-workspace

[![npm version](https://img.shields.io/npm/v/@health-samurai/interbox?logo=npm)](https://www.npmjs.com/package/@health-samurai/interbox)
[![Docker version](https://img.shields.io/docker/v/healthsamurai/interbox?sort=semver&label=docker&logo=docker&logoColor=white)](https://hub.docker.com/r/healthsamurai/interbox)
[![Helm chart](https://img.shields.io/badge/Helm-chart-0F1689?logo=helm&logoColor=white)](https://github.com/HealthSamurai/helm-charts/tree/main/interbox)
[![CI](https://img.shields.io/github/actions/workflow/status/HealthSamurai/interbox-workspace/ci.yml?branch=main&logo=github&logoColor=white&label=CI)](https://github.com/HealthSamurai/interbox-workspace/actions/workflows/ci.yml)
[![Docs](https://img.shields.io/badge/docs-health--samurai.io-blue)](https://www.health-samurai.io/docs/interbox)

Reference pipeline for [Interbox](https://www.health-samurai.io/interbox), an
extensible integration engine. Fork this repo, adjust the pipeline for your
own data, and deploy.

## Quick start

```bash
cp .env.example .env   # fill in the license — see that file for options
docker compose up
```

Open http://localhost:3001 for the dashboard. The image is **licensed**: the
pipeline stays paused until you set `INTERBOX_LICENSE` in `.env`, or activate
through the dashboard itself (portal OAuth) — until then you'll see an
activation screen there.

Send HL7v2 over MLLP to `localhost:2575` and watch messages flow through to
the FHIR server.

## Send test traffic

If you don't have a real upstream to point at it yet, the bundled traffic generator
generates synthetic traffic from several independent sources at once: HL7v2
over MLLP (ADT / ORU / SIU / MDM / RDE / RAS), and C-CDA documents POSTed to the
`ccda-to-fhir` webhook. Each source has its own pace, identity and MRN pool, so
routing and per-source error handling get exercised rather than a single
uniform stream. With the stack up:

```bash
bun run traffic-generator
```

That installs the traffic generator and opens its UI on http://localhost:4003, already
pointed at the MLLP and webhook ports compose publishes. Click **Start all** and
watch messages land in the dashboard. The sources it starts with send HL7v2;
add one of type **HIE** to send C-CDA.

See [`utils/traffic-generator/`](utils/traffic-generator/) for targets, source types,
fault injection, and the generator CLI. It's a self-contained package with its own
dependencies — deliberately outside the root install, so it costs you nothing if
you never use it.

## Convert C-CDA documents

`src/pipelines/ccda-to-fhir/index.ts` takes a C-CDA document on a webhook and
writes it to Aidbox as FHIR resources, with the content the Aidbox C-CDA module
gave the same document. With the stack up:

```bash
curl -X POST -H 'Content-Type: application/xml' -H 'x-interbox-secret: secret' --data-binary @document.xml http://localhost:3002/ccda-to-fhir
```

`secret` is the dev stack's `CCDA_WEBHOOK_SECRET`. The webhook answers `401` to a
request without it. Every deployment needs this variable: where it is unset, the
`ccda-to-fhir` pipeline does not run.

The mappings are TypeScript, in `src/mappers/ccda-to-fhir/`:
`rules/rules.ts` says which element of a document goes to which field of which
resource, one line a field, and `rules/engine.ts` applies them. `VALID_FHIR` in
the pipeline repairs what would not be valid FHIR R4, and each unit counts the
repairs made to it by kind. A resource is stored under `<document hash>-<id>`, so the
same document sent twice updates the same resources.

## Poll a FHIR server

`src/pipelines/fhir-to-aidbox/index.ts` is an example that copies Encounters from
a FHIR server to Aidbox, with everything they reference: patients, practitioners,
organizations, and what those reference in turn. Every minute it asks the server
what is new or changed. It only reads from the server.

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
  pollIntervalMs: 60_000,
})
```

Any parameter the server knows can be in a search. The source treats these in its
own way:

| Parameter | What to do with it |
| --- | --- |
| `_include`, `_include:iterate` | name the references to bring in the same request; what no `_include` names is read by id |
| `_lastUpdated=ge…` | where to start; without it the first poll reads everything |
| `_count` | resources per request, 100 when left out |
| `_sort` | leave it out: the source sorts by `_lastUpdated` to know where to go on from |

`pollIntervalMs` says how often it asks (30 s when left out), and `overlapMs` how
far behind the newest resource each poll starts (2 min).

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
- A resource that a page references and does not hold is read from the server by
  id, with what that resource references in turn, and stored with the page. A
  resource stored before is not read again, and an `_include` saves the request.
  Only a reference written as `Type/id` is followed, not a `#contained` one, an
  absolute URL, a conditional reference or an identifier. The first poll of a
  server can therefore copy many more resources than the searches find, such as
  the Conditions and ServiceRequests an Encounter references.
- The source does not ask Aidbox what it holds. A resource Aidbox already has, but
  this source has not stored, is read and written once more, as after taking over
  from another reader.
- Aidbox refuses a resource while it does not have what the resource references:
  a resource the server does not have, or refuses for good, as it does a type the
  token's scopes leave out. `limitMissingReferences` in
  `src/senders/limit-missing-references.ts` lets the sender try `maxRetries` times,
  30 seconds apart: about 5 minutes for 10. Then the unit ends at `error` with the
  name of what is missing. Once Aidbox has it, retry the unit in the dashboard.
  Other failed tries count toward the same limit.
- A search that fails does not stop the ones after it, but it is an error of the
  whole poll: the log names the search, and while it keeps failing the pause between
  polls can be up to a minute. A page whose references the server cannot give for
  now fails its search the same way, and the next poll reads it again.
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

## Edit pipelines from the dashboard

The dashboard's **Repository** tab browses this checkout. It can also edit it —
saving straight into the directory compose mounts, which the workspace service
publishes and the engine runs within a few seconds, so the loop is edit → save →
running.

`INTERBOX_WORKSPACE_ACCESS=apply` in `.env` is what turns that on, and
`.env.example` already sets it — so the Quick start above is all it takes. Skip
the `.env` and the engine falls back to `read` (browse only) and the editor does
not appear. Worth knowing what `apply` grants before you run this
somewhere shared: the dashboard has had a login of its own since 1.20, but
compose turns it off and publishes 3001 on every interface, so anyone who can
open it can change the code this engine runs. To turn the login on, set
`INTERBOX_AUTH_ENABLED=true` and an `INTERBOX_AUTH_ADMIN_PASSWORD` in `.env`;
`.env.example` shows how.

Edits live in your browser until you press **Save**, and committing what you
saved stays yours to do, in your own git. A deployment works the other way round:
the engine owns a clone, so the dashboard commits and pushes a branch instead —
see **The Workspace** in the
[docs](https://www.health-samurai.io/docs/interbox) for both, and for what each
access level allows.

## Deploy on Kubernetes

The dashboard has had a login of its own since 1.20; **Securing Dashboard
Access** in the [docs](https://www.health-samurai.io/docs/interbox) covers it.
For a cluster deployment with the dashboard properly secured — internal ingress,
TLS, and an SSO login gate in front of it — see [`k8s/`](k8s/):

- [`k8s/k3d/`](k8s/k3d/) — a **runnable, one-command** reference on
  [k3d](https://k3d.io) (local). Stands up the full secure stack (ingress-nginx +
  cert-manager + oauth2-proxy + Dex) so you can see it work before a real cluster.
- [`k8s/aks/`](k8s/aks/) — **production templates** for AKS (internal LB,
  cert-manager DNS-01 / internal CA, Entra ID SSO, managed Postgres).

The Interbox Helm chart itself lives in
[HealthSamurai/helm-charts](https://github.com/HealthSamurai/helm-charts/tree/main/interbox).

## Configure the dashboard assistant

The dashboard's assistant is a Claude Code agent running **inside the container**,
which has no `~/.claude` of its own — so you hand it credentials through `.env`.
It's optional: clear all three and the dashboard still works, the assistant just
shows a "no credentials" banner instead of answering.

| Path | Set in `.env` | Billing |
| --- | --- | --- |
| **Reuse host login** (default; Linux/Windows dev) | `CLAUDE_CONFIG_DIR=${HOME}/.claude` — bind-mounts your existing login into the container | Your existing session |
| **Subscription token** (any OS) | `CLAUDE_CODE_OAUTH_TOKEN` — run `claude setup-token` on the host (macOS: `./scripts/setup-claude-mac.sh` does it for you) | Claude Pro/Max subscription |
| **API key** | `ANTHROPIC_API_KEY=sk-ant-…` | Pay-per-token |

Notes:

- `.env.example` ships the **reuse host login** path enabled, so a fresh copy
  works on a host that already has Claude Code. It is `.env`-driven — no
  `docker-compose.yaml` edit.
- That mount hands the container the **whole** config dir: your Claude settings,
  your session transcripts under `projects/`, and any MCP OAuth tokens the login
  file carries. Comment `CLAUDE_CONFIG_DIR` out to expose nothing — it then falls
  back to an empty managed volume — and use a token or API key instead.
- A token or API key **outranks** the mounted login, so a leftover
  `CLAUDE_CODE_OAUTH_TOKEN` silently wins over your host session.
- **macOS** keeps Claude Code creds in the **Keychain**, not in a file, so the
  reuse-host-login path can't work there — use the subscription token instead
  (`./scripts/setup-claude-mac.sh` mints one; needs the Claude Code CLI + a
  Pro/Max plan).

## Author pipelines

Pipeline definitions for the Interbox engine. The engine has no built-in
topology — it loads the pipelines declared here into its own runtime, and
loads them again when they change, without a restart.

Pipelines are authored against [`@health-samurai/interbox`](https://www.npmjs.com/package/@health-samurai/interbox).
A pipeline is a chain: one source, any number of steps, one store, any number
of steps, one sender. Every part is referenced by value, so each step's input
is type-checked against the previous step's output. Secrets and deployment
values are referenced with `env()` and resolved from the engine's environment,
so definitions stay portable and secret-free.

The template's pipeline, in `src/pipelines/hl7-to-aidbox/index.ts`:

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
the mapping step in `src/mappers/v2-to-fhir/`: it routes each message to its
converter and adds one `Provenance` per message, targeting everything the
message produced.

`src/index.ts` imports every pipeline module (for its registration side effect)
and re-exports the registries the engine reads back, the second for the external
APIs declared with `defineSystem`:

```ts
import "./pipelines";
export { SystemRegistry } from "@health-samurai/interbox";
export { ChainRegistry } from "@health-samurai/interbox/chain";
```

See **Pipelines** and **Steps, store and senders** in the
[docs](https://www.health-samurai.io/docs/interbox) for the methods a step can
use and what each part of the chain does.

## How the engine loads it

The engine takes a single `INTERBOX_WORKSPACE_GIT_URL`, builds `src/index.ts` into
one self-contained bundle, and imports that:

- **remote** (`git@…`, `https://…`, `ssh://…`) — deploy. Clones the repo and
  `bun install`s it. `INTERBOX_WORKSPACE_GIT_KEY` supplies a token for private
  https; `INTERBOX_WORKSPACE_GIT_REF` picks the branch.
- **local** — a `file://` URL (or bare path) to a checkout. Bundles the **live
  working tree** in place (uncommitted edits included), with no clone or install,
  for a fast edit → hot-reload loop. The checkout must already have its deps
  installed.

The URL scheme only picks a default. `INTERBOX_WORKSPACE_MODE` sets the
lifecycle: `clone` means the engine owns a copy it may fetch, check out and
reset, while `worktree`, which `docker-compose.yaml` sets, means it bundles the
directory as it stands and never checks anything out or resets anything.

A change reloads into the engine's own runtime; the engine is not restarted. It
looks for changes every `INTERBOX_WORKSPACE_POLL_MS` (2 seconds in
`docker-compose.yaml`), and **Sync now** in the dashboard's Repository tab
reloads at once instead of waiting for the poll. The new workspace is built
before the running pipelines are swapped for it, so a change that fails to load
leaves the old pipelines running, and the dashboard shows why.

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

Tests live in `test/` — `bun test` is scoped to that directory (see
`bunfig.toml`), so a test file placed next to the code it covers will not run.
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

`bun run fhir-contract` checks what the in-memory FHIR server of the `fhirSource`
tests claims about HAPI and Aidbox against the real servers. Set
`FHIR_CONTRACT_HAPI_URL` and `FHIR_CONTRACT_AIDBOX_URL` to their FHIR base URLs,
such as `http://localhost:8090/fhir` for the test server in
[Poll a FHIR server](#poll-a-fhir-server) and `http://localhost:8080/fhir` for the
stack's Aidbox, which it signs in to as `AIDBOX_CLIENT_ID` / `AIDBOX_CLIENT_SECRET`.
A server without a URL is skipped.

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
