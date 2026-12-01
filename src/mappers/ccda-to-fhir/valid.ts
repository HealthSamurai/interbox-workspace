import type { Tree, Value } from "./rules/types.ts";

/** One change made to a resource so that it is valid FHIR R4. */
export interface Repair {
  readonly resourceType: string;
  readonly id: string;
  readonly fix: string;
}

const VERIFICATION_SYSTEMS: Record<string, string> = {
  Condition: "http://terminology.hl7.org/CodeSystem/condition-ver-status",
  AllergyIntolerance: "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
};
const STILL_PRESENT = new Set(["active", "recurrence", "relapse"]);
const DATA_ABSENT = "http://hl7.org/fhir/StructureDefinition/data-absent-reason";
const ESCAPED: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;" };
const DATE_CHARS = 10;
const DATE = /^(\d{4})-(\d{2})(?:-(\d{2})(T.*)?)?$/;

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;
const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);
const items = (value: Value): readonly Value[] => (isList(value) ? value : []);
const without = (tree: Tree, key: string): Tree => Object.fromEntries(Object.entries(tree).filter(([own]) => own !== key));

const REMOVED = Symbol("removed");
type Cleaned = Value | typeof REMOVED;
type Note = (fix: string) => void;

function endsBeforeStart(start: Value, end: Value): boolean {
  if (typeof start !== "string" || typeof end !== "string") return false;
  if (start.length > DATE_CHARS && end.length > DATE_CHARS) {
    const [from, to] = [Date.parse(start), Date.parse(end)];
    return !Number.isNaN(from) && !Number.isNaN(to) && to < from;
  }
  const shared = Math.min(start.length, end.length, DATE_CHARS);
  return end.slice(0, shared) < start.slice(0, shared);
}

function possibleDate(text: string, note: Note): Cleaned {
  const found = DATE.exec(text);
  if (found === null) return text;
  const [, year, month, day] = found;
  if (year === "0000") {
    note("removed a date in the year 0000");
    return REMOVED;
  }
  if (Number(month) < 1 || Number(month) > 12) {
    note("cut a date with an impossible month down to its year");
    return year!;
  }
  if (day === undefined) return text;
  const last = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (Number(day) >= 1 && Number(day) <= last) return text;
  note("cut a date with an impossible day down to its month");
  return `${year}-${month}`;
}

function cleaned(node: Value, note: Note): Cleaned {
  if (isNil(node)) return REMOVED;
  if (typeof node === "string") return possibleDate(node, note);
  if (isList(node)) {
    const kept = node.map((item) => cleaned(item, note)).filter((item): item is Value => item !== REMOVED);
    return kept.length === 0 ? REMOVED : kept;
  }
  if (!isTree(node)) return node;
  let out: Tree = {};
  for (const [key, value] of Object.entries(node)) {
    const own = cleaned(value, note);
    if (own === REMOVED) continue;
    if (key.startsWith("fhir/")) {
      if (key === "fhir/value" && Object.keys(node).length === 1) {
        note("unwrapped a primitive value");
        return own;
      }
      continue;
    }
    if (key === "uri" && typeof own === "string" && !Object.hasOwn(node, "reference")) {
      note("wrote a reference as reference, not uri");
      out = { ...out, reference: own };
    } else out = { ...out, [key]: own };
  }
  if (endsBeforeStart(out["start"], out["end"])) {
    note("removed the end of a period that ended before it started");
    out = without(out, "end");
  }
  return Object.keys(out).length === 0 ? REMOVED : out;
}

function withVerificationStatus(resource: Tree, type: string, note: Note): Tree {
  const status = resource["verificationStatus"];
  const system = VERIFICATION_SYSTEMS[type];
  if (typeof status !== "string" || system === undefined) return resource;
  note("wrote verificationStatus as a CodeableConcept");
  return { ...resource, verificationStatus: { coding: [{ system, code: status }] } };
}

function withAbatedStatus(resource: Tree, note: Note): Tree {
  const abated = Object.keys(resource).some((key) => key.startsWith("abatement"));
  const status = resource["clinicalStatus"];
  const codings = items(get(status, "coding"));
  const stillPresent = (coding: Value): boolean => STILL_PRESENT.has(String(get(coding, "code")));
  if (!abated || !isTree(status) || !codings.some(stillPresent)) return resource;
  note("set clinicalStatus to inactive on a condition that has an abatement");
  const inactive = codings.map((coding) => (stillPresent(coding) && isTree(coding) ? { ...without(coding, "display"), code: "inactive" } : coding));
  return { ...resource, clinicalStatus: { ...without(status, "text"), coding: inactive } };
}

function withName(resource: Tree, note: Note): Tree {
  if (given(resource["name"]) || given(resource["identifier"])) return resource;
  note("named an organization that had neither a name nor an identifier Unknown");
  return { ...resource, name: "Unknown" };
}

function withoutHomeTelecom(resource: Tree, note: Note): Tree {
  const telecom = items(resource["telecom"]);
  if (!telecom.some((point) => get(point, "use") === "home")) return resource;
  note("removed the use home from an organization's telecom");
  return { ...resource, telecom: telecom.map((point) => (get(point, "use") === "home" && isTree(point) ? without(point, "use") : point)) };
}

function withOccurrence(resource: Tree, note: Note): Tree {
  if (Object.keys(resource).some((key) => key.startsWith("occurrence"))) return resource;
  note("marked the missing occurrence of an immunization as unknown");
  return { ...resource, occurrenceString: "unknown" };
}

function withSections(resource: Tree, note: Note): Tree {
  const sections = items(resource["section"]).flatMap((section) => {
    if (given(get(section, "text")) || given(get(section, "entry")) || given(get(section, "section"))) return [section];
    const title = get(section, "title");
    if (typeof title !== "string") {
      note("removed a section with no title, text or entries");
      return [];
    }
    note("gave a section with no text or entries its title as text");
    const div = `<div xmlns="http://www.w3.org/1999/xhtml">${title.replace(/[<>&]/g, (char) => ESCAPED[char]!)}</div>`;
    return [{ ...(isTree(section) ? section : {}), text: { status: "generated", div } }];
  });
  const withAll = sections.length === 0 ? without(resource, "section") : { ...resource, section: sections };
  if (given(withAll["author"])) return withAll;
  note("marked the missing author of the document as unknown");
  return { ...withAll, author: [{ extension: [{ url: DATA_ABSENT, valueCode: "unknown" }] }] };
}

function repaired(resource: Value, repairs: Repair[]): Value {
  const resourceType = String(get(resource, "resourceType") ?? "");
  const id = String(get(resource, "id") ?? "");
  const note: Note = (fix) => {
    repairs.push({ resourceType, id, fix });
  };
  const clean = cleaned(resource, note);
  if (clean === REMOVED || !isTree(clean)) return resource;
  let out = withVerificationStatus(clean, resourceType, note);
  if (resourceType === "Condition") out = withAbatedStatus(out, note);
  if (resourceType === "Organization") out = withoutHomeTelecom(withName(out, note), note);
  if (resourceType === "Immunization") out = withOccurrence(out, note);
  if (resourceType === "Composition") out = withSections(out, note);
  return out;
}

/** The bundle with what is not valid FHIR R4 in it repaired, and what was changed. */
export function validBundle(bundle: Value): { bundle: Value; repairs: Repair[] } {
  const repairs: Repair[] = [];
  if (!isTree(bundle)) return { bundle, repairs };
  const entries = items(bundle["entry"]).map((entry) => (isTree(entry) ? { ...entry, resource: repaired(entry["resource"], repairs) } : entry));
  return { bundle: { ...bundle, entry: entries }, repairs };
}
