import type { Fault } from "../gen/faults.ts";

const without = (element: string) => (doc: string): string => doc.replace(new RegExp(`<${element}[ >].*?</${element}>`, "s"), "");

/**
 * Ways a C-CDA document arrives broken. `intendedKind` says what the workspace's
 * `ccda-to-fhir` pipeline makes of each, as `test/ccda-traffic-generator.test.ts` in the
 * workspace checks: `parse_error` fails the unit at the convert step, `ok` goes
 * through, with or without a repair.
 */
export const CCDA_FAULTS: Fault[] = [
  { id: "truncated", intendedKind: "parse_error", apply: (doc) => doc.slice(0, Math.floor(doc.length / 2)) },
  { id: "unescaped_ampersand", intendedKind: "parse_error", apply: (doc) => doc.replace("<title>", "<title>R&D ") },
  { id: "mismatched_tag", intendedKind: "parse_error", apply: (doc) => doc.replace("</recordTarget>", "</recordTargets>") },
  { id: "hl7v2_instead", intendedKind: "parse_error", apply: () => "MSH|^~\\&|HIE_GW|WRONG ENDPOINT|INTERBOX|INTERBOX|20240101000000||ADT^A08|X1|P|2.5.1\rPID|1||X1^^^X^MR" },
  { id: "no_record_target", intendedKind: "ok", apply: without("recordTarget") },
  { id: "no_patient_id", intendedKind: "ok", apply: (doc) => doc.replace(/(<patientRole>)<id [^>]*\/>/, "$1") },
  { id: "bad_birth_time", intendedKind: "ok", apply: (doc) => doc.replace(/<birthTime value="\d{4}/, '<birthTime value="0000') },
  { id: "no_sections", intendedKind: "ok", apply: (doc) => doc.replace(/<structuredBody>.*<\/structuredBody>/s, "<structuredBody/>") },
];
