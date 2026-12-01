import { isTemplateKey, templateKey, templateOf, type CdaNode } from "../cda/tree.ts";
import { mapped, sequence } from "./engine.ts";
import { DEFAULT_SECTION, HEADER, SECTIONS } from "./rules.ts";
import type { Step, Tree, Value } from "./types.ts";

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const given = (value: Value): boolean => value !== null && value !== undefined && value !== false;
const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);

type Replacement = (node: Value) => Value;

function renamed(from: string, to: string): Replacement {
  return (node) => {
    const found = get(node, from);
    return given(found) ? { [to]: found } : node;
  };
}

const entry = (template: string): string => `entry.${template}`;
const OLD_ORGANIZER = "2.16.840.1.113883.10.20.1.32";
const OLD_VITALS_ORGANIZER = "2.16.840.1.113883.10.20.1.35";
const OLD_OBSERVATION = templateKey("2.16.840.1.113883.10.20.1.31");
const OLD_CONCERN_ACT = "2.16.840.1.113883.10.20.1.27";

/** Templates of C32, the predecessor of C-CDA, read as the C-CDA templates that took their place. */
const C32_TEMPLATES: readonly (readonly [readonly string[], Replacement])[] = [
  [[templateKey("ResultsSectionentriesoptionalV3"), entry(OLD_ORGANIZER), "*", "component", "*"], renamed(OLD_OBSERVATION, templateKey("ResultObservationV3"))],
  [[templateKey("ResultsSectionentriesoptionalV3")], renamed(entry(OLD_ORGANIZER), entry("ResultOrganizerV3"))],
  [[templateKey("VitalSignsSectionentriesoptional"), entry(OLD_VITALS_ORGANIZER), "*", "component", "*"], renamed(OLD_OBSERVATION, templateKey("VitalSignObservationV2"))],
  [[templateKey("VitalSignsSectionentriesoptional")], renamed(entry(OLD_VITALS_ORGANIZER), entry("VitalSignsOrganizerV3"))],
  [[templateKey("AllergiesandIntolerancesSectioner")], renamed(entry(OLD_CONCERN_ACT), entry("AllergyConcernActV3"))],
  [
    [templateKey("AllergiesandIntolerancesSectioner"), entry("AllergyConcernActV3"), "*"],
    renamed("entryRelationship.2.16.840.1.113883.10.20.1.18", "entryRelationship.AllergyIntoleranceObservationV2"),
  ],
  [[templateKey("ProblemSectionentriesrequiredV3")], renamed(entry(OLD_CONCERN_ACT), entry("ProblemConcernActV3"))],
  [[templateKey("ProblemSectionentriesrequiredV3"), entry("ProblemConcernActV3"), "*"], renamed("entryRelationship.2.16.840.1.113883.10.20.1.28", "entryRelationship.ProblemObservationV3")],
];
const KEPT = ["_id", "code", "title", "text", "templateId"];

function replacedAt(node: Value, path: readonly string[], at: number, replacement: Replacement): Value {
  const key = path[at];
  if (key === undefined) return isList(node) ? node.map(replacement) : replacement(node);
  if (key === "*") {
    const all = (isList(node) ? node : []).map((item) => replacedAt(item, path, at + 1, replacement));
    return all.length === 0 ? null : all;
  }
  const next = isList(node) ? node.map((item) => get(item, key)) : get(node, key);
  if (isList(node)) throw new Error("a list where a section's field was expected");
  return { ...(isTree(node) ? node : {}), [key]: replacedAt(next, path, at + 1, replacement) };
}

function withoutC32Templates(section: Value): Value {
  const key = isTree(section) ? Object.keys(section)[0] : undefined;
  if (key === undefined || !isTemplateKey(key)) return section;
  const replaced = C32_TEMPLATES.reduce<Value>((acc, [path, replacement]) => replacedAt(acc, path, 0, replacement), section);
  const own = get(section, key);
  const kept = Object.fromEntries(KEPT.filter((field) => isTree(own) && Object.hasOwn(own, field)).map((field) => [field, get(own, field)]));
  const after = get(replaced, key);
  return { [key]: { ...kept, ...(isTree(after) ? after : {}) } };
}

function withSection(composition: Tree, section: Value): Tree {
  const key = (isTree(section) ? Object.keys(section).find(isTemplateKey) : undefined) ?? "section";
  const data = get(section, key);
  const title = get(data, "title");
  const own = isTemplateKey(key) ? SECTIONS[templateOf(key)] : undefined;
  const path: Step[] = [get(title, "-content") as Step];
  const entries = mapped(own?.rules ?? DEFAULT_SECTION, {}, data, path, {});
  const text = get(data, "text");
  const converted: Tree = {
    title,
    text: isList(text) ? (text[0] ?? null) : null,
    "ext/entries-required": own?.entriesRequired === undefined ? null : [{ value: { boolean: own.entriesRequired } }],
    entry: get(entries, "entry"),
    code: get(data, "code"),
  };
  const before = get(composition, "section");
  return { ...composition, section: [...(isList(before) ? before : []), converted] };
}

function asSequences(value: Value): void {
  if (isList(value)) {
    sequence(value);
    for (const item of value) asSequences(item);
  } else if (isTree(value)) {
    for (const item of Object.values(value)) asSequences(item);
  }
}

/** The sections of a document, each under the name of its template. */
export function sectionsOf(document: CdaNode): readonly Value[] {
  const component = get(document, "component");
  const body = get(get(isList(component) ? component[0] : null, "structuredBody"), "component");
  return (isList(body) ? body : []).map(withoutC32Templates);
}

/**
 * The document as one Composition that holds, nested where it refers to them, every resource the mappings make of it.
 * Values are still as the document wrote them; `convertedTypes` turns them into FHIR ones.
 */
export function compositionOf(document: CdaNode): Value {
  asSequences(document);
  const composition = sectionsOf(document).reduce<Tree>(withSection, { resourceType: "Composition", id: "composition", status: "final" });
  return mapped(HEADER, composition, document, ["HEADER"], {});
}
