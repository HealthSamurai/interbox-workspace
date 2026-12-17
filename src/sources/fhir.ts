import type { FhirSystem } from "@health-samurai/interbox/builtins";
import type { ChainSource } from "@health-samurai/interbox/chain";
import type { Bundle, Resource } from "@health-samurai/interbox/fhir";
import { pollSource, type Stored } from "./poll.ts";

export interface FhirSourceOptions {
  /** The server to read: a handle `defineSystem` returned. */
  readonly system: FhirSystem;
  /**
   * What to poll: FHIR searches as the server takes them, without its base URL. The resources an `_include` adds are stored too.
   * `_lastUpdated=ge…` says where to start, and `_count` is 100 when unset. `_sort` is the source's own.
   */
  readonly searches: readonly string[];
  /**
   * Types to read by id when a page references a resource of one that the page does not hold and the source has not stored, and so on along what those reference.
   * None when unset: only what the searches and their `_include` find is stored.
   */
  readonly readReferences?: readonly Resource["resourceType"][];
  /** 30 seconds when unset. */
  readonly pollIntervalMs?: number;
  /** How far behind the newest resource each poll starts: a server can show a resource some time after its `lastUpdated`. */
  readonly overlapMs?: number;
}

/**
 * Where each search goes on from: the newest `lastUpdated` it has found, or on a server that ignores `_sort`, when its last pass started.
 * A search that was edited is read from its start.
 */
type Cursor = Readonly<Record<string, string>>;

interface Search {
  readonly type: string;
  readonly since: string | undefined;
  /** The path of the search for what was last updated at `instant` or later. */
  readonly pathFrom: (instant: string | undefined) => string;
}

interface SearchPage {
  readonly matches: readonly Resource[];
  readonly included: readonly Resource[];
  readonly self: string | undefined;
  readonly next: string | undefined;
}

/** Polls a FHIR server for what its searches find new or changed, and with `readReferences` for what those reference. It only reads. A search that fails does not stop the ones after it. */
export function fhirSource({ system, searches, readReferences = [], pollIntervalMs, overlapMs = 120_000 }: FhirSourceOptions): ChainSource<readonly Resource[]> {
  const readable = new Set<string>(readReferences);
  return pollSource<Resource, Cursor>({
    type: "fhir",
    identity: (resource) => ({ key: keyOf(resource), version: versionOf(resource) }),
    ...(pollIntervalMs === undefined ? {} : { pollIntervalMs }),

    async *read(cursor = {}, _signal, stored) {
      const failed = new Map<string, Error>();
      for (const search of searches) {
        try {
          for await (const { items, newest } of pagesOf(system, parseSearch(search), cursor[search], overlapMs)) {
            // Before the cursor moves: the pages of the searches after this one store it too.
            const referenced = await referencedBy(system, items, readable, stored);
            if (newest !== undefined) cursor = { ...cursor, [search]: newest };
            yield { items: [...items, ...referenced], cursor };
          }
        } catch (error) {
          failed.set(search, error as Error);
        }
      }
      const errors = [...failed.values()];
      // The engine's log keeps the first line of an error.
      if (errors.length > 1) throw new AggregateError(errors, [`fhirSource: ${errors.length} searches failed: ${[...failed.keys()].join(", ")}`, ...errors.map(({ message }) => message)].join("\n"));
      if (errors.length === 1) throw errors[0];
    },
  });
}

/** `newest` is undefined while what is behind it has not been read to the end. */
async function* pagesOf(system: FhirSystem, { type, since, pathFrom }: Search, newest: string | undefined, overlapMs: number): AsyncGenerator<{ readonly items: readonly Resource[]; readonly newest: string | undefined }> {
  // A server that ignores `_sort` can show a resource updated during the pass on a page already read, so the next pass starts from when this one did.
  const started = new Date().toISOString();
  let from = later(since, newest && new Date(timeOf(newest) - overlapMs).toISOString());
  let page = await getPage(system, type, pathFrom(from));
  // A server may ignore `_sort`. The `self` link of a search lists the parameters it used; the link of a page after it may not.
  let sorted = page.self?.includes("_sort=_lastUpdated") ?? false;

  for (;;) {
    sorted &&= isInOrder(page.matches);
    newest = page.matches.reduce((max, { meta }) => later(max, meta?.lastUpdated), newest);
    yield { items: [...page.included, ...page.matches], newest: sorted ? newest && notAfterNow(newest) : page.next === undefined ? started : undefined };

    if (page.next === undefined) return;
    // Servers page by offset, so a resource updated between two pages shifts an unread one onto the page already read.
    // Searching again from the last instant has no offset. Only a page within one instant has to follow the link.
    const last = page.matches.at(-1)?.meta?.lastUpdated;
    if (sorted && timeOf(last) > timeOf(from)) page = await getPage(system, type, pathFrom((from = last)));
    else page = await getPage(system, type, pathOf(page.next, type));
  }
}

function parseSearch(written: string): Search {
  const [, type, query] = /^([A-Z][A-Za-z]+)(?:\?(.*))?$/.exec(written) ?? [];
  if (type === undefined) throw new Error(`fhirSource: "${written}" is not a search such as "Encounter?status=finished"`);
  const params = new URLSearchParams(query);
  if (params.has("_sort")) throw new Error(`fhirSource: take _sort out of "${written}": the source sorts by _lastUpdated to know where to go on from`);
  params.set("_sort", "_lastUpdated,_id");
  if (!params.has("_count")) params.set("_count", "100");

  // HAPI refuses a search with two lower bounds, so the one written here gives way to the source's own.
  const since = params.getAll("_lastUpdated").find((bound) => bound.startsWith("ge"))?.slice(2);
  if (since !== undefined) params.delete("_lastUpdated", `ge${since}`);
  if (Number.isNaN(timeOf(since))) throw new Error(`fhirSource: "${since}" in "${written}" is not an instant such as 2026-12-01T00:00:00Z`);

  return { type, since, pathFrom: (instant) => `${type}?${params}${instant === undefined ? "" : `&_lastUpdated=ge${encodeURIComponent(instant)}`}` };
}

async function getPage(system: FhirSystem, type: string, path: string): Promise<SearchPage> {
  const bundle = await system.get<Bundle<Resource>>(path);
  if (bundle === undefined) throw new Error(`fhirSource: the server answered 404 to ${path}. Aidbox does so for a parameter it does not know`);
  return pageOf(bundle, type);
}

/** What `resources` reference of the `readable` types and neither hold nor had stored before, read from the server, and what that references in turn. */
async function referencedBy(system: FhirSystem, resources: readonly Resource[], readable: ReadonlySet<string>, stored: Stored): Promise<Resource[]> {
  const seen = new Set(resources.map(keyOf));
  const found: Resource[] = [];
  for (let from = resources; ; ) {
    const wanted = [...new Set(from.flatMap(referencesOf))].filter((key) => !seen.has(key) && readable.has(typeOfKey(key)));
    if (wanted.length === 0) return found;
    for (const key of wanted) seen.add(key);
    const known = await stored(wanted);
    from = await readAll(system, wanted.filter((key) => !known.has(key)));
    found.push(...from);
  }
}

/** `Type/id` of each reference the server can be asked for by id: not `#contained`, an absolute URL, a conditional search or an identifier. */
function referencesOf(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([field, inner]) => {
    if (field !== "reference" || typeof inner !== "string") return referencesOf(inner);
    const [, key] = /^([A-Z][A-Za-z]+\/[A-Za-z0-9\-.]{1,64})(?:\/_history\/[^/]+)?$/.exec(inner) ?? [];
    return key === undefined ? [] : [key];
  });
}

const IDS_PER_SEARCH = 50;

/** Reads `keys` with `_id` searches. What the server does not have, or refuses for good, is left out: the sender then names it. */
async function readAll(system: FhirSystem, keys: readonly string[]): Promise<Resource[]> {
  const found: Resource[] = [];
  for (const [type, ofType] of Map.groupBy(keys, typeOfKey)) {
    for (let at = 0; at < ofType.length; at += IDS_PER_SEARCH) {
      const ids = ofType.slice(at, at + IDS_PER_SEARCH).map((key) => key.slice(type.length + 1));
      const asked = new Set(ids);
      try {
        for (let path: string | undefined = `${type}?_id=${ids.join(",")}&_count=${ids.length}`; path !== undefined; ) {
          const bundle = await system.get<Bundle<Resource>>(path);
          if (bundle === undefined) break;
          const page = pageOf(bundle, type);
          const matches = page.matches.filter(({ id }) => asked.has(id ?? ""));
          found.push(...matches);
          // A server that ignores `_id` answers with resources not asked for, and its next pages hold only more of them.
          path = matches.length === page.matches.length && page.next !== undefined ? pathOf(page.next, type) : undefined;
        }
      } catch (error) {
        if (!isRefusal(error)) throw error;
      }
    }
  }
  return found;
}

/** A call the server answered with a status that will not change on its own, such as a `403` for a type a token's scopes leave out. */
function isRefusal(error: unknown): boolean {
  const { kind } = error as { kind?: unknown };
  return typeof kind === "string" && kind.startsWith("system/") && !kind.endsWith("_unreachable");
}

function pageOf(bundle: Bundle<Resource>, type: string): SearchPage {
  const entries = (bundle.entry ?? []).filter(({ resource }) => resource !== undefined && resource.resourceType !== "OperationOutcome");
  const isMatch = ({ resource, search }: (typeof entries)[number]): boolean => (search?.mode === undefined ? resource?.resourceType === type : search.mode === "match");
  const linkOf = (relation: string): string | undefined => bundle.link?.find((link) => link.relation === relation)?.url;
  return {
    matches: entries.filter(isMatch).map(({ resource }) => resource!),
    included: entries.filter((entry) => !isMatch(entry)).map(({ resource }) => resource!),
    self: linkOf("self"),
    next: linkOf("next"),
  };
}

/** `system.get` takes only what is below the base URL, and HAPI's `next` link is the base URL itself, without its last slash. */
function pathOf(link: string, type: string): string {
  const at = link.split("?", 1)[0]!.lastIndexOf(`/${type}`);
  return at === -1 ? link.replace(/\/?\?/, "/?") : link.slice(at + 1);
}

function isInOrder(resources: readonly Resource[]): boolean {
  const times = resources.map(({ meta }) => timeOf(meta?.lastUpdated));
  return times.every((time, i) => time > -Infinity && time >= (times[i - 1] ?? time));
}

function typeOfKey(key: string): string {
  return key.slice(0, key.indexOf("/"));
}

function keyOf({ resourceType, id }: Resource): string {
  if (id === undefined) throw new Error(`the server returned a ${resourceType} without an id`);
  return `${resourceType}/${id}`;
}

function versionOf(resource: Resource): string {
  return resource.meta?.versionId ?? Bun.hash(JSON.stringify(resource)).toString(36);
}

function timeOf(instant: string | undefined): number {
  return instant === undefined ? -Infinity : Date.parse(instant);
}

/** A `lastUpdated` in the future would otherwise hide everything the server updates until then. */
function notAfterNow(instant: string): string {
  return timeOf(instant) > Date.now() ? new Date().toISOString() : instant;
}

function later(a: string | undefined, b: string | undefined): string | undefined {
  return timeOf(b) > timeOf(a) ? b : a;
}
