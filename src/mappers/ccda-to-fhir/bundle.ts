import { createHash } from "node:crypto";
import { withoutBlanks } from "./cleanup.ts";
import { SCHEMA, type Field } from "./fhir/schema.ts";
import { isReferenceOnly } from "./fhir/types.ts";
import { isSequence, same } from "./rules/engine.ts";
import type { Tree, Value } from "./rules/types.ts";

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;
const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);
const shown = (value: Value): string => (isNil(value) ? "" : String(value));
const items = (value: Value): readonly Value[] => (isList(value) ? value : []);

/** The resources that stand for one party however many times the document names it. */
const MERGED_TYPES = ["Organization", "Practitioner", "PractitionerRole"];
const MERGED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  Practitioner: ["identifier", "address", "contained", "telecom", "name"],
  Organization: ["identifier", "address", "contained", "telecom", "name"],
  PractitionerRole: ["practitioner", "organization", "period"],
};

type Flat = Record<string, Record<string, Value>>;
type Survivors = Record<string, Record<string, Value>>;

function uuidOf(seed: string): string {
  const hex = createHash("md5").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** The items of a list once each, in the order they first come. */
function distinct(all: readonly Value[]): Value[] {
  const out: Value[] = [];
  for (const item of all) if (!out.some((kept) => same(kept, item))) out.push(item);
  return out;
}

const shares = (field: string, a: Value, b: Value): boolean => items(get(a, field)).some((own) => items(get(b, field)).some((other) => same(own, other)));

function sameBut(a: Value, b: Value): boolean {
  const bare = (resource: Value): Value => {
    if (!isTree(resource)) return resource;
    const { id: _, resourceType: __, ...rest } = resource;
    return rest;
  };
  return same(bare(a), bare(b));
}

function isDuplicate(type: string, a: Value, b: Value): boolean {
  if (type === "Practitioner") return shares("name", a, b) || shares("identifier", a, b) || sameBut(a, b);
  if (type === "Organization") return same(get(a, "name"), get(b, "name")) || shares("identifier", a, b);
  const organizations = same(get(a, "organization"), get(b, "organization")) || isNil(get(a, "organization")) || isNil(get(b, "organization"));
  return organizations && same(get(a, "practitioner"), get(b, "practitioner"));
}

function mergedField(match: Tree, resource: Value, field: string): Tree {
  const own = get(match, field);
  const other = get(resource, field);
  if (isNil(other)) return match;
  if (typeof own === "boolean" || typeof own === "number" || typeof own === "string") return { ...match, [field]: other };
  if (isTree(own)) return { ...match, [field]: { ...own, ...(isTree(other) ? other : {}) } };
  if (isList(own)) return { ...match, [field]: distinct([...own, ...items(other)]) };
  return given(other) ? { ...match, [field]: other } : match;
}

const mergedInto = (type: string, match: Value, resource: Value): Value => (MERGED_FIELDS[type] ?? []).reduce<Tree>((merged, field) => mergedField(merged, resource, field), match as Tree);

/** The resources grouped with their duplicates: the first of a group, then each one that is the same party as it. */
function groupsOf(group: readonly Value[], type: string): (readonly [Value, Value[]])[] {
  const [first, ...rest] = group;
  if (rest.length === 0) return [];
  const duplicates: Value[] = [first];
  let delayed: Value[] = [];
  for (const other of rest) {
    if (isDuplicate(type, first, other)) duplicates.push(other);
    else delayed = [other, ...delayed];
  }
  const found: (readonly [Value, Value[]])[] = [[first, duplicates]];
  for (const [original, own] of groupsOf(delayed, type)) {
    const at = found.findIndex(([kept]) => same(kept, original));
    if (at >= 0) found[at] = [original, own];
    else found.push([original, own]);
  }
  return found;
}

function survivorsOf(groups: readonly (readonly [Value, Value[]])[], type: string): Record<string, Value> {
  const tree: Record<string, Value> = {};
  for (const [original, duplicates] of groups) {
    const merged = duplicates.reduce<Value>((acc, duplicate) => mergedInto(type, acc, duplicate), original);
    for (const duplicate of duplicates) tree[shown(get(duplicate, "id"))] = merged;
  }
  return tree;
}

function collected(node: Value, into: Map<string, Value[]>): void {
  if (isList(node)) {
    for (const item of node) collected(item, into);
    return;
  }
  if (!isTree(node)) return;
  for (const value of Object.values(node)) collected(value, into);
  const type = node["resourceType"];
  if (typeof type === "string" && MERGED_TYPES.includes(type) && given(node["id"]) && !given(node["_deleted"])) {
    const group = into.get(type);
    if (group === undefined) into.set(type, [node]);
    else group.push(node);
  }
}

function survivor(survivors: Survivors, reference: Value): Value {
  const found = get(get(survivors, shown(get(reference, "resourceType"))), shown(get(reference, "id")));
  return isNil(found) ? null : { ...(Object.hasOwn(found as Tree, "id") ? { id: get(found, "id") } : {}), ...(Object.hasOwn(found as Tree, "resourceType") ? { resourceType: get(found, "resourceType") } : {}) };
}

function survivorsIn(node: Value): Survivors {
  const groups = new Map<string, Value[]>();
  collected(node, groups);
  const survivors: Survivors = {};
  for (const type of MERGED_TYPES) {
    let group: readonly Value[] = groups.get(type) ?? [];
    if (type === "PractitionerRole") {
      group = group.map((role) => ({ ...(role as Tree), practitioner: survivor(survivors, get(role, "practitioner")), organization: survivor(survivors, get(role, "organization")) }));
    }
    survivors[type] = survivorsOf(groupsOf(group, type), type);
  }
  return survivors;
}

function stored(flat: Flat, type: Value, id: Value, resource: Value): Flat {
  const key = shown(type);
  return { ...flat, [key]: { ...(flat[key] ?? {}), [shown(id)]: resource } };
}

function added(flat: Flat, resource: Value, survivors: Survivors): [Flat, Value] {
  if (!given(resource)) return [flat, null];
  const id = get(resource, "id");
  const type = get(resource, "resourceType");
  const merged = typeof type === "string" && MERGED_TYPES.includes(type) ? get(get(survivors, type), shown(id)) : null;
  if (given(merged)) {
    const mergedId = get(merged, "id");
    const mergedType = get(merged, "resourceType");
    return [same(mergedId, id) ? stored(flat, mergedType, mergedId, merged) : flat, { id: mergedId, resourceType: mergedType }];
  }
  const own = given(id) ? id : uuidOf(JSON.stringify(resource));
  return [stored(flat, type, own, resource), { id: own, resourceType: type }];
}

function resourcesIn(acc: Value[], node: Value): Value[] {
  const entries: readonly Value[] = isTree(node) ? Object.values(node) : isList(node) && !isSequence(node) ? node : [];
  for (const value of entries) {
    if (isTree(value) && given(value["resourceType"])) acc.push(value);
    else if (isTree(value)) resourcesIn(acc, value);
    else if (isList(value) && !isSequence(value)) acc.push(...value.map((item) => resourcesIn([], item)));
  }
  return acc;
}

function withDeeper(flat: Flat, alone: Value, survivors: Survivors): Flat {
  return resourcesIn([], alone).reduce<Flat>((acc, resource) => {
    const [withResource, reference] = added(acc, resource, survivors);
    return unnested(withResource, reference, undefined, survivors)[0];
  }, flat);
}

const fieldOf = (schema: Field | undefined, key: string): Field | undefined => {
  const found = schema?.[key];
  return typeof found === "object" && found !== null && !Array.isArray(found) ? (found as Field) : undefined;
};

/** The tree with every nested resource taken out into `flat` and left behind as its id and type. */
function unnested(flat: Flat, node: Value, schema: Field | undefined, survivors: Survivors): [Flat, Value] {
  if (isList(node)) {
    let acc = flat;
    const out: Value[] = [];
    for (const item of node) {
      const [next, own] = unnested(acc, item, schema, survivors);
      acc = next;
      out.push(own);
    }
    return [acc, distinct(out)];
  }
  if (!isTree(node)) return [flat, node];
  const type = node["resourceType"];
  const own = given(type) ? (typeof type === "string" ? SCHEMA[type] : undefined) : schema;
  let acc = flat;
  let rest: Record<string, Value> = {};
  for (const [key, value] of Object.entries(node)) {
    const field = fieldOf(own, key);
    if (key === "extension") {
      const extensions: Value[] = [];
      for (const extension of items(value)) {
        const resource = get(get(extension, "value"), "Reference");
        if (!given(resource)) {
          extensions.push(extension);
          continue;
        }
        const [withResource, reference] = added(acc, resource, survivors);
        acc = withDeeper(withResource, unnested({}, resource, undefined, survivors), survivors);
        extensions.push({ value: { Reference: reference }, url: get(extension, "url") });
      }
      rest = { ...rest, [key]: extensions };
    } else if (key === "contained" || key === "resourceType" || key === "id" || field === undefined) {
      rest = { ...rest, [key]: value };
    } else {
      const [next, taken] = unnested(acc, value, field, survivors);
      acc = next;
      rest = { ...rest, [key]: taken };
    }
  }
  if (Object.hasOwn(rest, "_deleted")) return [acc, {}];
  return Object.hasOwn(rest, "resourceType") ? added(acc, rest, survivors) : [acc, rest];
}

/** The address of a resource in the bundle, made of its type and id, so every reference to it comes out the same. */
function fullUrl(resource: Value): string {
  const type = get(resource, "resourceType");
  return `urn:uuid:${uuidOf(`${(given(type) ? shown(type) : "NoResourceType").toLowerCase()}-${shown(get(resource, "id"))}`)}`;
}

function withReferences(node: Value, top: boolean): Value {
  if (isList(node)) return node.map((item) => withReferences(item, false));
  if (!isTree(node)) return node;
  const walked = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withReferences(value, false)]));
  return !top && isReferenceOnly(walked) ? { uri: fullUrl(walked) } : walked;
}

export interface BundleFields {
  readonly uuid: () => string;
  readonly timestamp: () => string;
}

function localTimestamp(): string {
  const now = new Date();
  const pad = (value: number, size = 2): string => String(Math.abs(value)).padStart(size, "0");
  const offset = -now.getTimezoneOffset();
  const zone = offset === 0 ? "Z" : `${offset < 0 ? "-" : "+"}${pad(Math.trunc(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}${zone}`;
}

const NOW: BundleFields = { uuid: () => crypto.randomUUID(), timestamp: localTimestamp };

function documentBundle(flat: Flat, fields: BundleFields): Tree {
  const resources = Object.values(flat).flatMap((byId) => Object.values(byId).map((resource) => withReferences(resource, isReferenceOnly(resource))));
  const ordered = [...resources.filter((resource) => get(resource, "resourceType") === "Composition"), ...resources.filter((resource) => get(resource, "resourceType") !== "Composition")];
  return {
    resourceType: "Bundle",
    identifier: { system: "urn:ietf:rfc:4122", value: fields.uuid() },
    type: "document",
    timestamp: fields.timestamp(),
    entry: ordered.map((resource) => ({ resource, fullUrl: fullUrl(resource) })),
  };
}

/** The bundle with each section listing only the entries that are in the bundle. */
function withResolvedEntries(bundle: Tree): Tree {
  const entries = items(bundle["entry"]);
  const known = new Set(entries.slice(1).map((entry) => get(entry, "fullUrl")));
  const first = entries[0] ?? null;
  const composition = get(first, "resource");
  const sections = items(get(composition, "section")).map((section) => {
    const kept = items(get(section, "entry")).filter((entry) => given(entry) && given(get(entry, "uri")) && known.has(get(entry, "uri")));
    const { entry: _, ...rest } = isTree(section) ? section : {};
    return kept.length === 0 ? rest : { ...rest, entry: kept };
  });
  const withSections = { ...(isTree(composition) ? composition : {}), section: sections };
  return { ...bundle, entry: [{ ...(isTree(first) ? first : {}), resource: withSections }, ...entries.slice(1)] };
}

/**
 * The order the Composition's fields are read in. It decides which of several mentions of one practitioner or organization the others
 * are merged into: the first one read. The encounter comes first, then the sections, then the authors, the custodian and the patient.
 */
const READING_ORDER = ["date", "encounter", "section", "type", "resourceType", "title", "author", "event", "custodian", "status", "id", "identifier", "subject"];

function inReadingOrder(composition: Value): Value {
  if (!isTree(composition)) return composition;
  const known = READING_ORDER.filter((key) => Object.hasOwn(composition, key));
  const others = Object.keys(composition).filter((key) => !READING_ORDER.includes(key));
  return Object.fromEntries([...known, ...others].map((key) => [key, composition[key]]));
}

/**
 * The document bundle of a Composition that holds its resources nested: every resource an entry of its own, referred to by its address,
 * with a practitioner, an organization or a role the document names several times kept once.
 */
export function bundleOf(nested: Value, fields: BundleFields = NOW): Value {
  const composition = inReadingOrder(nested);
  const survivors = survivorsIn(composition);
  const [flat] = unnested({}, composition, undefined, survivors);
  return withoutBlanks(withResolvedEntries(documentBundle(flat, fields)));
}
