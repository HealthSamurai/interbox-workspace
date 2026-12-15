import { afterAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CCDA_TYPE_NAMES } from "../src/ccda/catalog.ts";
import { CCDA_FAULTS } from "../src/ccda/faults.ts";
import { generateMessage } from "../src/gen/assemble.ts";
import { Rng } from "../src/gen/rng.ts";
import { makeGenerator } from "../src/gen/stream.ts";
import type { Profile } from "../src/profile/schema.ts";
import { sendOverHttp, streamOverHttp } from "../src/send/http.ts";
import prof from "../fixtures/profile.json";
import { profileFor, SourceRegistry, targetFor, type SourceDef } from "../ui/sources.ts";

const base = prof as unknown as Profile;
const HIE: SourceDef = { id: "bay-hie", name: "BAY HIE", type: "hie", rate: 1, faultRate: 0 };
const LAB: SourceDef = { id: "sunrise-lab", name: "SUNRISE LAB", type: "lab", rate: 1, faultRate: 0 };

const scratch: string[] = [];
afterAll(async () => {
  for (const p of scratch) await rm(p, { force: true });
});

/** Every tag closed by its own name, in order: enough to catch a builder that drops or crosses an element. */
function balanced(xml: string): boolean {
  const open: string[] = [];
  for (const [, closing, name, selfClosing] of xml.replace(/<\?.*?\?>/s, "").matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (selfClosing) continue;
    if (!closing) open.push(name!);
    else if (open.pop() !== name) return false;
  }
  return open.length === 0;
}

function documents(def: SourceDef, n: number, seed = 11): { msg: string; type: string }[] {
  const next = makeGenerator({ profile: profileFor(base, def), seed });
  return Array.from({ length: n }, () => next(0));
}

test("an hie source generates C-CDA documents of its preset mix", () => {
  const docs = documents(HIE, 60);
  for (const { msg, type } of docs) {
    expect(CCDA_TYPE_NAMES).toContain(type);
    expect(msg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<ClinicalDocument xmlns="urn:hl7-org:v3"')).toBe(true);
    expect(balanced(msg)).toBe(true);
  }
  expect(new Set(docs.map((d) => d.type)).size).toBe(CCDA_TYPE_NAMES.length);
});

test("a document carries the source's identity and five sections", () => {
  const { msg } = documents(HIE, 1)[0]!;
  expect(msg).toContain("<name>BAY HIE</name>");
  expect(msg).toMatch(/<patientRole><id root="2\.16\.840\.1\.113883\.19\.5\.\d+\.2" extension="BH\d{8}"\/>/);
  expect(msg.match(/<section>/g)).toHaveLength(5);
  for (const title of ["Problems", "Allergies and Intolerances", "Medications", "Results", "Vital Signs"]) {
    expect(msg).toContain(`<title>${title}</title>`);
  }
});

test("text is escaped, so a name cannot break the document", () => {
  const names = { firstName: () => "A<b>", lastName: () => 'O"Neil & Sons' };
  const { msg } = generateMessage(new Rng(3), profileFor(base, HIE), names, 0);
  expect(msg).toContain("<given>A&lt;b&gt;</given><family>O&quot;Neil &amp; Sons</family>");
  expect(balanced(msg)).toBe(true);
});

test("the same seed gives the same documents, and each document its own id", () => {
  const first = documents(HIE, 20, 5).map((d) => d.msg);
  expect(documents(HIE, 20, 5).map((d) => d.msg)).toEqual(first);
  const ids = first.map((doc) => /<id root="[\d.]+\.1" extension="([^"]+)"\/>/.exec(doc)?.[1]);
  expect(new Set(ids).size).toBe(20);
});

test("a fault on a document is a C-CDA fault, and each one changes it", () => {
  const { msg } = documents(HIE, 1)[0]!;
  for (const fault of CCDA_FAULTS) expect(fault.apply(msg), fault.id).not.toBe(msg);
  const next = makeGenerator({ profile: profileFor(base, HIE), seed: 9 });
  const broken = Array.from({ length: 40 }, () => next(1));
  expect(broken.every((d) => d.injected)).toBe(true);
  // No HL7v2 fault leaves a document looking like this: they edit segments it does not have.
  expect(broken.some((d) => !balanced(d.msg))).toBe(true);
});

test("an hie source takes C-CDA types only, and an HL7v2 source none of them", async () => {
  const path = join(tmpdir(), `sources-ccda-test-${Math.floor(Math.random() * 1e9)}.json`);
  scratch.push(path);
  const reg = new SourceRegistry(path, () => ({ host: "mock", port: 0, mock: true }));
  await reg.init();
  const hie = await reg.create({ name: "Bay HIE", type: "hie", msgTypes: ["CCD"] });
  expect(hie.msgTypes).toEqual(["CCD"]);
  await expect(reg.update(hie.id, { msgTypes: ["ADT^A01"] })).rejects.toThrow(/no valid message types/);
  await expect(reg.create({ name: "Mixed Lab", type: "lab", msgTypes: ["CCD"] })).rejects.toThrow(/no valid message types/);
  expect(reg.list().find((s) => s.id === hie.id)).toMatchObject({ format: "ccda", target: "mock" });
});

test("an hie source targets the webhook, an HL7v2 source the MLLP port", () => {
  const engine = { host: "10.0.0.5", port: 2575 };
  expect(targetFor(LAB, engine)).toEqual(engine);
  expect(targetFor(HIE, engine)).toEqual({ host: "10.0.0.5", port: 3002, url: "http://10.0.0.5:3002/ccda-to-fhir" });
  expect(targetFor({ ...HIE, targetPort: 8088 }, engine).url).toBe("http://127.0.0.1:8088/ccda-to-fhir");
  expect(targetFor(HIE, { host: "mock", port: 0, mock: true }).mock).toBe(true);
});

/** A webhook that accepts whatever ends as a document should and refuses the rest. */
function webhook(): { url: string; bodies: string[]; types: string[]; secrets: (string | null)[]; stop: () => void } {
  const bodies: string[] = [];
  const types: string[] = [];
  const secrets: (string | null)[] = [];
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const body = await req.text();
      bodies.push(body);
      types.push(req.headers.get("content-type") ?? "");
      secrets.push(req.headers.get("x-interbox-secret"));
      return new Response(null, { status: body.endsWith("</ClinicalDocument>") ? 200 : 422 });
    },
  });
  return { url: `http://127.0.0.1:${server.port}/ccda-to-fhir`, bodies, types, secrets, stop: () => void server.stop(true) };
}

test("sendOverHttp posts each document as XML and counts accepts, refusals and silence", async () => {
  const hook = webhook();
  try {
    const docs = documents(HIE, 6).map((d) => d.msg);
    const result = await sendOverHttp([...docs, docs[0]!.slice(0, 200)], { url: hook.url });
    expect(result).toEqual({ acked: 6, refused: 1, silent: 0, failed: 1, retries: 0 });
    expect(hook.bodies).toHaveLength(7);
    expect(new Set(hook.types)).toEqual(new Set(["application/xml"]));
    expect(new Set(hook.secrets)).toEqual(new Set(["secret"]));
  } finally {
    hook.stop();
  }
  // Nothing listens there any more: every document is unanswered, none refused.
  expect(await sendOverHttp(["<a/>", "<b/>"], { url: hook.url })).toEqual({ acked: 0, refused: 0, silent: 2, failed: 2, retries: 0 });
});

test("streamOverHttp sends until next() ends and reports each answer", async () => {
  const hook = webhook();
  try {
    const queue = [...documents(HIE, 5).map((d) => d.msg), "not a document"];
    const acks: string[] = [];
    let sentSeen = 0;
    const sent = await streamOverHttp({
      url: hook.url,
      next: () => queue.shift(),
      gapMs: () => 1,
      onSent: () => { sentSeen += 1; },
      onAck: (code) => acks.push(code),
    });
    expect(sent).toBe(6);
    expect(sentSeen).toBe(6);
    expect(acks.sort()).toEqual(["AA", "AA", "AA", "AA", "AA", "AE"]);
  } finally {
    hook.stop();
  }
});

test("streamOverHttp throws when the target does not answer", async () => {
  const hook = webhook();
  hook.stop();
  const queue = ["<a/>", "<b/>", "<c/>"];
  await expect(streamOverHttp({ url: hook.url, next: () => queue.shift(), gapMs: () => 20 })).rejects.toThrow();
});
