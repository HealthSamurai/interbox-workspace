import { BASE_TYPE, REPEATING_ELEMENTS, TEMPLATE_ELEMENT, TEMPLATE_NAME } from "./tables.ts";
import { isBlank, trimmed } from "../text.ts";
import { prepared, textStartOffsets, xmlTree, type XChild, type XElement } from "./xml.ts";

/**
 * A C-CDA element as the mappers read it. A child element is under its name, as one node or, for an element that repeats, a list.
 * An attribute is under `-name`, the element's own text under `-content`, and its data type under `cda/type`.
 * A child that declares a template is under `#` and the template's name instead of under its element name.
 * `entry`, `entryRelationship` and `participant` are lists under `entry.<template>` where the child they hold declares one.
 * An element with `id` children has `_id`, the root of the id that has no extension, or null when none is such; the mappings tell
 * an element that holds only that from an empty one.
 */
export interface CdaNode {
  readonly [key: string]: CdaValue;
}

export type CdaValue = string | CdaNode | readonly CdaValue[] | null | undefined;

type Node = Record<string, CdaValue>;

const XSI = "http://www.w3.org/2001/XMLSchema-instance";
const SDTC = "urn:hl7-org:sdtc";
const WADO = "wado?requestType=WADO";
const TEMPLATE_MARK = "#";
const TAG_NAME = /[^\s/>]+/y;
const SECTIONS_WITH_COMPONENTS = new Set([
  "FunctionalStatusSectionV2",
  "MentalStatusSectionV2",
  "FamilyHistorySectionV3",
  "MedicalEquipmentSectionV2",
  "AdvanceDirectivesSectentriesre",
  "AdvanceDirectivesSectionentriesop",
]);

export const isNode = (value: CdaValue): value is CdaNode => typeof value === "object" && value !== null && !Array.isArray(value);
export const isList = (value: CdaValue): value is readonly CdaValue[] => Array.isArray(value);
export const isTemplateKey = (key: string): boolean => key.startsWith(TEMPLATE_MARK);
export const templateKey = (name: string): string => `${TEMPLATE_MARK}${name}`;
export const templateOf = (key: string): string => key.slice(TEMPLATE_MARK.length);

const isAttr = (key: string): boolean => key.startsWith("-");

interface Reading {
  readonly source: string;
  readonly offsets: readonly number[];
  readonly ids: Map<string, readonly XChild[]>;
}

function tagOf(element: XElement): string {
  if (element.ns === XSI) return `xsi:${element.name}`;
  if (element.ns === SDTC) return `sdtc:${element.name}`;
  return element.name;
}

function plainAttr(element: XElement, name: string): string | undefined {
  return element.attrs.find((attr) => attr.ns === undefined && attr.name === name)?.value;
}

function collectedText(children: readonly XChild[]): string {
  return children.map((child) => (typeof child === "string" ? child : collectedText(child.children))).join(" ");
}

function collectIds(element: XElement, ids: Map<string, readonly XChild[]>): void {
  const id = plainAttr(element, "ID");
  if (id !== undefined) ids.set(`#${id}`, element.children);
  for (const child of element.children) if (typeof child !== "string") collectIds(child, ids);
}

function referenced(reference: XElement, reading: Reading): string {
  const id = plainAttr(reference, "value");
  const target = id === undefined ? undefined : reading.ids.get(id);
  if (target !== undefined) return trimmed(collectedText(target));
  if (id !== undefined && id !== "" && id.includes(WADO)) return id;
  return `WARNING: unresolved ref ${id ?? ""}`;
}

function narrative(text: XElement, reading: Reading): string {
  const offset = text.textOrdinal === undefined ? undefined : reading.offsets[text.textOrdinal];
  if (offset === undefined) throw new Error("a section's text element was not found in the source");
  TAG_NAME.lastIndex = offset + 1;
  const tag = TAG_NAME.exec(reading.source)?.[0] ?? "text";
  const start = reading.source.indexOf(">", offset) + 1;
  const end = reading.source.indexOf(`</${tag}>`, start);
  if (end < 0) throw new Error(`a section's text has no closing </${tag}> after it`);
  return reading.source.slice(start, end);
}

type Item = string | readonly [string, Node];

function elementNode(element: XElement, tag: string, reading: Reading): Node {
  const node: Node = {};
  for (const attr of element.attrs) node[attr.name === "type" ? "-xsi:type" : `-${attr.name}`] = attr.value;
  for (const item of items(element.children, tag, reading)) {
    if (typeof item === "string") {
      const before = node["-content"];
      node["-content"] = `${typeof before === "string" ? before : ""}${item}`;
    } else {
      const [childTag, child] = item;
      const before = node[childTag];
      node[childTag] = [...(isList(before) ? before : []), child];
    }
  }
  return node;
}

function items(children: readonly XChild[], parent: string | undefined, reading: Reading): Item[] {
  const out: Item[] = [];
  for (const child of children) {
    if (typeof child === "string") {
      if (!isBlank(child)) out.push(child);
      continue;
    }
    const tag = tagOf(child);
    if (tag === "reference") {
      out.push(referenced(child, reading));
    } else if (tag === "text" && parent === "section") {
      if (child.children.length === 0) continue;
      const content = narrative(child, reading);
      collectIds(child, reading.ids);
      out.push([tag, { "-content": content }]);
    } else {
      out.push([tag, elementNode(child, tag, reading)]);
    }
  }
  return out;
}

function templateIdOf(node: CdaValue): string | undefined {
  const templateId = isNode(node) ? node["templateId"] : undefined;
  const root = isNode(templateId) ? templateId["-root"] : undefined;
  return typeof root === "string" ? root : undefined;
}

function withIds(acc: Node, ids: CdaValue): void {
  const all = isList(ids) ? ids.filter(isNode) : [];
  const local = all.find((id) => id["-extension"] === undefined && id["-nullFlavor"] === undefined);
  const rest = all.filter((id) => id["-extension"] !== undefined && id["-nullFlavor"] === undefined);
  acc["_id"] = local?.["-root"] ?? null;
  if (rest.length > 0) acc["id"] = rest;
}

function placed(acc: Node, key: string, value: CdaValue): void {
  const transformed = templated(value);
  if (isAttr(key)) {
    acc[key] = transformed;
    return;
  }
  if (key === "id") {
    withIds(acc, value);
    return;
  }
  const groups = new Map<string | undefined, CdaValue[]>();
  for (const node of isList(transformed) ? transformed : []) {
    const templateId = templateIdOf(node);
    const group = groups.get(templateId);
    if (group === undefined) groups.set(templateId, [node]);
    else group.push(node);
  }
  const repeats = REPEATING_ELEMENTS.has(key);
  for (const [templateId, nodes] of groups) {
    const kept = repeats ? nodes : nodes[0];
    if (templateId === undefined) acc[key] = kept;
    else acc[templateKey(TEMPLATE_NAME[templateId] ?? templateId)] = kept;
  }
}

function templated(value: CdaValue): CdaValue {
  if (isList(value)) return value.map(templated);
  if (!isNode(value)) return value;
  const out: Node = {};
  for (const [key, child] of Object.entries(value)) placed(out, key, child);
  return out;
}

function attrsApart(node: CdaNode): Node {
  const out: Node = {};
  for (const [key, value] of Object.entries(node)) {
    if (isTemplateKey(key)) {
      if (isNode(value)) Object.assign(out, value);
    } else {
      out["_attrs"] = { ...(isNode(out["_attrs"]) ? out["_attrs"] : {}), [key]: value };
    }
  }
  return out;
}

function collapses(path: readonly string[], key: string): boolean {
  if (key === "entryRelationship" || key === "entry" || key === "participant") return true;
  if (key !== "component") return false;
  return path[path.length - 1] === "entryRelationship" || path.some((step) => isTemplateKey(step) && SECTIONS_WITH_COMPONENTS.has(templateOf(step)));
}

function collapsedInto(out: Node, key: string, nodes: readonly CdaValue[], path: readonly string[]): void {
  for (const node of nodes) {
    const template = isNode(node) ? Object.keys(node).find(isTemplateKey) : undefined;
    const under = template === undefined ? key : `${key}.${templateOf(template)}`;
    const one = collapsed(template === undefined ? node : attrsApart(node as CdaNode), [...path, key]);
    const before = out[under];
    out[under] = [...(isList(before) ? before : []), one];
  }
}

function collapsed(value: CdaValue, path: readonly string[]): CdaValue {
  if (isList(value)) return value.map((one) => collapsed(one, path));
  if (!isNode(value)) return value;
  const out: Node = {};
  const merged: Node = {};
  for (const [key, child] of Object.entries(value)) {
    if (collapses(path, key)) collapsedInto(merged, key, isList(child) ? child : [], path);
    else out[key] = collapsed(child, [...path, key]);
  }
  return Object.assign(out, merged);
}

function elementNamed(step: string | undefined): string | undefined {
  if (step === undefined) return undefined;
  if (isTemplateKey(step)) return TEMPLATE_ELEMENT[templateOf(step)];
  const dot = step.indexOf(".");
  if (dot < 0) return step;
  return TEMPLATE_ELEMENT[step.slice(dot + 1)] ?? step;
}

function timeMarked(bound: CdaValue): CdaValue {
  if (!isNode(bound)) return bound;
  if (bound["cda/type"] !== "const") return { ...bound, "cda/type": "TS" };
  const { "cda/type": _, ...rest } = bound;
  return rest;
}

function typed(node: CdaNode, type: string): CdaNode {
  if (type !== "IVL_TS") return { ...node, "cda/type": type };
  if (typeof node["-value"] === "string") return { ...node, "cda/type": "TS" };
  return { ...node, low: timeMarked(node["low"]) ?? null, high: timeMarked(node["high"]) ?? null, "cda/type": "IVL_TS" };
}

function typeMarked(node: CdaValue, baseType: string): CdaValue {
  if (!isNode(node) || typeof node["cda/type"] === "string") return node;
  const own = node["-xsi:type"];
  return typed(node, typeof own === "string" ? own : baseType);
}

function withTypes(path: readonly string[], value: CdaValue): CdaValue {
  if (isList(value)) return value.map((one) => withTypes(path, one));
  if (!isNode(value)) return value;
  const parent = elementNamed(path[path.length - 1]);
  const out: Node = {};
  for (const [key, child] of Object.entries(value)) {
    const baseType = isTemplateKey(key) ? undefined : ((parent === undefined ? undefined : BASE_TYPE[`${parent} ${key}`]) ?? BASE_TYPE[key]);
    if (baseType === undefined) out[key] = withTypes([...path, key], child);
    else out[key] = isList(child) ? child.map((one) => typeMarked(one, baseType)) : typeMarked(child, baseType);
  }
  return out;
}

/** The `ClinicalDocument` of a C-CDA as nodes. `text` is the document decoded as UTF-8, whatever encoding it declares. */
export async function cdaDocument(text: string): Promise<CdaNode> {
  const source = prepared(text);
  const root = await xmlTree(source);
  const reading: Reading = { source, offsets: textStartOffsets(source), ids: new Map() };
  const [first] = items([root], undefined, reading);
  if (first === undefined || typeof first === "string") throw new Error("the document has no root element");
  const tree = withTypes(["ClinicalDocument"], collapsed(templated(first[1]), []));
  return isNode(tree) ? tree : {};
}
