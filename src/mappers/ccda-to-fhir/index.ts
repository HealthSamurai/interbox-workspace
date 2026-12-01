import { bundleOf, type BundleFields } from "./bundle.ts";
import { cdaDocument } from "./cda/tree.ts";
import { cleaned } from "./cleanup.ts";
import { convertedTypes } from "./datatypes/convert.ts";
import { canonicalBundle } from "./fhir/format.ts";
import { withFhirTypes } from "./fhir/types.ts";
import { compositionOf } from "./rules/document.ts";
import type { Value } from "./rules/types.ts";
import { validBundle, type Repair } from "./valid.ts";

export type { BundleFields } from "./bundle.ts";
export type { Repair } from "./valid.ts";
export { ingestId, storedResources, type DocumentBundle, type StoredResource } from "./persist.ts";

export interface ConvertOptions {
  /** What a test fixes: the bundle's identifier and its timestamp. */
  readonly fields?: BundleFields;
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
