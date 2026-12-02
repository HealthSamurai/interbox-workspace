import { bundleOf, type BundleFields } from "./bundle.ts";
import { cdaDocument } from "./cda/tree.ts";
import { cleaned } from "./cleanup.ts";
import { convertedTypes } from "./datatypes/convert.ts";
import { canonicalBundle } from "./fhir/format.ts";
import { withFhirTypes } from "./fhir/types.ts";
import { ingestId, storedResources, type DocumentBundle, type StoredResource } from "./persist.ts";
import { compositionOf } from "./rules/document.ts";
import type { Value } from "./rules/types.ts";
import { validBundle, type Repair } from "./valid.ts";

export type { BundleFields } from "./bundle.ts";
export type { Repair } from "./valid.ts";
export { ingestId, storedResources, type DocumentBundle, type StoredResource } from "./persist.ts";

const SSN = "http://hl7.org/fhir/sid/us-ssn";

/** `fields` fixes the bundle's identifier and timestamp, for a test. */
export interface ConvertOptions {
  readonly fields?: BundleFields;
}

export interface ConvertedUnit {
  readonly resources: StoredResource[];
  readonly attrs: Record<string, unknown>;
}

/**
 * A C-CDA document as a FHIR document bundle, with the content the Aidbox C-CDA module gave it.
 * `text` is the document decoded as UTF-8, whatever encoding it declares.
 */
export async function ccdaToFhir(text: string, options: ConvertOptions = {}): Promise<Value> {
  const nested = cleaned(convertedTypes(withFhirTypes(compositionOf(await cdaDocument(text)))));
  return canonicalBundle(bundleOf(nested, options.fields));
}

/** The same bundle with what is not valid FHIR R4 in it repaired, and every repair made. */
export async function ccdaToValidFhir(text: string, options: ConvertOptions = {}): Promise<{ bundle: Value; repairs: Repair[] }> {
  return validBundle(await ccdaToFhir(text, options));
}

function counted(names: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}

function attrsOf(ingest: string, resources: readonly StoredResource[], repairs: readonly Repair[], validFhir: boolean): Record<string, unknown> {
  const composition = resources.find((resource) => resource.resourceType === "Composition") as
    | { title?: string; type?: { coding?: { code?: string }[] } }
    | undefined;
  const patient = resources.find((resource) => resource.resourceType === "Patient") as { identifier?: { system?: string; value?: string }[] } | undefined;
  return {
    ingest_id: ingest,
    title: composition?.title ?? "",
    document_type: composition?.type?.coding?.[0]?.code ?? "",
    patient_id: patient?.identifier?.find((identifier) => identifier.system !== SSN && identifier.value !== undefined)?.value ?? "",
    resources: String(resources.length),
    resource_types: counted(resources.map((resource) => resource.resourceType)),
    valid_fhir: String(validFhir),
    repairs: String(repairs.length),
    ...(repairs.length === 0 ? {} : { repair_kinds: counted(repairs.map((repair) => repair.fix)) }),
  };
}

/**
 * A document as its unit keeps it: each resource stored as the module's persist stored it, under `<ingest id>-<id>`,
 * so the same document sent twice gives the same resources, and the attrs that find the unit on the dashboard.
 * `validFhir` repairs what is not valid FHIR R4 first.
 */
export async function convertedUnit(text: string, options: { readonly validFhir: boolean }): Promise<ConvertedUnit> {
  const { bundle, repairs } = options.validFhir ? await ccdaToValidFhir(text) : { bundle: await ccdaToFhir(text), repairs: [] as Repair[] };
  const ingest = ingestId(text);
  const resources = storedResources(bundle as unknown as DocumentBundle, ingest);
  return { resources, attrs: attrsOf(ingest, resources, repairs, options.validFhir) };
}
