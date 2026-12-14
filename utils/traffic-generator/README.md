# Traffic generator

Synthetic upstream traffic for testing Interbox pipelines end to end:

- **HL7v2** — ADT, ORU, SIU, MDM, RDE and RAS, generated from a statistical
  profile and pushed over MLLP.
- **C-CDA** — CCDs, discharge summaries and referral notes, POSTed over HTTP to
  a webhook source.

It is a **multi-source** traffic generator: it runs several independent upstream senders
at once, each with its own pace, its own TCP connection, its own MSH identity and
its own MRN pool. Downstream, they are indistinguishable from distinct real
systems — which is what you need to exercise routing, patient matching and
per-source error handling rather than a single well-behaved firehose.

No real data is involved. Content is synthesized from aggregate distributions
plus faker-generated identities; the bundled profile ships with the repo.

> **Not part of the root install.** This is a self-contained package with its own
> `package.json` and lockfile, so a workspace that never uses the traffic generator
> doesn't carry its dependencies. Install it separately, as shown below.

## Quick start

You need [Bun](https://bun.sh) (`curl -fsSL https://bun.sh/install | bash`).

From the workspace root, with the dev stack already up (`docker compose up`):

```bash
bun run traffic-generator
```

That installs the traffic generator's dependencies and starts its UI on
**http://localhost:4003**. Open it, click **Start all**, and watch messages
arrive in the Interbox dashboard at http://localhost:3001.

The equivalent long form, if you prefer to work inside this directory:

```bash
cd utils/traffic-generator
bun install
bun run ui
```

The default target is `127.0.0.1:2575` — the MLLP port the workspace's
`docker-compose.yaml` publishes, so out of the box the traffic generator points at your
local engine with no configuration. C-CDA sources POST to
`http://127.0.0.1:3002/ccda-to-fhir`, the webhook of the workspace's
`ccda-to-fhir` pipeline, which compose publishes too.

## Point it at a target

The UI's target selector switches between the configured MLLP targets. Three
ship by default:

| Target | Address | What |
| --- | --- | --- |
| **Engine** | `127.0.0.1:2575` | the workspace dev stack (default) |
| **Engine (alt)** | `127.0.0.1:2576` | a second local listener |
| **Mock target** | — | ACKs in-process; no network, no listener needed |

Use **Mock target** to exercise the generator and watch the UI without anything
listening — useful for a first look, or for generating a corpus offline.

Override the list with `TARGETS`, a comma-separated `label:host:port`:

```bash
TARGETS="Staging:hl7.internal:2575,Local:127.0.0.1:2575" bun run ui
```

The first entry becomes the default selection. Individual sources can override
just the port (see the inspector panel, or `targetPort` below) — handy when one
pipeline listens on its own port. A source with its own port sends to
`127.0.0.1`.

A C-CDA source follows the selected target's host, but not its port: it POSTs to
`http://<host>:<WEBHOOK_PORT><CCDA_PATH>`. Its own `targetPort`, when set,
replaces `WEBHOOK_PORT`. A 2xx answer counts as accepted, any other status as
rejected, and no response as unanswered. Only plain `http://` is sent. Each
request carries `CCDA_WEBHOOK_SECRET` in its `x-interbox-secret` header.

Other environment knobs:

| Variable | Default | What |
| --- | --- | --- |
| `PORT` | `4003` | port the traffic generator UI listens on |
| `HOST` | `127.0.0.1` | interface the UI binds to — see the warning below |
| `TARGETS` | the three above | MLLP targets, `label:host:port,…` |
| `WEBHOOK_PORT` | `3002` | the engine's webhook port, where C-CDA sources POST |
| `CCDA_PATH` | `/ccda-to-fhir` | the webhook path C-CDA sources POST to |
| `CCDA_WEBHOOK_SECRET` | `secret` | the webhook's secret; the same value as in the workspace's `.env` |
| `PROFILE_PATH` | this package's `fixtures/profile.json` | generator profile |
| `PROFILE_NAME` | `default` | profile label shown in the UI |
| `SOURCES_PATH` | this package's `data/sources.json` | where source definitions persist |
| `EXPORT_ROOT` | this package's `batch-out/` | **every** export directory must resolve inside this |
| `EXPORT_DIR` | this package's `batch-out/` | directory prefilled in the export form |
| `MAX_STREAM_RATE` | `1000` | per-source msg/s ceiling |
| `MAX_SOURCES` | `64` | how many sources may exist at once |
| `MAX_SSE_CLIENTS` | `32` | concurrent `/events` subscribers |
| `MAX_STREAM_FILES` | `100000` | files the folder-stream writes before stopping itself |
| `RECEIVING_APP` / `RECEIVING_FACILITY` | `INTERBOX` | MSH-5 / MSH-6 on generated messages |

Path defaults resolve inside this package, so the traffic generator behaves the same
whether you start it from here or from the workspace root. A path you pass
explicitly is used as given — a relative one resolves against your shell's
working directory, as usual. The one exception is the export directory, which is
always resolved inside `EXPORT_ROOT` (see below).

## Security

The traffic generator has **no authentication**. It is a developer tool, and the design
assumes only you can reach it. Three things enforce that:

- **It binds loopback** (`127.0.0.1`) unless you set `HOST`.
- **It requires `application/json` on POST.** Loopback binding alone is not
  enough: a form on any website you visit can POST to `localhost` as a CORS
  simple request — no preflight, no origin check — and the attacker does not
  need to read the response to have caused the effect. A form cannot send a JSON
  content-type, and `fetch()` with one preflights, which this server declines.
- **It checks the `Host` header.** That is what stops DNS rebinding, where an
  attacker's domain re-resolves to `127.0.0.1` and thereby becomes same-origin —
  able to read responses, which the content-type rule cannot prevent.

Export directories are confined under `EXPORT_ROOT`, and `clean` removes only the
`.hl7` files the traffic generator itself wrote, so a mistargeted export cannot delete
your data.

> **Setting `HOST=0.0.0.0` gives up the first and third of those**, and hands
> traffic generation and file writes under `EXPORT_ROOT` to anyone who can reach
> the port. Do it only on a network you control, never on a shared or
> internet-facing host. The server prints a warning at startup when you do.

## Choose source types

A source is a persisted definition driven by its own actor:

```ts
SourceDef { id, name, type, rate, faultRate, targetPort?, msgTypes? }
```

`type` picks the format, the sending application (MSH-3) and the message mix:

| Type | Format | MSH-3 | Message mix |
| --- | --- | --- | --- |
| `lab` | HL7v2 · MLLP | `LAB_IF` | ORU^R01 75% · ORM^O01 10% · ADT^A08 15% |
| `clinic` | HL7v2 · MLLP | `CLINIC_EHR` | ADT^A08 55% · SIU^S12 45% |
| `hospital` | HL7v2 · MLLP | `HOSP_ADT` | ADT^A01 30% · ADT^A03 20% · ADT^A08 20% · ORU^R01 20% · MDM^T02 10% |
| `pharmacy` | HL7v2 · MLLP | `PHARM_SYS` | RDE^O11 50% · RAS^O17 35% · ADT^A08 15% |
| `hie` | C-CDA · HTTP | — | CCD 60% · Discharge Summary 20% · Referral Note 20% |

Add one in the UI with **Add source** — name it, pick a type, set `rate`
(messages per second) and `faultRate` (0–1, the fraction deliberately corrupted).
Or over HTTP:

```bash
curl -X POST localhost:4003/sources \
  -H 'content-type: application/json' \
  -d '{"name":"Sunrise Lab","type":"lab","rate":5,"faultRate":0.05}'
```

To override the preset mix, pass `msgTypes` — an explicit, equally weighted set
drawn from `ORU^R01`, `ORM^O01`, `ADT^A01`, `ADT^A03`, `ADT^A08`, `SIU^S12`,
`MDM^T02`, `MDM^T07`, `MDM^T11`, `RDE^O01`, `RDE^O11`, `RAS^O17`:

```bash
curl -X POST localhost:4003/sources \
  -H 'content-type: application/json' \
  -d '{"name":"ADT Only","type":"hospital","rate":2,"faultRate":0,
       "msgTypes":["ADT^A01","ADT^A03"]}'
```

An `hie` source takes `msgTypes` from `CCD`, `Discharge Summary` and
`Referral Note` instead. A source sends one format: an `hie` source refuses
HL7v2 types, and the others refuse document types.

```bash
curl -X POST localhost:4003/sources \
  -H 'content-type: application/json' \
  -d '{"name":"Bay Area HIE","type":"hie","rate":1,"faultRate":0.05}'
```

**C-CDA documents.** Each is a C-CDA R2.1 document with a US Realm header and
five coded sections: problems, allergies, medications, results and vital signs.
The source's name is the custodian organization, and its patient, document and
entry ids sit under an OID root of its own. The workspace's
`test/ccda-traffic-generator.test.ts` runs them through the `ccda-to-fhir` mapper.

**Identity.** Each source stamps its own MSH-3 (sending application) and MSH-4
(sending facility, from the name) and draws MRNs from its own pool under its own
assigning authority.

**Isolation.** Every source gets its own Poisson loop, its own TCP socket and its
own seeded RNG, so streams interleave on the wire and one source failing does not
disturb the others. Fault injection is per-source via `faultRate`.

**Distinct identifiers.** Control IDs, placer/filler numbers and visit numbers
all carry the source's own prefix, as MRNs do — so a receiver's deduplication
sees genuinely separate systems rather than one system replayed.

## Faults

`faultRate` is the fraction of messages deliberately broken before sending —
truncated segments, bad field counts, unparseable timestamps and the like. The
traffic generator classifies each locally, so its summary previews how the engine will
bucket them (`parse_error` / `map_error` / `data_quality`, or benign-but-valid).
Set it to `0` for a clean stream, or crank it to see the dashboard's error views
populate.

C-CDA documents have faults of their own (`src/ccda/faults.ts`). Half make the
document unreadable, so its unit fails at the convert step: a truncated body, an
unescaped `&`, a mismatched tag, an HL7v2 message sent to the wrong endpoint.
The rest still convert: no `recordTarget`, no patient id, a birth date in the
year 0000, no sections. The local classification above is for HL7v2 only.

## Reproducibility

The seed governs everything: message content, identities, **and** which messages
get corrupted. Same seed, same corpus, down to the faults.

```bash
bun run gen 1000 0.05 42 --out-dir ./corpus   # rerun with 42 to get it back
```

`POST /export` reports the `seed` it used; pass that seed back to regenerate the
same batch. Live streaming deliberately seeds itself fresh per run, so successive
demos differ.

## The two views

| Route | View |
| --- | --- |
| `/` | **Topology** — sources around the engine hub, live traffic as moving dots, per-source inspector |
| `/classic` | Single stream — EKG-style waveform, one generator, one target |

> `/classic` loads Alpine.js and Geist from public CDNs, so it needs internet.
> The default topology view at `/` is fully self-contained and works offline.

## CLI

The UI is optional — the generator and sender are usable on their own. Both
CLIs are HL7v2 only; C-CDA is sent by `hie` sources, from the UI or the HTTP API.

```bash
# Generate and inspect (count, faultRate, seed)
bun run gen 1000 0.05 42

# Write a corpus: out.jsonl / out.csv, or one .hl7 file per message
bun run gen 1000 0.05 42 --output jsonl
bun run gen 500 0 42 --out-dir ./corpus --clean   # --clean removes only .hl7 files
bun run gen 200 0 42 --types ADT^A01,ORU^R01   # force an even mix

# Send over MLLP to a running engine
bun run send batch --count 500 --months 3    # fixed count, MSH-7 spread over 3 months
bun run send stream --rate 20 --poisson      # paced live stream until Ctrl-C
bun run send <mode> --help                   # per-mode flags

bun run selftest    # generate and validate against the real parser
bun test
bun run typecheck
```

The file export (`/export`, and **⤓ Files** in the UI) is HL7v2 only as well.

`--out-dir` writes CR-separated `.hl7` files with no MLLP framing — the shape a
folder source ingests, for testing that path without a socket.

## HTTP API

| Method | Path | What |
| --- | --- | --- |
| GET · POST | `/sources` | list · create |
| PATCH · DELETE | `/sources/:id` | update · remove |
| POST | `/sources/:id/send` | one-off send from this source |
| POST | `/sources/:id/stream` | start / stop this source |
| POST | `/sources/stream-all` | start / stop every source |
| GET | `/events` | SSE — per-send ticks and counters |
| GET | `/msg-types` | message types available for hand-picking, HL7v2 and per source type |
| GET | `/probe?port=N` | TCP reachability check for a target port |
| GET · POST | `/export` | folder-streamer state · write `.hl7` files to a directory |
| POST | `/export/stream` | start / stop trickling `.hl7` files into a directory |
| GET · POST | `/targets` | list configured targets · switch the active one |
| POST · PATCH | `/send`, `/stream/start`, `/stream/stop`, `/stream` | single-stream API behind `/classic` |
| GET | `/health` | liveness + active target |

## What's where

| Path | What |
| --- | --- |
| `ui/server.ts` | Bun.serve — the routes above |
| `ui/topology.ts` | Topology view — hub, source nodes, flow curves, inspector |
| `ui/sources.ts` | `SourceRegistry` — definitions, presets, persistence |
| `ui/actor.ts` | `SourceActor` — per-source loop, socket, counters |
| `ui/bus.ts` | SSE pub/sub |
| `ui/page.ts` | Classic single-stream page |
| `ui/generator.ts` | Thin wrapper around `src/gen/*` + `src/send/mllp.ts` |
| `ui/stream.ts` | Server-side Poisson loop for the classic view |
| `src/cli.ts` | CLI generator (`bun run gen`) |
| `src/send-cli.ts` | MLLP sender CLI, `batch` / `stream` (`bun run send`) |
| `src/gen/` | Message synthesis (profile-driven, no real data) |
| `src/ccda/` | C-CDA documents — `document.ts` builds one, `catalog.ts` holds the clinical codes, `faults.ts` the ways to break one |
| `src/send/http.ts` | HTTP transport for C-CDA — one POST per document, batch and live stream |
| `src/gen/stream.ts` | `makeGenerator` — the one seeded generate-and-maybe-corrupt used by every caller |
| `src/send/mllp.ts` | MLLP transport — fire-and-forget, reliable (ACK-aware), live stream |
| `src/paths.ts` | Package-relative path defaults, and the export-directory confinement |
| `fixtures/` | `profile.json` (the shipped generator profile) and `profile.example.json` (a smaller one used by the tests) |
| `test/` | Unit tests, incl. `sources.test.ts` for the registry |
