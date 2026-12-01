import { env } from "@health-samurai/interbox";
import { aidbox, fhirItems, skipUnchanged } from "@health-samurai/interbox/aidbox";
import { defineStep, pipeline, postgresStore, webhookSource, type Batch } from "@health-samurai/interbox/chain";
import type { Resource } from "@health-samurai/interbox/fhir";
import {
  ccdaToFhir,
  ccdaToValidFhir,
  ingestId,
  storedResources,
  type DocumentBundle,
  type Repair,
  type StoredResource,
} from "../../mappers/ccda-to-fhir/index.ts";

// The switch. `true` repairs what the Aidbox C-CDA module wrote that is not FHIR R4,
// so Aidbox accepts every resource. `false` sends what that module produced as it was,
// and a resource Aidbox refuses fails its unit.
const VALID_FHIR = true;

interface Converted {
  readonly resources: StoredResource[];
  readonly attrs: Record<string, unknown>;
}

function counted(names: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}

function attrsOf(ingest: string, resources: readonly StoredResource[], repairs: readonly Repair[]): Record<string, unknown> {
  const composition = resources.find((resource) => resource.resourceType === "Composition") as
    | { title?: string; type?: { coding?: { code?: string }[] } }
    | undefined;
  const patient = resources.find((resource) => resource.resourceType === "Patient") as { identifier?: { value?: string }[] } | undefined;
  return {
    ingest_id: ingest,
    title: composition?.title ?? "",
    document_type: composition?.type?.coding?.[0]?.code ?? "",
    patient_id: patient?.identifier?.[0]?.value ?? "",
    resources: String(resources.length),
    resource_types: counted(resources.map((resource) => resource.resourceType)),
    valid_fhir: String(VALID_FHIR),
    repairs: String(repairs.length),
    ...(repairs.length === 0 ? {} : { repair_kinds: counted(repairs.map((repair) => repair.fix)) }),
  };
}

// The mappers give a document the content the Aidbox C-CDA module gave it. Each
// resource is then stored the way that module's persist stored it, under
// `<ingest id>-<id>`, where the ingest id is cut from the md5 of the document, so two
// documents never share a resource and the same document sent twice gives the same
// resources.
async function converted(text: string): Promise<Converted> {
  const { bundle, repairs } = VALID_FHIR ? await ccdaToValidFhir(text) : { bundle: await ccdaToFhir(text), repairs: [] as Repair[] };
  const ingest = ingestId(text);
  const resources = storedResources(bundle as unknown as DocumentBundle, ingest);
  return { resources, attrs: attrsOf(ingest, resources, repairs) };
}

const ccdaConverted = defineStep("ccda.convert", (documents: Batch<string>) =>
  documents.map(converted).withAttrs((document) => document.attrs),
);

const ccdaStored = defineStep("ccda.stored-resources", (documents: Batch<Converted>) =>
  documents.flatMap((document) => document.resources as unknown as Resource[]),
);

pipeline("ccda-to-fhir")
  .source(webhookSource({ path: "/ccda-to-fhir" }))
  .store(postgresStore({ codec: "text" }), {
    index: { patient_id: "btree", document_type: "btree" },
  })
  .step(ccdaConverted)
  .step(ccdaStored)
  .step(fhirItems())
  .step(skipUnchanged())
  .sender(
    aidbox({
      url: env("AIDBOX_URL"),
      auth: { kind: "basic", user: env("AIDBOX_CLIENT_ID", "root"), password: env("AIDBOX_CLIENT_SECRET") },
    }),
  );
