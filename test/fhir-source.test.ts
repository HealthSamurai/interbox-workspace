import { expect, setSystemTime, test } from "bun:test";
import type { Resource } from "@health-samurai/interbox/fhir";
import { fhirSource, type FhirSourceOptions } from "../src/sources/fhir.ts";
import { FhirServer, SERVER_START, type FhirServerOptions } from "./support/fhir-server.ts";
import { SourceRun } from "./support/source-run.ts";

function polling(options: Partial<FhirSourceOptions> = {}, server: FhirServerOptions = {}): { ehr: FhirServer; run: SourceRun<readonly Resource[]>; stored: () => string[] } {
  const ehr = new FhirServer(server);
  const run = new SourceRun(fhirSource({ system: ehr.system, searches: ["Encounter?_count=3"], ...options }));
  return { ehr, run, stored: () => run.received.flat().map(({ resourceType, id, meta }) => `${resourceType}/${id}${meta?.versionId === undefined ? "" : ` v${meta.versionId}`}`) };
}

const encounters = (ids: readonly (string | number)[]): string[] => ids.map((id) => `Encounter/e${id} v1`);
const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const patient = (id: string): object => ({ subject: { reference: `Patient/${id}` } });

test("the first poll stores every resource page by page, the next ones only what is new or changed", async () => {
  const { ehr, run, stored } = polling();
  for (const i of range(7)) ehr.put("Encounter", `e${i}`);
  await run.poll();
  expect(stored()).toEqual(encounters(range(7)));
  expect(Math.max(...run.received.map((page) => page.length))).toBe(3);

  await run.poll();
  ehr.put("Encounter", "e2", { status: "finished" });
  ehr.put("Encounter", "new");
  await run.poll();
  expect(stored().slice(7)).toEqual(["Encounter/e2 v2", "Encounter/new v1"]);
});

test("a poll that finds nothing new stores nothing", async () => {
  const { ehr, run } = polling();
  ehr.put("Encounter", "e0");
  await run.poll();
  await run.poll();
  expect(run.received).toHaveLength(1);
});

test("a resource updated while its page is read does not hide the one that moves into its place", async () => {
  const { ehr, run, stored } = polling();
  for (const i of range(9)) ehr.put("Encounter", `e${i}`);
  let pages = 0;
  run.onReceive = () => {
    if (pages++ === 0) ehr.put("Encounter", "e0", { status: "finished" });
  };
  await run.poll();
  expect(stored()).toEqual([...encounters(range(9)), "Encounter/e0 v2"]);
});

test.each([true, false])("more resources than a page in one instant are all read, when the next link keeps the search: %p", async (nextKeepsSearch) => {
  const { ehr, run, stored } = polling({}, { nextKeepsSearch });
  const lastUpdated = "2026-12-01T10:00:00.123Z";
  for (const i of range(8)) ehr.put("Encounter", `e${i}`, {}, { lastUpdated });
  ehr.put("Encounter", "later");
  await run.poll();
  expect(stored()).toEqual([...encounters(range(8)), "Encounter/later v1"]);
});

test.each([["Aidbox", { nextKeepsSearch: true }], ["HAPI", { snapshotPaging: true }]] as const)("a resource updated between two pages of one instant hides nothing, as %s pages", async (_, server) => {
  const { ehr, run, stored } = polling({}, server);
  const lastUpdated = "2026-12-01T10:00:00.123Z";
  for (const i of range(8)) ehr.put("Encounter", `e${i}`, {}, { lastUpdated });
  let pages = 0;
  run.onReceive = () => {
    if (pages++ === 1) ehr.put("Encounter", "e0", { status: "finished" });
  };
  await run.poll();
  await run.poll();
  expect(stored().toSorted()).toEqual([...encounters(range(8)), "Encounter/e0 v2"].toSorted());
});

test("after a page within one instant it searches by time again, so a resource updated later on hides nothing either", async () => {
  const { ehr, run, stored } = polling();
  const lastUpdated = "2026-12-01T09:00:00.000Z";
  for (const i of range(4)) ehr.put("Encounter", `e${i}`, {}, { lastUpdated });
  for (const i of [4, 5, 6, 7, 8, 9]) ehr.put("Encounter", `e${i}`);
  run.onReceive = (page) => {
    if (page.some(({ id }) => id === "e6")) ehr.put("Encounter", "e0", { status: "finished" });
  };
  await run.poll();
  expect(stored().filter((key) => key.endsWith("v1"))).toEqual(encounters(range(10)));
});

test("a resource the server shows after a newer one is still read", async () => {
  const { ehr, run, stored } = polling();
  const lastUpdated = ehr.put("Encounter", "e0");
  ehr.pass(60_000);
  ehr.put("Encounter", "e1");
  await run.poll();
  ehr.put("Encounter", "late", {}, { lastUpdated });
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Encounter/e1 v1", "Encounter/late v1"]);
});

test("after a page that was not stored the next poll goes on from it, and stores nothing twice", async () => {
  const { ehr, run, stored } = polling();
  for (const i of range(8)) {
    ehr.put("Encounter", `e${i}`);
    ehr.pass(600_000);
  }
  let pages = 0;
  run.onReceive = () => {
    if (++pages === 2) throw new Error("the database went away");
  };
  await expect(run.poll()).rejects.toThrow("the database went away");
  expect(stored()).toEqual(encounters(range(3)));

  ehr.requests.length = 0;
  await run.poll();
  expect(stored()).toEqual(encounters(range(8)));
  expect(ehr.requests[0]).toContain("_lastUpdated=ge2026-12-01T10:18:03.000Z");
});

test.each([true, false])("the resources an _include adds are stored with the ones that match, when the server marks them: %p", async (marked) => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?_include=Encounter:subject&_include:iterate=Patient:organization"] }, { withoutModes: !marked });
  ehr.put("Organization", "org");
  ehr.put("Patient", "p1", { managingOrganization: { reference: "Organization/org" } });
  ehr.put("Patient", "unrelated");
  ehr.put("Encounter", "e0", patient("p1"));
  await run.poll();
  expect(stored().toSorted()).toEqual(["Encounter/e0 v1", "Organization/org v1", "Patient/p1 v1"]);
  await run.poll();
  expect(ehr.requests.at(-1)).toEndWith("&_lastUpdated=ge2026-12-01T09:58:04.000Z");
});

test("a resource a page references but does not hold is fetched with what it references in turn, and stored with that page", async () => {
  const { ehr, run } = polling({ readReferences: ["Patient", "Organization"] });
  ehr.put("Organization", "org");
  ehr.put("Patient", "p1", { managingOrganization: { reference: "Organization/org" } });
  ehr.put("Encounter", "e0", patient("p1"));
  await run.poll();
  expect(run.received.map((page) => page.map(({ resourceType, id }) => `${resourceType}/${id}`))).toEqual([["Encounter/e0", "Patient/p1", "Organization/org"]]);
});

test("without readReferences a reference no _include names is not read, and the page is stored without it", async () => {
  const { ehr, run, stored } = polling();
  ehr.put("Patient", "p1");
  ehr.put("Encounter", "e0", patient("p1"));
  await run.poll();
  expect(ehr.requests.filter((request) => request.includes("_id="))).toEqual([]);
  expect(stored()).toEqual(["Encounter/e0 v1"]);
});

test("only the types readReferences names are read, and what a type it leaves out references is not reached", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Patient", "Organization"] });
  ehr.put("Organization", "org");
  ehr.put("Organization", "behind-location");
  ehr.put("Patient", "p1", { managingOrganization: { reference: "Organization/org" } });
  ehr.put("Location", "l1", { managingOrganization: { reference: "Organization/behind-location" } });
  ehr.put("Encounter", "e0", { ...patient("p1"), location: [{ location: { reference: "Location/l1" } }] });
  await run.poll();
  expect(ehr.requests.filter((request) => request.includes("_id="))).toEqual(["Patient?_id=p1&_count=1", "Organization?_id=org&_count=1"]);
  expect(stored()).toEqual(["Encounter/e0 v1", "Patient/p1 v1", "Organization/org v1"]);
});

test("a reference stored before is not read again", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Patient"] });
  ehr.put("Patient", "p1");
  ehr.put("Encounter", "e0", patient("p1"));
  await run.poll();
  ehr.put("Encounter", "e1", patient("p1"));
  ehr.requests.length = 0;
  await run.poll();
  expect(ehr.requests.filter((request) => request.includes("_id="))).toEqual([]);
  expect(stored()).toEqual(["Encounter/e0 v1", "Patient/p1 v1", "Encounter/e1 v1"]);
});

test("a reference the server does not have is left out, and the page is stored without it", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Patient", "Organization"] });
  ehr.put("Organization", "org");
  ehr.put("Encounter", "e0", { ...patient("p1"), serviceProvider: { reference: "Organization/org" } });
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Organization/org v1"]);
});

test("a type the server refuses for good is left out, and the page is stored without it", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Patient", "Organization"] });
  ehr.put("Patient", "p1");
  ehr.put("Organization", "org");
  ehr.put("Encounter", "e0", { ...patient("p1"), serviceProvider: { reference: "Organization/org" } });
  ehr.fail("Patient", "system/fhir_rejected");
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Organization/org v1"]);
});

test("a page whose reference cannot be read now is read again by the next poll, though the searches after it store theirs", async () => {
  const searches = ["Encounter?_count=3", "Observation"];
  const { ehr, run, stored } = polling({ searches, readReferences: ["Patient"] });
  ehr.put("Patient", "p1");
  ehr.put("Encounter", "e0", patient("p1"));
  ehr.pass(3_600_000);
  ehr.put("Encounter", "e1");
  ehr.put("Observation", "o0");
  ehr.fail("Patient", "system/fhir_unreachable");
  await expect(run.poll()).rejects.toThrow("Patient is down");
  expect(stored()).toEqual(["Observation/o0 v1"]);

  ehr.recover();
  await run.poll();
  expect(stored()).toEqual(["Observation/o0 v1", "Encounter/e0 v1", "Encounter/e1 v1", "Patient/p1 v1"]);
});

test("only a reference the server can be asked for by id is read", async () => {
  const { ehr, run } = polling({ readReferences: ["Patient", "Organization", "Practitioner", "Location"] });
  ehr.put("Encounter", "e0", {
    subject: { reference: "#p" },
    serviceProvider: { reference: "https://other.example.com/fhir/Organization/o1" },
    participant: [{ individual: { identifier: { value: "x" } } }, { individual: { reference: "Practitioner?identifier=x" } }],
    location: [{ location: { reference: "Location/l1/_history/2" } }],
  });
  await run.poll();
  expect(ehr.requests.filter((request) => request.includes("_id="))).toEqual(["Location?_id=l1&_count=1"]);
});

test("references are read 50 ids a request, and a page the server cuts short is followed to its end", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Practitioner"] }, { maxCount: 30 });
  const ids = range(60).map((i) => `pr${i}`);
  for (const id of ids) ehr.put("Practitioner", id);
  ehr.put("Encounter", "e0", { participant: ids.map((id) => ({ individual: { reference: `Practitioner/${id}` } })) });
  await run.poll();
  expect(ehr.requests.filter((request) => request.includes("_id=")).map((request) => request.replace(/_id=[^&]*/, "_id=…"))).toEqual([
    "Practitioner?_id=…&_count=50",
    "Practitioner?_id=…&_count=50 from 30",
    "Practitioner?_id=…&_count=10",
  ]);
  expect(stored().toSorted()).toEqual(["Encounter/e0 v1", ...ids.map((id) => `Practitioner/${id} v1`)].toSorted());
});

test("a server that ignores _id gives no more than the resources asked for", async () => {
  const { ehr, run, stored } = polling({ readReferences: ["Practitioner"] }, { ignoresId: true });
  ehr.put("Practitioner", "asked");
  for (const i of range(5)) ehr.put("Practitioner", `other${i}`);
  ehr.put("Encounter", "e0", { participant: [{ individual: { reference: "Practitioner/asked" } }] });
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Practitioner/asked v1"]);
  expect(ehr.requests.filter((request) => request.startsWith("Practitioner"))).toHaveLength(2);
});

test("an included resource is stored again only once it has changed", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?_include=Encounter:subject"] });
  ehr.put("Patient", "p1");
  ehr.put("Encounter", "e0", patient("p1"));
  await run.poll();
  ehr.put("Encounter", "e1", patient("p1"));
  await run.poll();
  ehr.put("Patient", "p1", { active: true });
  ehr.put("Encounter", "e2", patient("p1"));
  await run.poll();
  expect(stored()).toEqual(["Patient/p1 v1", "Encounter/e0 v1", "Encounter/e1 v1", "Patient/p1 v2", "Encounter/e2 v1"]);
});

test("an included resource newer than the ones that match does not move the place in the search", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?_include=Encounter:subject"] });
  ehr.put("Encounter", "e0", patient("p1"));
  ehr.pass(3_600_000);
  ehr.put("Patient", "p1");
  await run.poll();
  ehr.put("Encounter", "e1", {}, { lastUpdated: "2026-12-01T10:30:00Z" });
  await run.poll();
  expect(stored()).toEqual(["Patient/p1 v1", "Encounter/e0 v1", "Encounter/e1 v1"]);
});

test("every parameter of a search reaches the server as written, and 100 resources a page are asked for when it says nothing", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?status=finished&_include=Encounter:subject&_include:iterate=Patient:organization"] });
  ehr.put("Encounter", "e0", { status: "planned" });
  ehr.put("Encounter", "e1", { status: "finished" });
  await run.poll();
  expect(ehr.requests).toEqual(["Encounter?status=finished&_include=Encounter:subject&_include:iterate=Patient:organization&_sort=_lastUpdated,_id&_count=100"]);
  expect(stored()).toEqual(["Encounter/e1 v1"]);
});

test("a search that was edited is read from its start, and what is already stored is not stored again", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?status=finished"] });
  ehr.put("Encounter", "e0", { status: "planned" });
  ehr.put("Encounter", "e1", { status: "finished" });
  ehr.pass(3_600_000);
  ehr.put("Encounter", "e2", { status: "finished" });
  await run.poll();
  run.source = fhirSource({ system: ehr.system, searches: ["Encounter"] });
  await run.poll();
  expect(stored()).toEqual(["Encounter/e1 v1", "Encounter/e2 v1", "Encounter/e0 v1"]);
});

test.each(["https://ehr.example.com/fhir/Encounter", "/Encounter?status=finished", "Patient/p1/$everything", ""])("%p is not a search, so the poll fails and names it", async (search) => {
  const { ehr, run } = polling({ searches: [search] });
  await expect(run.poll()).rejects.toThrow(`"${search}" is not a search such as "Encounter?status=finished"`);
  expect(ehr.requests).toEqual([]);
});

test("a search with a _sort of its own fails the poll", async () => {
  const { ehr, run } = polling({ searches: ["Encounter?_sort=-date"] });
  await expect(run.poll()).rejects.toThrow('take _sort out of "Encounter?_sort=-date"');
  expect(ehr.requests).toEqual([]);
});

test("a 404 to a search fails the poll instead of passing for an empty page", async () => {
  const { run } = polling({ searches: ["Encounter?unknown=1"] });
  await expect(run.poll()).rejects.toThrow("the server answered 404 to Encounter?unknown=1");
  expect(run.received).toEqual([]);
});

test("a lastUpdated in the future hides nothing that is updated after it", async () => {
  try {
    setSystemTime(SERVER_START + 60_000);
    const { ehr, run, stored } = polling();
    ehr.put("Encounter", "e0");
    ehr.put("Encounter", "future", {}, { lastUpdated: "2099-01-01T00:00:00Z" });
    await run.poll();
    ehr.pass(3_600_000);
    ehr.put("Encounter", "e1");
    setSystemTime(SERVER_START + 7_200_000);
    await run.poll();
    expect(stored()).toEqual(["Encounter/e0 v1", "Encounter/future v1", "Encounter/e1 v1"]);
  } finally {
    setSystemTime();
  }
});

test("a _lastUpdated that is not an instant fails the poll and names it", async () => {
  const { ehr, run } = polling({ searches: ["Encounter?_lastUpdated=geyesterday"] });
  await expect(run.poll()).rejects.toThrow('"yesterday" in "Encounter?_lastUpdated=geyesterday" is not an instant');
  expect(ehr.requests).toEqual([]);
});

test("_lastUpdated leaves out what was updated outside it, in the first poll and in the overlap of the next ones", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?_count=3&_lastUpdated=ge2026-12-01T10:00:02.500Z&_lastUpdated=lt2026-12-01T10:00:06Z"] });
  for (const i of range(4)) ehr.put("Encounter", `e${i}`);
  await run.poll();
  ehr.put("Encounter", "e4");
  ehr.put("Encounter", "e5");
  await run.poll();
  expect(stored()).toEqual(encounters([2, 3, 4]));
});

test("each search keeps its own place", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter", "Observation"] });
  ehr.put("Observation", "o0");
  ehr.pass(3_600_000);
  ehr.put("Encounter", "e0");
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Observation/o0 v1"]);
});

test.each([true, false])("a server that ignores _sort is read to the end before the place in it is saved, when it claims to sort: %p", async (claimsSort) => {
  const { ehr, run, stored } = polling({}, { ignoresSort: true, claimsSort });
  for (const i of range(7)) ehr.put("Encounter", `e${i}`);
  ehr.pass(3_600_000);
  ehr.put("Encounter", "e1", { status: "finished" });
  let pages = 0;
  run.onReceive = () => {
    if (++pages === 2) throw new Error("the database went away");
  };
  await expect(run.poll()).rejects.toThrow("the database went away");
  await run.poll();
  expect(stored().toSorted()).toEqual(["Encounter/e1 v2", ...encounters([0, 2, 3, 4, 5, 6])].toSorted());
});

test("a poll of a server that ignores _sort keeps the place of the one before it until it is done", async () => {
  try {
    const { ehr, run } = polling({}, { ignoresSort: true });
    for (const i of range(4)) setSystemTime(Date.parse(ehr.put("Encounter", `e${i}`)));
    await run.poll();
    for (const i of range(7)) ehr.put("Encounter", `e${i}`, { status: "finished" });
    let pages = 0;
    run.onReceive = () => {
      if (++pages === 2) throw new Error("the database went away");
    };
    await expect(run.poll()).rejects.toThrow("the database went away");
    ehr.requests.length = 0;
    await run.poll();
    expect(ehr.requests[0]).toContain("_lastUpdated=ge2026-12-01T09:58:04.000Z");
  } finally {
    setSystemTime();
  }
});

test("a resource a server that ignores _sort updates on a page already read is read by the next poll", async () => {
  try {
    const { ehr, run, stored } = polling({}, { ignoresSort: true });
    for (const i of range(7)) ehr.put("Encounter", `e${i}`);
    setSystemTime(SERVER_START + 7_000);
    let pages = 0;
    run.onReceive = () => {
      if (++pages > 2) return;
      ehr.pass(600_000);
      setSystemTime(Date.parse(ehr.put("Encounter", pages === 1 ? "e0" : "e6", { status: "finished" })));
    };
    await run.poll();
    run.onReceive = () => undefined;
    await run.poll();
    expect(stored()).toEqual([...encounters(range(6)), "Encounter/e6 v2", "Encounter/e0 v2"]);
  } finally {
    setSystemTime();
  }
});

test("without meta.versionId a resource is stored again when its content changes", async () => {
  const { ehr, run, stored } = polling({}, { withoutVersions: true });
  ehr.put("Encounter", "e0");
  await run.poll();
  await run.poll();
  ehr.put("Encounter", "e0", { status: "finished" });
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0", "Encounter/e0"]);
});

test("a search that fails does not stop the ones after it, and the poll fails once they are read", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter?unknown=1", "Observation"] });
  ehr.put("Observation", "o0");
  await expect(run.poll()).rejects.toThrow("the server answered 404 to Encounter?unknown=1");
  expect(stored()).toEqual(["Observation/o0 v1"]);

  ehr.pass(3_600_000);
  ehr.put("Observation", "o1");
  await expect(run.poll()).rejects.toThrow("404");
  expect(stored()).toEqual(["Observation/o0 v1", "Observation/o1 v1"]);
  expect(ehr.requests.at(-1)).toContain("_lastUpdated=ge2026-12-01T09:58:01.000Z");
});

test("the error of a poll names every search that failed", async () => {
  const { run } = polling({ searches: ["Encounter?unknown=1", "Encounter?_sort=-date", "Observation"] });
  const error: Error = await run.poll().then(() => new Error("the poll passed"), (failure) => failure);
  expect(error.message.split("\n", 1)).toEqual(["fhirSource: 2 searches failed: Encounter?unknown=1, Encounter?_sort=-date"]);
  expect(error.message).toContain("404 to Encounter?unknown=1");
  expect(error.message).toContain('take _sort out of "Encounter?_sort=-date"');
});

test("a page that could not be stored stops the poll, and the searches after it wait for the next one", async () => {
  const { ehr, run, stored } = polling({ searches: ["Encounter", "Observation"] });
  ehr.put("Encounter", "e0");
  ehr.put("Observation", "o0");
  run.onReceive = () => {
    throw new Error("the database went away");
  };
  await expect(run.poll()).rejects.toThrow("the database went away");
  expect(ehr.requests).toHaveLength(1);

  run.onReceive = () => undefined;
  await run.poll();
  expect(stored()).toEqual(["Encounter/e0 v1", "Observation/o0 v1"]);
});
