import { createHash } from "node:crypto";

const INGEST_ID_LENGTH = 27;
const ID_MAX_LENGTH = 64;

export interface StoredResource {
  readonly resourceType: string;
  readonly id: string;
  readonly [field: string]: unknown;
}

export interface DocumentBundle {
  readonly entry: readonly { readonly fullUrl: string; readonly resource: StoredResource }[];
}

function md5(text: string): string {
  return createHash("md5").update(text).digest("hex");
}

/** The id the Aidbox module's persist gives a document: the first 27 hex digits of the md5 of its text. */
export function ingestId(text: string): string {
  return md5(text).slice(0, INGEST_ID_LENGTH);
}

function storedId(ingest: string, id: string): string {
  const prefixed = `${ingest}-${id}`;
  return prefixed.length <= ID_MAX_LENGTH ? prefixed : `${ingest}-${md5(id)}`;
}

function relinked(node: unknown, keys: ReadonlyMap<string, string>): unknown {
  if (Array.isArray(node)) return node.map((item) => relinked(item, keys));
  if (node === null || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(node)) {
    out[field] = field === "reference" && typeof value === "string" ? (keys.get(value) ?? value) : relinked(value, keys);
  }
  return out;
}

/**
 * The resources of a canonical bundle as the Aidbox module's persist stores them: each under the id `<ingest>-<id>`,
 * so two documents never share a resource, and each reference to an entry's `fullUrl` turned into that entry's `Type/id`.
 * Where the prefixed id would be longer than the 64 characters FHIR allows, the md5 of the id stands in for it.
 */
export function storedResources(bundle: DocumentBundle, ingest: string): StoredResource[] {
  const ids = bundle.entry.map((entry) => storedId(ingest, entry.resource.id));
  const keys = new Map(bundle.entry.map((entry, index) => [entry.fullUrl, `${entry.resource.resourceType}/${ids[index]}`]));
  return bundle.entry.map((entry, index) => ({ ...(relinked(entry.resource, keys) as StoredResource), id: ids[index]! }));
}
