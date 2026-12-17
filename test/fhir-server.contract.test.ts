import { expect, test } from "bun:test";
import type { Bundle, Resource } from "@health-samurai/interbox/fhir";
import { BASE, FhirServer, type FhirServerOptions } from "./support/fhir-server.ts";

/** A FHIR server as fhirSource reaches one: `get` takes a path below `base` and answers a 404 with undefined. */
interface Server {
  readonly base: string;
  get(path: string): Promise<Bundle<Resource> | undefined>;
  /** Creates or updates the resource. */
  put(resourceType: Resource["resourceType"], id: string, fields?: object): Promise<void>;
}

const aidboxLogin = `${process.env.AIDBOX_CLIENT_ID || "root"}:${process.env.AIDBOX_CLIENT_SECRET || "secret"}`;
const SERVERS = {
  HAPI: { url: process.env.FHIR_CONTRACT_HAPI_URL, headers: {} },
  Aidbox: { url: process.env.FHIR_CONTRACT_AIDBOX_URL, headers: { authorization: `Basic ${btoa(aidboxLogin)}` } },
} as const;
type Name = keyof typeof SERVERS;

const REAL_TIMEOUT_MS = 30_000;
/** A real server keeps what earlier runs wrote, so each run writes ids of its own. */
const runId = Date.now().toString(36);

function fake(options: FhirServerOptions): Server {
  const ehr = new FhirServer(options);
  return {
    base: BASE,
    get: (path) => ehr.system.get<Bundle<Resource>>(path),
    put: async (resourceType, id, fields) => void ehr.put(resourceType, id, fields),
  };
}

function real(url: string, headers: Readonly<Record<string, string>>): Server {
  const base = url.endsWith("/") ? url : `${url}/`;
  const under = (path: string): URL => {
    const resolved = new URL(path.replace(/^\/+/, ""), base);
    if (!resolved.href.startsWith(base)) throw new Error(`refused: the path must stay under ${base}, and resolved to ${resolved.href}`);
    return resolved;
  };
  const call = async (path: string, init: RequestInit = {}): Promise<Response | undefined> => {
    const response = await fetch(under(path), { ...init, headers: { ...headers, "content-type": "application/fhir+json" } });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`${response.status} to ${init.method ?? "GET"} ${path}: ${await response.text()}`);
    return response;
  };
  return {
    base,
    get: async (path) => (await (await call(path))?.json()) as Bundle<Resource> | undefined,
    put: async (resourceType, id, fields = {}) => {
      await call(`${resourceType}/${id}`, { method: "PUT", body: JSON.stringify({ resourceType, id, ...fields }) });
    },
  };
}

/** Checks a claim against the fake set up as each server named, and against that server when its URL is set. */
function claim(title: string, servers: Partial<Record<Name, FhirServerOptions>>, check: (server: Server) => Promise<void>): void {
  for (const [name, options] of Object.entries(servers) as [Name, FhirServerOptions][]) {
    test(`the fake, as ${name}: ${title}`, () => check(fake(options)));
    const { url, headers } = SERVERS[name];
    test.skipIf(url === undefined || url === "")(`${name}: ${title}`, () => check(real(url!, headers)), REAL_TIMEOUT_MS);
  }
}

async function search(server: Server, path: string): Promise<{ matches: string[]; entries: string[]; self?: string; next?: string }> {
  const bundle = await server.get(path);
  if (bundle === undefined) throw new Error(`404 to ${path}`);
  const entries = (bundle.entry ?? []).filter(({ resource }) => resource?.resourceType !== "OperationOutcome");
  const link = (relation: string): string | undefined => bundle.link?.find((each) => each.relation === relation)?.url;
  return {
    matches: entries.filter(({ search }) => search?.mode === "match").map(({ resource }) => resource!.id!),
    entries: entries.map(({ resource, search }) => `${resource!.resourceType}/${resource!.id} ${search?.mode}`),
    self: link("self"),
    next: link("next"),
  };
}

async function patients(server: Server, name: string, count: number): Promise<string[]> {
  const ids = Array.from({ length: count }, (_, i) => `${runId}-${name}-${i}`);
  for (const id of ids) await server.put("Patient", id);
  return ids;
}

async function metaOf(server: Server, id: string): Promise<Resource["meta"]> {
  return (await server.get(`Patient?_id=${id}`))?.entry?.[0]?.resource?.meta;
}

const HAPI: FhirServerOptions = { snapshotPaging: true, rejectsUnknown: true };
const AIDBOX: FhirServerOptions = { nextKeepsSearch: true };
const BOTH = { HAPI, Aidbox: AIDBOX };

claim("_id with several ids answers only those, and a _count below their number leaves a next link", BOTH, async (server) => {
  const ids = await patients(server, "ids", 4);
  const page = await search(server, `Patient?_id=${ids.slice(0, 3).join(",")}&_count=2`);
  expect(page.matches).toHaveLength(2);
  expect(ids.slice(0, 3)).toEqual(expect.arrayContaining(page.matches));
  expect(page.next).toBeDefined();
});

claim("the next link is the base URL itself, without its last slash", { HAPI }, async (server) => {
  const ids = await patients(server, "next", 3);
  const { next } = await search(server, `Patient?_id=${ids.join(",")}&_count=2`);
  expect(next?.split("?", 1)[0]).toBe(server.base.slice(0, -1));
});

claim("the next link keeps the search", { Aidbox: AIDBOX }, async (server) => {
  const ids = await patients(server, "next", 3);
  const { next } = await search(server, `Patient?_id=${ids.join(",")}&_count=2`);
  expect(next?.split("?", 1)[0]).toBe(`${server.base}Patient`);
  expect(new URL(next!).searchParams.get("_id")).toBe(ids.join(","));
});

claim("pages are offsets over the live data, so a resource updated between two pages moves the rest", { Aidbox: AIDBOX }, async (server) => {
  const ids = await patients(server, "live", 5);
  const first = await search(server, `Patient?_id=${ids.join(",")}&_sort=_lastUpdated,_id&_count=2`);
  expect(first.matches).toEqual(ids.slice(0, 2));
  await server.put("Patient", ids[0]!, { gender: "other" });
  expect((await search(server, first.next!)).matches).toEqual(ids.slice(3));
});

claim("pages after the first hold what the first page found, so a resource updated between two pages moves nothing", { HAPI }, async (server) => {
  const ids = await patients(server, "snapshot", 5);
  const first = await search(server, `Patient?_id=${ids.join(",")}&_sort=_lastUpdated,_id&_count=2`);
  expect(first.matches).toEqual(ids.slice(0, 2));
  await server.put("Patient", ids[0]!, { gender: "other" });
  expect((await search(server, `${server.base}${new URL(first.next!).search}`)).matches).toEqual(ids.slice(2, 4));
});

claim("the self link lists _sort when the search sorts, and leaves it out when it does not", BOTH, async (server) => {
  const [id] = await patients(server, "self", 1);
  expect((await search(server, `Patient?_id=${id}&_sort=_lastUpdated,_id`)).self).toContain("_sort=_lastUpdated");
  expect((await search(server, `Patient?_id=${id}`)).self).not.toContain("_sort");
});

claim("_include and _include:iterate add what the matches reference, marked as included", BOTH, async (server) => {
  const [org, patient, encounter] = ["org", "patient", "encounter"].map((name) => `${runId}-include-${name}`) as [string, string, string];
  await server.put("Organization", org, { name: "Clinic" });
  await server.put("Patient", patient, { managingOrganization: { reference: `Organization/${org}` } });
  await server.put("Encounter", encounter, { status: "finished", class: { code: "AMB" }, subject: { reference: `Patient/${patient}` } });
  const page = await search(server, `Encounter?_id=${encounter}&_include=Encounter:subject&_include:iterate=Patient:organization`);
  expect(page.entries.toSorted()).toEqual([`Encounter/${encounter} match`, `Organization/${org} include`, `Patient/${patient} include`]);
});

claim("_lastUpdated=ge keeps a resource updated at that instant, and lt leaves it out", BOTH, async (server) => {
  const [id] = await patients(server, "bounds", 1);
  const instant = encodeURIComponent((await metaOf(server, id!))!.lastUpdated!);
  expect((await search(server, `Patient?_id=${id}&_lastUpdated=ge${instant}`)).matches).toEqual([id!]);
  expect((await search(server, `Patient?_id=${id}&_lastUpdated=lt${instant}`)).matches).toEqual([]);
});

claim("meta.versionId changes when the resource is updated", BOTH, async (server) => {
  const [id] = await patients(server, "version", 1);
  const before = (await metaOf(server, id!))?.versionId;
  await server.put("Patient", id!, { gender: "other" });
  expect(before).toBeDefined();
  expect((await metaOf(server, id!))?.versionId).not.toBe(before);
});

claim("a search with a parameter the server does not know is a 404", { Aidbox: AIDBOX }, async (server) => {
  expect(await server.get("Patient?unknown=1")).toBeUndefined();
});

claim("a search with a parameter the server does not know is a 400", { HAPI }, async (server) => {
  await expect(server.get("Patient?unknown=1")).rejects.toThrow(/^400\b/);
});

claim("an _include that names a field, not a search parameter, is a 400", BOTH, async (server) => {
  await expect(server.get("Patient?_include=Patient:managingOrganization")).rejects.toThrow(/^400\b/);
});
