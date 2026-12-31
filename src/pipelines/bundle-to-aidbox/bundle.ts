import { createHash } from "node:crypto";
import { domainError } from "@health-samurai/interbox";
import type { BundleEntry, BundleEntryRequest, Resource } from "@health-samurai/interbox/fhir";

export type TransactionEntry = BundleEntry<Resource> & { readonly request: BundleEntryRequest };

export interface TransactionBundle {
  readonly resourceType: "Bundle";
  readonly type: "transaction";
  readonly entry: readonly TransactionEntry[];
}

/**
 * The message as a transaction that can be sent again with the same result: a lost answer or a Retry writes nothing twice.
 * Its entries are sorted, so two transactions at once lock the resources they share in one order and do not deadlock.
 */
export function transactionOf(text: string): TransactionBundle {
  const bundle = jsonOf(text);
  if (bundle?.resourceType !== "Bundle" || bundle.type !== "transaction") {
    throw domainError("structure", "not_a_transaction", "the message is not a FHIR Bundle of type transaction");
  }
  const messageId = hashOf(text);
  const entry = (bundle.entry ?? []).map((each, index) => repeatable(each, index, messageId));
  return { ...bundle, resourceType: "Bundle", type: "transaction", entry: entry.sort((a, b) => compare(targetOf(a), targetOf(b))) };
}

/** The key that keeps a patient's Bundles in order: the Bundle's Patient, or else the first patient its resources reference. */
export function patientKey({ entry }: TransactionBundle): string | undefined {
  const targets = entry.map(targetOf);
  const patient = targets.find(isPatient) ?? referencesIn(entry.map(({ resource }) => resource)).find(isPatient);
  const named = patient ?? targets[0];
  return named && withoutValues(named);
}

function jsonOf(text: string): Partial<{ resourceType: string; type: string; entry: BundleEntry<Resource>[] }> | null {
  try {
    return JSON.parse(text);
  } catch {
    throw domainError("parse", "not_json", "the message is not JSON");
  }
}

function repeatable(entry: BundleEntry<Resource>, index: number, messageId: string): TransactionEntry {
  const { request, resource } = entry;
  if (!request?.method || !request.url) throw domainError("structure", "entry_without_request", `entry ${index} has no request.method or request.url`);
  if (request.ifMatch || request.ifNoneMatch) {
    throw domainError("unsupported", "entry_condition", `entry ${index} has ifMatch or ifNoneMatch: once the Bundle is stored the condition no longer holds, so the Bundle cannot be sent again with the same result`);
  }
  if (request.method === "PUT" || request.method === "DELETE" || (request.method === "POST" && request.ifNoneExist)) return { ...entry, request };
  if (request.method !== "POST" || resource === undefined || request.url !== resource.resourceType) {
    throw domainError("unsupported", "entry_request", `entry ${index} is ${request.method} ${request.url.split("?")[0]}: only PUT, DELETE and a POST that creates a resource can be sent again with the same result`);
  }
  const id = `${messageId}-${index}`;
  return { ...entry, resource: { ...resource, id }, request: { method: "PUT", url: `${resource.resourceType}/${id}` } };
}

const targetOf = ({ request }: TransactionEntry): string => (request.ifNoneExist ? `${request.url}?${request.ifNoneExist}` : request.url);

const isPatient = (target: string): boolean => /^Patient[/?]/.test(target);

function* referencesIn(node: unknown): Generator<string> {
  if (node === null || typeof node !== "object") return;
  for (const [field, value] of Object.entries(node)) {
    if (field === "reference" && typeof value === "string") yield value;
    else yield* referencesIn(value);
  }
}

/** A search such as `Patient?identifier=…` holds an identifier, and a key is shown in errors and logs. */
function withoutValues(target: string): string {
  const [path, query] = target.split(/\?(.*)/s);
  return query === undefined ? target : `${path}?${hashOf(query)}`;
}

const hashOf = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 32);

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
