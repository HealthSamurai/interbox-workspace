import type { Tree, Value } from "../rules/types.ts";
import { withFhirTypes } from "./types.ts";

const PRIMITIVES = new Set(["string", "integer", "decimal", "boolean", "date", "dateTime", "time", "instant", "uri", "oid", "uuid", "code", "id"]);

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;

/** The end of a field that takes one of several types, such as `value` and `Quantity`: a primitive type starts with a capital there. */
const suffix = (type: string): string => (PRIMITIVES.has(type) ? `${type[0]?.toUpperCase() ?? ""}${type.slice(1)}` : type);

function extensionValue(extension: Value): Value {
  const out: Record<string, Value> = {};
  for (const [key, value] of Object.entries(isTree(extension) ? extension : {})) {
    if (key === "url") {
      out[key] = value;
      continue;
    }
    const type = isTree(value) ? Object.keys(value)[0] : undefined;
    if (type === undefined || !isTree(value)) throw new Error("an extension value is not one value under its type");
    out[`${key}${suffix(type)}`] = value[type];
  }
  return out;
}

function extensions(node: Value): Value {
  if (isTree(node) && given(node["extension"])) return { ...node, extension: (isList(node["extension"]) ? node["extension"] : []).map(extensions) };
  if (isList(node)) return node.map(extensions);
  return extensionValue(node);
}

function canonical(node: Value): Value {
  if (!isTree(node)) return node;
  const out: Record<string, Value> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "uri") out["reference"] = value;
    else if (key === "fhir/type") continue;
    else if (key === "extension") out[key] = extensions(value);
    else if (isTree(value)) {
      if (given(value["fhir/polymorphic"])) {
        const type = value["fhir/type"];
        out[`${key}${typeof type === "string" ? suffix(type) : ""}`] = typeof type === "string" ? value[type] : null;
      } else if (value["fhir/type"] === "Reference") out[key] = { reference: value["uri"] };
      else if (!isNil(value["fhir/value"])) out[key] = value["fhir/value"];
      else out[key] = canonical(value);
    } else if (isList(value)) out[key] = value.map(canonical);
    else out[key] = value;
  }
  return out;
}

/**
 * The bundle in canonical FHIR JSON: a reference as `reference`, a field of several types under its name with the type on it,
 * an extension's value the same way.
 */
export function canonicalBundle(bundle: Value): Value {
  const out: Record<string, Value> = {};
  for (const [key, value] of Object.entries(isTree(bundle) ? bundle : {})) {
    if (isList(value)) out[key] = value.map(canonicalBundle);
    else if (isTree(value) && given(value["resourceType"])) out[key] = canonical(withFhirTypes(value));
    else if (isTree(value)) out[key] = canonicalBundle(value);
    else if (!isNil(value)) out[key] = value;
  }
  return out;
}
