import type { FhirSystem } from "@health-samurai/interbox/builtins";
import type { ChainSource } from "@health-samurai/interbox/chain";
import type { Bundle, Resource } from "@health-samurai/interbox/fhir";
import { pollSource } from "./poll.ts";

export interface FhirSourceOptions {
  /** The server to read: a handle `defineSystem` returned. */
  readonly system: FhirSystem;
  /**
   * What to poll: FHIR searches as the server takes them, without its base URL. The resources an `_include` adds are stored too.
   * `_lastUpdated=ge…` says where to start, and `_count` is 100 when unset. `_sort` is the source's own.
   */
  readonly searches: readonly string[];
  /** 30 seconds when unset. */
  readonly pollIntervalMs?: number;
  /** How far behind the newest resource each poll starts: a server can show a resource some time after its `lastUpdated`. */
  readonly overlapMs?: number;
}

/** The newest `lastUpdated` each search has found. A search that was edited is read from its start. */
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

/** Polls a FHIR server for what its searches find new or changed. It only reads. A search that fails does not stop the ones after it. */
export function fhirSource({ system, searches, pollIntervalMs, overlapMs = 120_000 }: FhirSourceOptions): ChainSource<readonly Resource[]> {
  return pollSource<Resource, Cursor>({
    type: "fhir",
    identity: (resource) => ({ key: keyOf(resource), version: versionOf(resource) }),
    ...(pollIntervalMs === undefined ? {} : { pollIntervalMs }),

    async *read(cursor = {}) {
      const failed = new Map<string, Error>();
      for (const search of searches) {
        try {
          for await (const { items, newest } of pagesOf(system, parseSearch(search), { newest: cursor[search], overlapMs })) {
            if (newest !== undefined) cursor = { ...cursor, [search]: newest };
            yield { items, cursor };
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

interface Place {
  readonly newest: string | undefined;
  readonly overlapMs: number;
}

/** `newest` is undefined while what is behind it has not been read to the end. */
async function* pagesOf(system: FhirSystem, { type, since, pathFrom }: Search, place: Place): AsyncGenerator<{ readonly items: readonly Resource[]; readonly newest: string | undefined }> {
  let { newest } = place;
  let from = later(since, newest && new Date(timeOf(newest) - place.overlapMs).toISOString());
  let page = await getPage(system, type, pathFrom(from));
  // A server may ignore `_sort`. The `self` link of a search lists the parameters it used; the link of a page after it may not.
  let sorted = page.self?.includes("_sort=_lastUpdated") ?? false;

  for (;;) {
    sorted &&= isInOrder(page.matches);
    newest = page.matches.reduce((max, { meta }) => later(max, meta?.lastUpdated), newest);
    yield { items: [...page.included, ...page.matches], newest: sorted || page.next === undefined ? newest && notAfterNow(newest) : undefined };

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
  if (bundle === undefined) throw new Error(`fhirSource: the server answered 404 to ${path}. Aidbox does so for a parameter or an _include it does not know`);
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
