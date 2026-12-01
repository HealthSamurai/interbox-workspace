import { sequence } from "../rules/engine.ts";
import { isBlank, trimmed as withoutEdges } from "../text.ts";
import type { Tree, Value } from "../rules/types.ts";
import { ADDRESS_USE, CODE_SYSTEM_URL, NAME_USE, OID_URL, SUFFIX_QUALIFIERS, TELECOM_SYSTEM, TELECOM_USE } from "./codes.ts";

/** A value that cannot be read as the type its field takes. The field is then left out. */
export class Unconvertible extends Error {}

type Conversion = (node: Value) => Value;

const NULL_FLAVOR_SYSTEM = "http://terminology.hl7.org/CodeSystem/v3-NullFlavor";
const EVENT_TIMING_SYSTEM = "http://terminology.hl7.org/CodeSystem/v3-GTSAbbreviation";
const DECIMAL = /^[-+]?(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|NaN|Infinity)[fFdD]?$/;
const INTEGER = /^([-+]?)(?:(0)|([1-9][0-9]*)|0[xX]([0-9A-Fa-f]+)|0([0-7]+)|([1-9][0-9]?)[rR]([0-9A-Za-z]+)|0[0-9]+)(N)?$/;
const FLOATING = /^([-+]?[0-9]+(\.[0-9]*)?([eE][-+]?[0-9]+)?)(M)?$/;
const TOKEN_END = /[\s,()[\]{}";]/;
const COMPARATOR = />=|<=|<|>/;

const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
/** What the source counts as a value: anything but a missing one and `false`. An empty string counts. */
const given = (value: Value): boolean => !isNil(value) && value !== false;
const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);
const at = (node: Value, ...path: string[]): Value => path.reduce<Value>((found, key) => get(found, key), node);
const or = (...values: Value[]): Value => values.find(given) ?? values[values.length - 1] ?? null;
const items = (value: Value): readonly Value[] => (isList(value) ? value : []);
const trimmed = (text: string): string => text.replace(/^[\u0000- ]+|[\u0000- ]+$/g, "");
const shown = (value: Value): string => (isNil(value) ? "" : String(value));
const without = (node: Value, key: string): Value => {
  if (!isTree(node)) return node;
  const { [key]: _, ...rest } = node;
  return rest;
};

function decimal(text: Value): number {
  if (typeof text !== "string") throw new Unconvertible("a number is missing");
  const own = trimmed(text);
  if (own === "" || !DECIMAL.test(own)) throw new Unconvertible(`not a number: ${own}`);
  return Number(own.replace(/[fFdD]$/, ""));
}

function wholeNumber(value: Value): Value {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !/^[-+]?\d+$/.test(value)) throw new Unconvertible(`not a whole number: ${shown(value)}`);
  return Number(value);
}

function decimalOrNothing(value: Value): Value {
  if (isNil(value)) return null;
  const own = trimmed(shown(value));
  return DECIMAL.test(own) ? Number(own.replace(/[fFdD]$/, "")) : null;
}

function literalNumber(token: string): number | undefined {
  const integer = INTEGER.exec(token);
  if (integer) {
    const [, sign, zero, plain, hex, octal, radix, digits] = integer;
    if (zero !== undefined) return 0;
    const magnitude = plain !== undefined ? Number(plain) : hex !== undefined ? Number.parseInt(hex, 16) : octal !== undefined ? Number.parseInt(octal, 8) : radix !== undefined ? Number.parseInt(digits!, Number(radix)) : Number.NaN;
    if (Number.isNaN(magnitude)) throw new Unconvertible(`not a number: ${token}`);
    return sign === "-" ? -magnitude : magnitude;
  }
  const floating = FLOATING.exec(token);
  return floating ? Number(floating[1]) : undefined;
}

/**
 * The value of a quantity as the source reads it: the first word of the text, as a number where it is written as one.
 * A leading zero makes it octal, and a word that starts as a number and is not one is refused.
 */
function looseValue(text: Value): Value {
  if (isNil(text)) return null;
  if (typeof text !== "string") throw new Unconvertible("a value is not text");
  if (isBlank(text.replaceAll(",", " "))) return null;
  const start = text.search(/[^\s,]/);
  let end = start;
  while (end < text.length && !TOKEN_END.test(text[end]!)) end++;
  const token = text.slice(start, end);
  if (token === "") throw new Unconvertible(`not a value: ${text}`);
  if (token === "nil") return null;
  if (token === "true" || token === "false") return token === "true";
  if (/^[-+]?[0-9]/.test(token)) {
    const number = literalNumber(token);
    if (number === undefined) throw new Unconvertible(`not a number: ${token}`);
    return number;
  }
  if (token.startsWith("#") || token.startsWith("\\")) throw new Unconvertible(`not a value: ${token}`);
  return token;
}

/** A value marked as not given, other than as unknown or as "other". */
export function hasNullFlavor(node: Value): boolean {
  const flavor = get(node, "-nullFlavor");
  return given(flavor) && flavor !== "UNK" && flavor !== "OTH";
}

function offsetOf(sign: string, hours: string, minutes: string): string {
  const offset = `${sign}${hours}:${minutes}`;
  return offset === "+00:00" || offset === "-00:00" ? "Z" : offset;
}

/** A C-CDA timestamp as a FHIR date or dateTime. A time with no zone is read as UTC. */
export function dateOf(stamp: Value): Value {
  if (typeof stamp !== "string") throw new Unconvertible("a timestamp is missing");
  const date = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
  const hours = stamp.slice(8, 10);
  if (/^\d{14}[-+]\d{4}$/.test(stamp)) return `${date}T${hours}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}${offsetOf(stamp.slice(14, 15), stamp.slice(15, 17), stamp.slice(17, 19))}`;
  if (/^\d{12}[-+]\d{4}$/.test(stamp)) return `${date}T${hours}:${stamp.slice(10, 12)}:00${offsetOf(stamp.slice(12, 13), stamp.slice(13, 15), stamp.slice(15, 17))}`;
  if (/^\d{10}[-+]\d{4}$/.test(stamp)) return `${date}T${hours}:00:00${offsetOf(stamp.slice(10, 11), stamp.slice(11, 13), stamp.slice(13, 15))}`;
  if (/^\d{14}$/.test(stamp)) return `${date}T${hours}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}Z`;
  if (/^\d{12}$/.test(stamp)) return `${date}T${hours}:${stamp.slice(10, 12)}:00Z`;
  if (/^\d{10}$/.test(stamp)) return `${date}T${hours}:00:00Z`;
  if (/^\d{8}$/.test(stamp)) return date;
  if (/^\d{6}$/.test(stamp)) return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}`;
  if (/^\d{4}$/.test(stamp)) return stamp;
  return null;
}

/** The date of a timestamp, or of the start of an interval when it has one, else of its end. */
function date(node: Value): Value {
  const bound = or(at(node, "low", "-value"), at(node, "high", "-value"));
  if (given(or(get(node, "-nullFlavor"), at(node, "low", "-nullFlavor"), at(node, "high", "-nullFlavor")))) return null;
  if (given(get(node, "-value"))) return dateOf(get(node, "-value"));
  if (given(bound)) return dateOf(bound);
  if (typeof node === "string") return isBlank(node) ? node : dateOf(node);
  return null;
}

const startOf = (node: Value): Value => or(at(node, "low", "-value"), get(node, "low"));
const endOf = (node: Value): Value => or(at(node, "high", "-value"), get(node, "high"));
const bounds = (node: Value): Tree => ({ start: date(startOf(node)), end: date(endOf(node)) });

function period(node: Value): Value {
  if (hasNullFlavor(node)) return null;
  if (given(get(node, "-value"))) return { start: date(get(node, "-value")) };
  return {
    ...(given(at(node, "low", "-value")) ? { start: date(startOf(node)) } : {}),
    ...(given(at(node, "high", "-value")) ? { end: date(endOf(node)) } : {}),
  };
}

function suffixOf(part: Value): Value {
  const qualifier = get(part, "-qualifier");
  return typeof qualifier === "string" && SUFFIX_QUALIFIERS.has(qualifier) ? get(part, "-content") : null;
}

function humanName(name: Value): Value {
  if (hasNullFlavor(name)) return null;
  const parts = items(get(name, "given"));
  const givenNames = parts
    .filter((part) => !given(get(part, "-nullFlavor")) && !given(suffixOf(part)))
    .map((part) => get(part, "-content"))
    .filter((content) => !isNil(content));
  const born = parts.some((part) => get(part, "-qualifier") === "BR");
  const use = get(name, "-use");
  const suffixes = [...parts.map(suffixOf).filter((suffix) => !isNil(suffix)), at(name, "suffix", "-content")].filter((suffix) => !isNil(suffix));
  const family = or(at(name, "family", "-content"), get(name, "-content"));
  const prefixes = items(get(name, "prefix"))
    .map((prefix) => get(prefix, "-content"))
    .filter((content) => !isNil(content));
  if (givenNames.length === 0 && !given(family)) return null;
  return {
    given: givenNames.length === 0 ? null : givenNames,
    family,
    prefix: prefixes.length === 0 ? null : sequence(prefixes),
    use: born ? "old" : typeof use === "string" && Object.hasOwn(NAME_USE, use) ? NAME_USE[use] : "official",
    suffix: suffixes.length === 0 ? null : sequence(suffixes),
    period: bounds(get(name, "validTime")),
  };
}

function timing(node: Value): Value {
  const decimalAt = (...path: string[]): Value => decimalOrNothing(at(node, ...path));
  if (given(at(node, "period", "-value"))) return { repeat: { periodUnit: at(node, "period", "-unit"), count: 1, period: decimalAt("period", "-value") } };
  if (given(get(node, "-value"))) return { event: date(get(node, "-value")) };
  if (given(at(node, "event", "-code"))) return { code: codeableConcept(get(node, "event")) };
  if (given(at(node, "period", "high", "-value"))) {
    return { repeat: { periodUnit: at(node, "period", "low", "-unit"), period: decimalAt("period", "low", "-value"), periodMax: decimalAt("period", "high", "-value") } };
  }
  if (given(at(node, "phase", "low", "-value"))) {
    return {
      repeat: {
        durationUnit: at(node, "phase", "width", "-unit"),
        duration: decimalAt("phase", "width", "-value"),
        period: decimalAt("period", "low", "-value"),
        periodUnit: at(node, "period", "low", "-unit"),
      },
    };
  }
  return null;
}

function lastOperand(value: string): Value {
  const parts = value.split(/>=|<=|<|>/);
  while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  return parts.length === 0 ? null : parts[parts.length - 1];
}

function quantity(pq: Value): Value {
  if (hasNullFlavor(pq)) return null;
  const value = get(pq, "-value");
  const unit = get(pq, "-unit");
  const translation = get(pq, "translation");
  if (given(translation)) {
    const first = items(translation)[0] ?? null;
    let number: Value = null;
    try {
      number = decimal(value);
    } catch (error) {
      if (!(error instanceof Unconvertible)) throw error;
    }
    if (!given(number)) number = isNil(get(first, "-value")) ? null : looseValue(get(first, "-value"));
    return { value: number, unit: or(at(first, "originalText", "-content"), get(first, "-displayName"), "1") };
  }
  if (!given(value)) return null;
  const own = shown(value);
  const comparator = COMPARATOR.exec(own)?.[0] ?? null;
  const inclusive = get(pq, "-inclusive");
  const high = given(get(pq, "high?"));
  return {
    value: looseValue(lastOperand(own)),
    ...(given(unit) ? { unit } : {}),
    ...(given(comparator) ? { comparator } : isNil(inclusive) ? {} : { comparator: inclusive === "true" ? (high ? "<=" : ">=") : high ? "<" : ">" }),
  };
}

const simpleQuantity: Conversion = (node) => without(quantity(node), "comparator");

function bound(node: Value, high: boolean): Value {
  return without(quantity({ ...(isTree(node) ? node : {}), "high?": high }), "comparator");
}

const namesItsType = new WeakSet<object>();

/** An interval of quantities as a range, or as one quantity when it gives a value and no bounds; the answer says which, as `{ Range }` or `{ Quantity }`. */
function rangeOrQuantity(node: Value): Value {
  const low = get(node, "low");
  const high = get(node, "high");
  let out: Tree | null = null;
  if (given(high) || given(low)) out = { Range: { low: bound(low, false), high: bound(high, true) } };
  else if (!hasNullFlavor(node) && (given(get(node, "-unit")) || given(get(node, "-value")))) {
    const value = get(node, "-value");
    const own = isNil(value) ? null : shown(value);
    out = { Quantity: { unit: get(node, "-unit"), value: own === null || own === "" ? null : decimal(own) } };
  }
  if (out !== null) namesItsType.add(out);
  return out;
}

const realBound = (node: Value): Value => (given(get(node, "-value")) ? { value: decimal(get(node, "-value")) } : null);

/** The FHIR system of a code system or an identifier root. One the tables do not name is written as `urn:oid:` and the OID. */
function systemOf(oid: Value): string {
  const known = typeof oid === "string" ? (Object.hasOwn(CODE_SYSTEM_URL, oid) ? CODE_SYSTEM_URL[oid] : Object.hasOwn(OID_URL, oid) ? OID_URL[oid] : undefined) : undefined;
  return known ?? `urn:oid:${shown(oid)}`;
}

const coding = (node: Value): Tree => ({ code: get(node, "-code"), display: get(node, "-displayName"), system: systemOf(get(node, "-codeSystem")) });

function codeableConcept(node: Value): Value {
  const translation = get(node, "translation");
  const translations = items(translation);
  if (!translations.some((one) => given(get(one, "-code"))) && !given(get(node, "-code"))) {
    const names = isNil(translation)
      ? null
      : translations
          .filter((one) => given(get(one, "-displayName")))
          .map((one) => shown(get(one, "-displayName")))
          .join(" ");
    return { coding: [{ system: NULL_FLAVOR_SYSTEM, code: "UNK", display: or(get(node, "-displayName"), names, "Unknown") }], text: "Unknown" };
  }
  const label = or(at(node, "originalText", "-content"), get(node, "-displayName"));
  const codings = [coding(node), ...(given(translation) ? translations.map(coding) : [])].filter((one) => given(one["code"]));
  if (codings.length === 0) return { text: label };
  return { text: label, coding: codings.map((one) => (given(one["display"]) ? one : { ...one, display: one["code"] })) };
}

const firstCoding: Conversion = (node) => items(get(codeableConcept(node), "coding"))[0] ?? null;
const code: Conversion = (node) => or(get(node, "fhir/value"), get(items(get(codeableConcept(node), "coding"))[0] ?? null, "code"));

function identifier(node: Value): Value {
  return {
    value: get(node, "-extension"),
    "ext/cda-assigning-authority-name": [{ value: { string: get(node, "-assigningAuthorityName") } }],
    system: systemOf(get(node, "-root")),
  };
}

function address(node: Value): Value {
  const usable = bounds(get(node, "useablePeriod"));
  const use = get(node, "-use");
  const out: Tree = {
    line: items(get(node, "streetAddressLine")).map((line) => get(line, "-content")),
    use: given(usable["end"]) ? "old" : typeof use === "string" && Object.hasOwn(ADDRESS_USE, use) ? ADDRESS_USE[use] : null,
    city: at(node, "city", "-content"),
    state: at(node, "state", "-content"),
    postalCode: at(node, "postalCode", "-content"),
    country: at(node, "country", "-content"),
  };
  return given(usable["start"]) || given(usable["end"]) ? { ...out, period: usable } : out;
}

function attachment(node: Value): Value {
  const content = get(node, "-content");
  if (typeof content !== "string") throw new Unconvertible("an attachment has no content");
  return { data: withoutEdges(content), contentType: get(node, "-mediaType") };
}

function contactPoint(node: Value): Value {
  const value = get(node, "-value");
  if (typeof value !== "string") return null;
  const colon = value.indexOf(":");
  const scheme = colon < 0 ? value : value.slice(0, colon);
  const use = get(node, "-use");
  return {
    system: Object.hasOwn(TELECOM_SYSTEM, scheme) ? TELECOM_SYSTEM[scheme] : "phone",
    value: colon < 0 ? scheme : value.slice(colon + 1),
    use: typeof use === "string" && Object.hasOwn(TELECOM_USE, use) ? TELECOM_USE[use] : null,
  };
}

/** The reference range of a lab result, read from the type its value declares. */
function referenceRange(node: Value): Value {
  const value = at(node, "observationRange", "value");
  const type = get(value, "-xsi:type");
  if (type === "CO") {
    const concept = codeableConcept(value);
    return { type: concept, text: or(get(concept, "text"), get(items(get(concept, "coding"))[0] ?? null, "display")) };
  }
  if (type === "ED" || type === "ST") return { text: get(value, "-content") };
  if (type === "IVL_PQ" || type === "IVL_REAL") return get(rangeOrQuantity(value), "Range");
  throw new Unconvertible("a reference range of a type that is not read");
}

const timestamp: Conversion = (node) => date(get(node, "-value"));
const content: Conversion = (node) => get(node, "-content");
const fixed: Conversion = (node) => get(node, "fhir/value");
const wholeValue: Conversion = (node) => (isNil(get(node, "-value")) ? null : wholeNumber(get(node, "-value")));
const refused: Conversion = () => {
  throw new Unconvertible("a value that is not converted");
};

/** What each C-CDA data type converts to. Where a field takes one of several types, the first here that it allows and that gives a value is taken. */
const CONVERSIONS: Readonly<Record<string, readonly (readonly [string, Conversion])[]>> = {
  CE: [["CodeableConcept", codeableConcept], ["Coding", firstCoding]],
  CD: [["CodeableConcept", codeableConcept], ["Coding", firstCoding], ["code", code]],
  CS: [["code", code], ["CodeableConcept", codeableConcept]],
  CO: [["CodeableConcept", codeableConcept]],
  TEL: [["ContactPoint", contactPoint]],
  TS: [
    ["dateTime", timestamp],
    [
      "instant",
      (node) => {
        const found = timestamp(node);
        return typeof found === "string" && found.length === 10 ? `${found}T00:00:00Z` : found;
      },
    ],
    ["date", (node) => date(typeof get(node, "-value") === "string" ? (get(node, "-value") as string).slice(0, 8) : "")],
    ["Period", period],
  ],
  ED: [["string", (node) => or(get(node, "-value"), get(node, "-content"))], ["Attachment", attachment]],
  BL: [["boolean", (node) => given(get(node, "-value"))]],
  ST: [["string", content]],
  SC: [["string", content]],
  II: [["Identifier", identifier], ["string", (node) => get(node, "-root")]],
  IVL_TS: [
    ["Period", period],
    ["Timing", (node) => ({ bounds: { Range: { low: at(node, "low", "-value"), high: at(node, "high", "-value") } } })],
    ["dateTime", date],
    ["date", date],
  ],
  SXCM_TS: [["dateTime", timestamp], ["Timing", () => null]],
  EIVL_TS: [["Timing", (node) => ({ repeat: { offset: at(node, "offset", "-value") }, code: { coding: [{ code: at(node, "event", "-code"), system: EVENT_TIMING_SYSTEM }] } })]],
  IVL_PQ: [["Range", rangeOrQuantity], ["Quantity", quantity], ["SimpleQuantity", simpleQuantity], ["decimal", quantity]],
  IVL_REAL: [["Range", (node) => ({ low: realBound(get(node, "low")), high: realBound(get(node, "high")) })]],
  PIVL_TS: [["Timing", timing]],
  PQ: [["Quantity", quantity], ["SimpleQuantity", simpleQuantity]],
  EN: [["HumanName", humanName], ["string", content]],
  AD: [["Address", address]],
  INT: [["integer", wholeValue], ["positiveInt", wholeValue]],
  REAL: [["Quantity", quantity], ["SimpleQuantity", simpleQuantity]],
  "StrucDoc.Text": [
    ["Narrative", (node) => ({ div: or(get(node, "-content"), "<content></content>"), status: "generated" })],
    ["string", content],
    ["Annotation", (node) => ({ text: get(node, "-content") })],
  ],
  "*ReferenceRange*": [["*ReferenceRange*", referenceRange]],
  ANY: [["CodeableConcept", codeableConcept]],
};

/** What a value with no C-CDA type converts to: an attribute, a constant, or an element the type table does not know. */
const UNTYPED: readonly (readonly [string, Conversion])[] = [
  ["string", (node) => or(get(node, "-content"), get(node, "-value"), get(node, "value"), get(node, "fhir/value"), get(node, "-nullFlavor"))],
  ["CodeableConcept", codeableConcept],
  ["positiveInt", (node) => (isNil(get(node, "fhir/value")) ? null : wholeNumber(get(node, "fhir/value")))],
  ["dateTime", timestamp],
  ["uri", fixed],
  ["url", fixed],
  ["Coding", firstCoding],
  ["id", fixed],
  ["Annotation", (node) => ({ text: or(get(node, "-content"), at(node, "text", "-content")) })],
  ["xhtml", (node) => node],
  ["Dosage", refused],
  ["Narrative", refused],
  ["Period", period],
  ["Attachment", (node) => node],
  ["code", code],
  [
    "boolean",
    (node) => {
      const own = get(node, "value");
      if (given(own)) return own;
      const value = get(node, "fhir/value");
      return typeof value === "boolean" ? value : typeof value === "string" && value.toLowerCase() === "true";
    },
  ],
];

const MARKS = ["fhir/type", "fhir/choices", "fhir/polymorphic"];
const unmarked = (node: Tree, marks: readonly string[] = MARKS): Tree => Object.fromEntries(Object.entries(node).filter(([key]) => !marks.includes(key)));

function converted(node: Tree): Value {
  const cdaType = node["cda/type"];
  const fhirType = node["fhir/type"];
  if (isNil(cdaType) && fhirType === "Reference") return unmarked(node, ["fhir/type"]);
  const conversions = isNil(cdaType) ? UNTYPED : (typeof cdaType === "string" ? CONVERSIONS[cdaType] : undefined) ?? [];
  if (given(node["fhir/polymorphic"]) && !given(fhirType)) {
    const choices = node["fhir/choices"];
    if (!isList(choices)) throw new Unconvertible("a field of several types with no types to choose from");
    const candidates = conversions.filter(([type]) => choices.includes(type));
    if (candidates.length === 0) throw new Unconvertible(`nothing to convert ${shown(cdaType)} to`);
    for (const [type, conversion] of candidates) {
      const value = conversion(node);
      if (isNil(value)) continue;
      return typeof value === "object" && namesItsType.has(value) ? value : { [type]: value };
    }
    return null;
  }
  const conversion = conversions.find(([type]) => type === fhirType)?.[1];
  if (conversion === undefined) throw new Unconvertible(`no conversion of ${shown(cdaType)} to ${shown(fhirType)}`);
  return conversion(node);
}

function convertedOrNothing(node: Tree): Value {
  const cdaType = node["cda/type"];
  const fhirType = node["fhir/type"];
  try {
    if (cdaType === "const" || fhirType === "const") {
      if (fhirType === "const" && given(node["fhir/value"])) return node["fhir/value"];
      return unmarked(node, ["cda/type", ...MARKS]);
    }
    if (Object.hasOwn(node, "fhir/value") && isNil(node["fhir/value"])) return null;
    const result = converted(node);
    return isTree(result) ? unmarked(result) : result;
  } catch (error) {
    if (error instanceof Unconvertible) return null;
    throw error;
  }
}

/** The tree with every value that carries a C-CDA or a FHIR type converted to the FHIR type. A value that does not convert is left out. */
export function convertedTypes(node: Value): Value {
  if (isList(node)) return node.map(convertedTypes);
  if (!isTree(node)) return node;
  const converts = given(node["cda/type"]) || given(node["fhir/type"]) || given(node["fhir/polymorphic"]);
  const withoutTranslation = node["cda/type-annotation"] === "CD-without-text-textranslation";
  if (converts) {
    const result = convertedOrNothing(node);
    return withoutTranslation ? without(result, "translation") : result;
  }
  if (withoutTranslation) return without(node, "translation");
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, convertedTypes(value)]));
}
