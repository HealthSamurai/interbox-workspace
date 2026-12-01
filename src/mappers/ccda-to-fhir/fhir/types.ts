import { sequence } from "../rules/engine.ts";
import type { Tree, Value } from "../rules/types.ts";
import { SCHEMA, type Field } from "./schema.ts";

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;
const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);
const isExtensionKey = (key: string): boolean => key.startsWith("ext/");
const isField = (value: Field[string] | undefined): value is Field => typeof value === "object" && value !== null && !Array.isArray(value);

/** A resource that is only named: an id and a type, with nothing to store. */
export function isReferenceOnly(resource: Value): boolean {
  if (!isTree(resource) || !given(resource["id"]) || !given(resource["resourceType"])) return false;
  return Object.keys(resource).every((key) => key === "id" || key === "resourceType" || key === "type" || key === "display");
}

function isContainedReference(node: Value): boolean {
  const uri = get(node, "uri");
  return typeof uri === "string" && uri.startsWith("#");
}

function eachOrSingle(node: Tree, key: string, update: (item: Value) => Value): Tree {
  const value = node[key];
  const updated = (item: Value): Value => (isNil(item) ? null : update(item));
  return { ...node, [key]: isList(value) ? sequence(value.map(updated)) : updated(value) };
}

function markedExtension(extension: Value): Value {
  const value = get(extension, "value");
  const type = isTree(value) ? Object.keys(value)[0] : undefined;
  let out = extension;
  if (type !== undefined && isTree(value)) {
    const inner = value[type];
    let marked: Value;
    if (!isTree(inner)) marked = isNil(inner) ? null : { "fhir/value": inner, "fhir/type": type };
    else if (type !== "Reference" || isContainedReference(inner)) marked = { ...inner, "fhir/type": type };
    else marked = withFhirTypes(inner);
    out = { ...(isTree(extension) ? extension : {}), value: { [type]: marked } };
  }
  if (!isTree(out)) return out;
  let acc = out;
  for (const [key, nested] of Object.entries(out)) if (isExtensionKey(key)) acc = { ...acc, [key]: (isList(nested) ? nested : []).map(markedExtension) };
  return acc;
}

function choiceMarked(attr: Field, item: Value): Value {
  const choices = attr["fhir/choices"] as readonly string[];
  const detected = isTree(item) ? (choices.find((choice) => Object.hasOwn(item, choice)) ?? null) : null;
  return { ...(isTree(item) ? item : {}), "fhir/type": detected, "fhir/polymorphic": true, "fhir/choices": choices };
}

function marked(node: Tree, schema: Field): Tree {
  let acc = node;
  for (const [key, value] of Object.entries(node)) {
    if (given(get(value, "fhir/type"))) continue;
    if (key === "contained") acc = { ...acc, [key]: (isList(value) ? value : []).map(withFhirTypes) };
    else if (isExtensionKey(key)) acc = { ...acc, [key]: (isList(value) ? value : []).map(markedExtension) };
    else {
      const attr = schema[key];
      if (!isField(attr)) continue;
      const type = attr["fhir/type"];
      if (type === undefined) acc = eachOrSingle(acc, key, (item) => marked(isTree(item) ? item : {}, attr));
      else if (type === "Reference") acc = eachOrSingle(acc, key, (item) => (isContainedReference(item) || given(get(item, "uri")) ? { ...(item as Tree), "fhir/type": "Reference" } : withFhirTypes(item)));
      else if (type === "Polymorphic") acc = eachOrSingle(acc, key, (item) => choiceMarked(attr, item));
      else acc = eachOrSingle(acc, key, (item) => (given(get(item, "fhir/type")) ? item : isTree(item) ? { ...item, "fhir/type": type } : { "fhir/value": item, "fhir/type": type }));
    }
  }
  return acc;
}

/** A resource with, on every value the schema knows, the FHIR type its field takes. Nested resources are marked by their own type. */
export function withFhirTypes(node: Value): Value {
  const resourceType = get(node, "resourceType");
  const schema = typeof resourceType === "string" ? SCHEMA[resourceType] : undefined;
  if (schema === undefined) {
    if (given(resourceType) && !isReferenceOnly(node)) throw new Error(`no type information for the resource type ${JSON.stringify(resourceType)}`);
    return node;
  }
  return marked(node as Tree, schema);
}
