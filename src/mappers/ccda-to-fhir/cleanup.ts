import { EXTENSION_URL } from "./datatypes/codes.ts";
import { cleanXhtml } from "./narrative/xhtml.ts";
import type { Tree, Value } from "./rules/types.ts";
import { isBlank } from "./text.ts";

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;
const EXTENSION_PREFIX = "ext/";

/** The value without what holds nothing: blank text, and lists and objects left empty. Nothing when nothing is left. */
export function withoutBlanks(node: Value): Value {
  if (typeof node === "string") return isBlank(node) ? null : node;
  if (isTree(node)) {
    const out: Record<string, Value> = {};
    for (const [key, value] of Object.entries(node)) {
      const kept = withoutBlanks(value);
      if (!isNil(kept)) out[key] = kept;
    }
    return Object.keys(out).length === 0 ? null : out;
  }
  if (isList(node)) {
    const kept = node.map(withoutBlanks).filter((item) => !isNil(item));
    return kept.length === 0 ? null : kept;
  }
  return node;
}

function extensionsOf(name: string, values: Value): Value[] {
  const url = Object.hasOwn(EXTENSION_URL, name) ? EXTENSION_URL[name] : decodeURIComponent(name.replaceAll("+", " "));
  return (isList(values) ? values : []).flatMap((value) => {
    if (!given(withoutBlanks(value))) return [];
    const written = withExtensions(value);
    return [{ ...(isTree(written) ? written : {}), url }];
  });
}

/** The tree with every field the mappings wrote as `ext/<name>` moved into `extension`, under the URL the name stands for. */
export function withExtensions(node: Value): Value {
  if (isList(node)) return node.map(withExtensions);
  if (!isTree(node)) return node;
  let out: Record<string, Value> = {};
  for (const [key, value] of Object.entries(node)) {
    if (!key.startsWith(EXTENSION_PREFIX)) {
      out = { ...out, [key]: withExtensions(value) };
      continue;
    }
    const before = out["extension"];
    out = { ...out, extension: [...(isList(before) ? before : []), ...extensionsOf(key.slice(EXTENSION_PREFIX.length), value)] };
  }
  return out;
}

function walked(node: Value, change: (tree: Tree) => Value): Value {
  if (isList(node)) return node.map((item) => walked(item, change));
  if (!isTree(node)) return node;
  return change(Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walked(value, change)])));
}

function withCleanNarratives(tree: Value): Value {
  return walked(tree, (node) => {
    const text = node["text"];
    const div = isTree(text) ? text["div"] : null;
    if (!given(div) || !isTree(text)) return node;
    return { ...node, text: { ...text, div: typeof div === "string" ? cleanXhtml(div) : null } };
  });
}

function withoutDevicePeriods(tree: Value): Value {
  return walked(tree, (node) => {
    if (node["resourceType"] !== "Device") return node;
    const { period: _, ...rest } = node;
    return rest;
  });
}

function withWorkAddresses(tree: Value): Value {
  return walked(tree, (node) => {
    const addresses = node["address"];
    if (node["resourceType"] !== "Organization" || !isList(addresses) || addresses.length === 0) return node;
    return { ...node, address: addresses.map((address) => ({ ...(isTree(address) ? address : {}), use: "work" })) };
  });
}

/** The converted tree as the resources hold it: extensions in place, narratives as XHTML, an organization's addresses as work ones, nothing empty. */
export function cleaned(converted: Value): Value {
  return withoutBlanks(withWorkAddresses(withoutDevicePeriods(withCleanNarratives(withExtensions(converted)))));
}
