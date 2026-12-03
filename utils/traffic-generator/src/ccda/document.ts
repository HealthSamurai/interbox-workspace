// One synthetic C-CDA R2.1 document: a US Realm header and five coded sections
// (problems, allergies, medications, results, vital signs). It imports nothing
// outside this package's own source, so the workspace's tests can run its
// output through the C-CDA mapper without the traffic generator's dependencies.
import type { GenContext } from "../gen/grammar/message-types.ts";
import type { Rng } from "../gen/rng.ts";
import { sampleWeighted } from "../gen/sample/sampler.ts";
import { ALLERGENS, CCDA_DOC_TYPES, MEDICATIONS, OID, PANELS, PROBLEMS, REACTIONS, VITALS, type Analyte } from "./catalog.ts";

type Attrs = Readonly<Record<string, string | undefined>>;

const ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export const escapeXml = (text: string): string => text.replace(/[&<>"]/g, (ch) => ESCAPES[ch]!);

/** An element. Children are already-built XML; text goes through {@link text}. */
function el(name: string, attrs: Attrs = {}, ...children: string[]): string {
  const written = Object.entries(attrs)
    .filter((pair): pair is [string, string] => pair[1] !== undefined)
    .map(([key, value]) => ` ${key}="${escapeXml(value)}"`)
    .join("");
  return children.length === 0 ? `<${name}${written}/>` : `<${name}${written}>${children.join("")}</${name}>`;
}
const text = (name: string, value: string, attrs: Attrs = {}): string => el(name, attrs, escapeXml(value));
const template = (root: string, extension?: string): string => el("templateId", { root, extension });
const code = (value: string, system: string, display?: string): string =>
  el("code", { code: value, codeSystem: system, displayName: display });

/** A stable OID arc for a source, so each source's ids sit under its own root. */
function arcOf(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 1_000_000;
  return hash + 1;
}

function count(rng: Rng, min: number, max: number): number {
  return min + rng.int(max - min + 1);
}

/** `n` distinct items, in a seeded order. */
function some<T>(rng: Rng, from: readonly T[], n: number): T[] {
  const pool = [...from];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) out.push(...pool.splice(rng.int(pool.length), 1));
  return out;
}

const pad = (n: number, width: number): string => String(n).padStart(width, "0");

/** A date `daysBack` days before the document's own date, as YYYYMMDD. */
function dayBefore(sendTime: string, daysBack: number): string {
  const at = new Date(Date.UTC(Number(sendTime.slice(0, 4)), Number(sendTime.slice(4, 6)) - 1, Number(sendTime.slice(6, 8))));
  at.setUTCDate(at.getUTCDate() - daysBack);
  return `${at.getUTCFullYear()}${pad(at.getUTCMonth() + 1, 2)}${pad(at.getUTCDate(), 2)}`;
}

function measured(rng: Rng, analyte: Analyte): string {
  // A tenth of results land outside the reference range, so some read abnormal.
  const span = analyte.high - analyte.low;
  const spread = rng.next() < 0.1 ? 1.5 : 1;
  const value = analyte.low + span / 2 + (rng.next() - 0.5) * span * spread;
  return Math.max(0, value).toFixed(analyte.digits);
}

interface Section {
  readonly template: string;
  readonly extension: string;
  readonly loinc: string;
  readonly display: string;
  readonly title: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly entries: readonly string[];
}

function section(part: Section): string {
  const head = el("thead", {}, el("tr", {}, ...part.headers.map((header) => text("th", header))));
  const body = el("tbody", {}, ...part.rows.map((row) => el("tr", {}, ...row.map((cell) => text("td", cell)))));
  return el(
    "component",
    {},
    el(
      "section",
      {},
      template(part.template),
      template(part.template, part.extension),
      code(part.loinc, OID.loinc, part.display),
      text("title", part.title),
      el("text", {}, el("table", {}, head, body)),
      ...part.entries.map((entry) => el("entry", { typeCode: "DRIV" }, entry)),
    ),
  );
}

interface Ids {
  /** Root for the ids of entries. */
  readonly root: string;
  /** Prefix that keeps an entry's id unique across documents. */
  readonly doc: string;
}

function problems(rng: Rng, ids: Ids, sendTime: string): string {
  const picked = some(rng, PROBLEMS, count(rng, 1, 3)).map((problem) => ({ problem, onset: dayBefore(sendTime, count(rng, 30, 3000)) }));
  return section({
    template: "2.16.840.1.113883.10.20.22.2.5.1",
    extension: "2015-08-01",
    loinc: "11450-4",
    display: "Problem list",
    title: "Problems",
    headers: ["Problem", "Onset"],
    rows: picked.map(({ problem, onset }) => [problem.display, onset]),
    entries: picked.map(({ problem, onset }, n) =>
      el(
        "act",
        { classCode: "ACT", moodCode: "EVN" },
        template("2.16.840.1.113883.10.20.22.4.3", "2015-08-01"),
        el("id", { root: ids.root, extension: `${ids.doc}-CONCERN-${n + 1}` }),
        code("CONC", OID.actClass),
        el("statusCode", { code: "active" }),
        el("effectiveTime", {}, el("low", { value: onset })),
        el(
          "entryRelationship",
          { typeCode: "SUBJ" },
          el(
            "observation",
            { classCode: "OBS", moodCode: "EVN" },
            template("2.16.840.1.113883.10.20.22.4.4", "2015-08-01"),
            el("id", { root: ids.root, extension: `${ids.doc}-PROBLEM-${n + 1}` }),
            code("55607006", OID.snomed, "Problem"),
            el("statusCode", { code: "completed" }),
            el("effectiveTime", {}, el("low", { value: onset })),
            el(
              "value",
              { "xsi:type": "CD", code: problem.snomed, codeSystem: OID.snomed, displayName: problem.display },
              el("translation", { code: problem.icd10, codeSystem: OID.icd10, displayName: problem.display }),
            ),
          ),
        ),
      ),
    ),
  });
}

function allergies(rng: Rng, ids: Ids, sendTime: string): string {
  const picked = some(rng, ALLERGENS, count(rng, 1, 2)).map((allergen) => ({
    allergen,
    reaction: rng.pick(REACTIONS),
    onset: dayBefore(sendTime, count(rng, 200, 6000)),
  }));
  return section({
    template: "2.16.840.1.113883.10.20.22.2.6.1",
    extension: "2015-08-01",
    loinc: "48765-2",
    display: "Allergies and adverse reactions Document",
    title: "Allergies and Intolerances",
    headers: ["Substance", "Reaction", "Onset"],
    rows: picked.map(({ allergen, reaction, onset }) => [allergen.display, reaction.display, onset]),
    entries: picked.map(({ allergen, reaction, onset }, n) =>
      el(
        "act",
        { classCode: "ACT", moodCode: "EVN" },
        template("2.16.840.1.113883.10.20.22.4.30", "2015-08-01"),
        el("id", { root: ids.root, extension: `${ids.doc}-ALLERGY-CONCERN-${n + 1}` }),
        code("CONC", OID.actClass),
        el("statusCode", { code: "active" }),
        el("effectiveTime", {}, el("low", { value: onset })),
        el(
          "entryRelationship",
          { typeCode: "SUBJ" },
          el(
            "observation",
            { classCode: "OBS", moodCode: "EVN" },
            template("2.16.840.1.113883.10.20.22.4.7", "2014-06-09"),
            el("id", { root: ids.root, extension: `${ids.doc}-ALLERGY-${n + 1}` }),
            code("ASSERTION", OID.actCode),
            el("statusCode", { code: "completed" }),
            el("effectiveTime", {}, el("low", { value: onset })),
            el("value", { "xsi:type": "CD", code: "416098002", codeSystem: OID.snomed, displayName: "Allergy to drug" }),
            el(
              "participant",
              { typeCode: "CSM" },
              el(
                "participantRole",
                { classCode: "MANU" },
                el("playingEntity", { classCode: "MMAT" }, code(allergen.rxnorm, OID.rxnorm, allergen.display)),
              ),
            ),
            el(
              "entryRelationship",
              { typeCode: "MFST", inversionInd: "true" },
              el(
                "observation",
                { classCode: "OBS", moodCode: "EVN" },
                template("2.16.840.1.113883.10.20.22.4.9", "2014-06-09"),
                el("id", { root: ids.root, extension: `${ids.doc}-REACTION-${n + 1}` }),
                code("ASSERTION", OID.actCode),
                el("statusCode", { code: "completed" }),
                el("effectiveTime", {}, el("low", { value: onset })),
                el("value", { "xsi:type": "CD", code: reaction.snomed, codeSystem: OID.snomed, displayName: reaction.display }),
              ),
            ),
          ),
        ),
      ),
    ),
  });
}

function medications(rng: Rng, ids: Ids, sendTime: string): string {
  const picked = some(rng, MEDICATIONS, count(rng, 1, 4)).map((medication) => ({ medication, start: dayBefore(sendTime, count(rng, 10, 1500)) }));
  return section({
    template: "2.16.840.1.113883.10.20.22.2.1.1",
    extension: "2014-06-09",
    loinc: "10160-0",
    display: "History of Medication use Narrative",
    title: "Medications",
    headers: ["Medication", "Directions", "Start"],
    rows: picked.map(({ medication, start }) => [medication.display, `${medication.dose} every ${medication.periodHours} hours by mouth`, start]),
    entries: picked.map(({ medication, start }, n) =>
      el(
        "substanceAdministration",
        { classCode: "SBADM", moodCode: "EVN" },
        template("2.16.840.1.113883.10.20.22.4.16", "2014-06-09"),
        el("id", { root: ids.root, extension: `${ids.doc}-MED-${n + 1}` }),
        el("statusCode", { code: "active" }),
        el("effectiveTime", { "xsi:type": "IVL_TS" }, el("low", { value: start })),
        el(
          "effectiveTime",
          { "xsi:type": "PIVL_TS", institutionSpecified: "true", operator: "A" },
          el("period", { value: String(medication.periodHours), unit: "h" }),
        ),
        el("routeCode", { code: "C38288", codeSystem: OID.route, displayName: "ORAL" }),
        el("doseQuantity", { value: String(medication.dose) }),
        el(
          "consumable",
          {},
          el(
            "manufacturedProduct",
            { classCode: "MANU" },
            template("2.16.840.1.113883.10.20.22.4.23", "2014-06-09"),
            el("manufacturedMaterial", {}, code(medication.rxnorm, OID.rxnorm, medication.display)),
          ),
        ),
      ),
    ),
  });
}

function observation(rng: Rng, ids: Ids, analyte: Analyte, at: string, kind: { template: string; extension: string; id: string; range: boolean }): { xml: string; value: string } {
  const value = measured(rng, analyte);
  const numeric = Number(value);
  const flag = numeric < analyte.low ? "L" : numeric > analyte.high ? "H" : "N";
  return {
    value,
    xml: el(
      "component",
      {},
      el(
        "observation",
        { classCode: "OBS", moodCode: "EVN" },
        template(kind.template, kind.extension),
        el("id", { root: ids.root, extension: kind.id }),
        code(analyte.loinc, OID.loinc, analyte.display),
        el("statusCode", { code: "completed" }),
        el("effectiveTime", { value: at }),
        el("value", { "xsi:type": "PQ", value, unit: analyte.unit }),
        el("interpretationCode", { code: flag, codeSystem: OID.interpretation }),
        ...(kind.range
          ? [
              el(
                "referenceRange",
                {},
                el(
                  "observationRange",
                  {},
                  el(
                    "value",
                    { "xsi:type": "IVL_PQ" },
                    el("low", { value: String(analyte.low), unit: analyte.unit }),
                    el("high", { value: String(analyte.high), unit: analyte.unit }),
                  ),
                ),
              ),
            ]
          : []),
      ),
    ),
  };
}

function results(rng: Rng, ids: Ids, at: string): string {
  const panels = some(rng, PANELS, count(rng, 1, 2)).map((panel, p) => ({
    panel,
    observations: panel.analytes.map((analyte, n) => ({
      analyte,
      ...observation(rng, ids, analyte, at, {
        template: "2.16.840.1.113883.10.20.22.4.2",
        extension: "2015-08-01",
        id: `${ids.doc}-RESULT-${p + 1}-${n + 1}`,
        range: true,
      }),
    })),
  }));
  return section({
    template: "2.16.840.1.113883.10.20.22.2.3.1",
    extension: "2015-08-01",
    loinc: "30954-2",
    display: "Relevant diagnostic tests/laboratory data Narrative",
    title: "Results",
    headers: ["Test", "Value", "Reference range"],
    rows: panels.flatMap(({ observations }) =>
      observations.map(({ analyte, value }) => [analyte.display, `${value} ${analyte.unit}`, `${analyte.low}-${analyte.high} ${analyte.unit}`]),
    ),
    entries: panels.map(({ panel, observations }, p) =>
      el(
        "organizer",
        { classCode: "BATTERY", moodCode: "EVN" },
        template("2.16.840.1.113883.10.20.22.4.1", "2015-08-01"),
        el("id", { root: ids.root, extension: `${ids.doc}-PANEL-${p + 1}` }),
        code(panel.loinc, OID.loinc, panel.display),
        el("statusCode", { code: "completed" }),
        el("effectiveTime", {}, el("low", { value: at }), el("high", { value: at })),
        ...observations.map(({ xml }) => xml),
      ),
    ),
  });
}

function vitals(rng: Rng, ids: Ids, at: string): string {
  const observations = VITALS.map((analyte, n) => ({
    analyte,
    ...observation(rng, ids, analyte, at, {
      template: "2.16.840.1.113883.10.20.22.4.27",
      extension: "2014-06-09",
      id: `${ids.doc}-VITAL-${n + 1}`,
      range: false,
    }),
  }));
  return section({
    template: "2.16.840.1.113883.10.20.22.2.4.1",
    extension: "2015-08-01",
    loinc: "8716-3",
    display: "Vital signs",
    title: "Vital Signs",
    headers: ["Vital sign", "Value"],
    rows: observations.map(({ analyte, value }) => [analyte.display, `${value} ${analyte.unit}`]),
    entries: [
      el(
        "organizer",
        { classCode: "CLUSTER", moodCode: "EVN" },
        template("2.16.840.1.113883.10.20.22.4.26", "2015-08-01"),
        el("id", { root: ids.root, extension: `${ids.doc}-VITALS` }),
        el(
          "code",
          { code: "46680005", codeSystem: OID.snomed, displayName: "Vital signs" },
          el("translation", { code: "74728-7", codeSystem: OID.loinc, displayName: "Vital signs, weight, height, head circumference, oximetry, BMI, and BSA panel" }),
        ),
        el("statusCode", { code: "completed" }),
        el("effectiveTime", { value: at }),
        ...observations.map(({ xml }) => xml),
      ),
    ],
  });
}

const GENDER: Readonly<Record<string, string>> = { M: "M", F: "F" };

/**
 * One document of the named type (a key of `CCDA_DOC_TYPES`), valid by
 * construction. Identity comes from `ctx.id`, the sender from the profile's
 * facility and assigning-authority catalogs, as for an HL7v2 message.
 */
export function buildCcda(ctx: GenContext, type: string): string {
  const { rng, profile, id } = ctx;
  const doc = CCDA_DOC_TYPES[type];
  if (!doc) throw new Error(`no C-CDA document type "${type}"`);
  const facility = sampleWeighted(rng, profile.catalogs.facility);
  const authority = sampleWeighted(rng, profile.catalogs.assigningAuthority);
  // 2.16.840.1.113883.19 is HL7's arc for examples: none of these is a real OID.
  const root = `2.16.840.1.113883.19.5.${arcOf(authority)}`;
  const at = `${id.sendTime}+0000`;
  const ids: Ids = { root: `${root}.4`, doc: id.controlId };
  const [providerId = "1234567893", providerFamily = "Clinician", providerGiven = "Example"] = sampleWeighted(rng, profile.catalogs.provider).split("^");
  const gender = GENDER[id.sex];

  const header = [
    el("realmCode", { code: "US" }),
    el("typeId", { root: "2.16.840.1.113883.1.3", extension: "POCD_HD000040" }),
    template("2.16.840.1.113883.10.20.22.1.1", "2015-08-01"),
    template(doc.template, "2015-08-01"),
    el("id", { root: `${root}.1`, extension: id.controlId }),
    code(doc.code, OID.loinc, doc.display),
    text("title", doc.title),
    el("effectiveTime", { value: at }),
    el("confidentialityCode", { code: "N", codeSystem: OID.confidentiality }),
    el("languageCode", { code: "en-US" }),
    el(
      "recordTarget",
      {},
      el(
        "patientRole",
        {},
        el("id", { root: `${root}.2`, extension: id.mrn }),
        el(
          "patient",
          {},
          el("name", { use: "L" }, text("given", id.given), text("family", id.family)),
          gender === undefined
            ? el("administrativeGenderCode", { nullFlavor: "UNK" })
            : el("administrativeGenderCode", { code: gender, codeSystem: OID.gender }),
          el("birthTime", { value: id.dob }),
        ),
      ),
    ),
    el(
      "author",
      {},
      el("time", { value: at }),
      el(
        "assignedAuthor",
        {},
        el("id", { root: OID.npi, extension: providerId }),
        el("assignedPerson", {}, el("name", {}, text("given", providerGiven), text("family", providerFamily))),
      ),
    ),
    el(
      "custodian",
      {},
      el("assignedCustodian", {}, el("representedCustodianOrganization", {}, el("id", { root: `${root}.3` }), text("name", facility))),
    ),
  ];

  const sections = [
    problems(rng, ids, id.sendTime),
    allergies(rng, ids, id.sendTime),
    medications(rng, ids, id.sendTime),
    results(rng, ids, at),
    vitals(rng, ids, at),
  ];

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    el(
      "ClinicalDocument",
      { xmlns: "urn:hl7-org:v3", "xmlns:sdtc": "urn:hl7-org:sdtc", "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance" },
      ...header,
      el("component", {}, el("structuredBody", {}, ...sections)),
    )
  );
}
