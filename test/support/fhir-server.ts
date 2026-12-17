import type { FhirSystem } from "@health-samurai/interbox/builtins";
import type { Bundle, BundleEntry, Resource } from "@health-samurai/interbox/fhir";

export interface FhirServerOptions {
  /** The server ignores `_sort` and answers in the order the resources were created, as a server may. */
  readonly ignoresSort?: boolean;
  /** Its `self` link lists `_sort` all the same. */
  readonly claimsSort?: boolean;
  readonly withoutVersions?: boolean;
  /** The server leaves out `search.mode`, which FHIR does not require. */
  readonly withoutModes?: boolean;
  /** The `next` link keeps the search in it, as Aidbox's does. Without it the link is the base URL with a token, as HAPI's is. */
  readonly nextKeepsSearch?: boolean;
  /** The server answers at most this many resources a page, whatever `_count` asks, as a server may. */
  readonly maxCount?: number;
  /** The server ignores `_id`, as a server may ignore a parameter. */
  readonly ignoresId?: boolean;
  /** Pages after the first hold what the first page's search found, as HAPI's do. Without it they are offsets over the live data, as Aidbox's are, so a write between two pages moves the rest. */
  readonly snapshotPaging?: boolean;
  /** The server answers 400 to a parameter it does not know, as HAPI does. Without it, 404, as Aidbox does. */
  readonly rejectsUnknown?: boolean;
}

export const SERVER_START = Date.parse("2026-12-01T10:00:00Z");

export const BASE = "https://ehr.example.com/fhir/";

interface Include {
  /** The type whose resources the `_include` starts from. */
  readonly type: Resource["resourceType"];
  readonly field: string;
}

/** The `_include`s the server knows. It refuses others with a 400, as HAPI and Aidbox refuse one that names a field instead of a search parameter. */
const INCLUDES = new Map<string, Include>([
  ["Encounter:subject", { type: "Encounter", field: "subject" }],
  ["Patient:organization", { type: "Patient", field: "managingOrganization" }],
]);

/** A resource's `Type/id`, which the server stores it under and a reference names it by. */
type ResourceKey = `${string}/${string}`;

function keyOf({ resourceType, id }: Pick<Resource, "resourceType" | "id">): ResourceKey {
  return `${resourceType}/${id}`;
}

interface Paged {
  readonly search: string;
  readonly offset: number;
  readonly keys?: readonly ResourceKey[];
}

/** Throws what a system's call throws when the server answers 400. */
function rejected(reason: string): never {
  throw Object.assign(new Error(`400: ${reason}`), { kind: "system/fhir_rejected" });
}

/**
 * A FHIR server in memory. `_include:iterate` goes on from the resources already included.
 * fhir-server.contract.test.ts checks what it claims about Aidbox and HAPI against them.
 */
export class FhirServer {
  /** The searches asked for, decoded. One that followed a `next` link ends in `from <offset>`. */
  readonly requests: string[] = [];
  readonly #resources = new Map<string, Resource>();
  readonly #paged: Paged[] = [];
  readonly #faults = new Map<string, string>();
  #now = SERVER_START;

  constructor(private readonly options: FhirServerOptions = {}) {}

  /** Moves the server's clock, which each `put` also moves by a second. */
  pass(ms: number): void {
    this.#now += ms;
  }

  put(resourceType: Resource["resourceType"], id: string, fields: object = {}, { lastUpdated }: { lastUpdated?: string } = {}): string {
    const key = keyOf({ resourceType, id });
    const version = Number(this.#resources.get(key)?.meta?.versionId ?? 0) + 1;
    this.pass(1_000);
    const instant = lastUpdated ?? new Date(this.#now).toISOString();
    this.#resources.set(key, { resourceType, id, ...fields, meta: { versionId: String(version), lastUpdated: instant } });
    return instant;
  }

  /** Requests for `type` fail with an error of `kind`, as a system's error carries it, until `recover`. */
  fail(type: string, kind: string): void {
    this.#faults.set(type, kind);
  }

  recover(): void {
    this.#faults.clear();
  }

  get system(): FhirSystem {
    return { get: async (path: string) => this.#get(path) } as unknown as FhirSystem;
  }

  #get(path: string): Bundle | undefined {
    const url = new URL(path.replace(/^\/+/, ""), BASE);
    if (!url.href.startsWith(BASE)) throw new Error(`refused: the path must stay under ${BASE}, and resolved to ${url.href}`);
    const token = url.searchParams.get("_page");
    const { search, offset, keys } = token === null ? { search: url.href.slice(BASE.length), offset: 0 } : this.#paged[Number(token)]!;
    return this.#search(search, offset, keys);
  }

  #search(search: string, offset: number, keys?: readonly string[]): Bundle | undefined {
    const { claimsSort = !this.options.ignoresSort, withoutModes = false, nextKeepsSearch = false, maxCount = Infinity, snapshotPaging = false, rejectsUnknown = false } = this.options;
    const { pathname, searchParams: params } = new URL(search, BASE);
    const type = pathname.split("/").at(-1)!;
    this.requests.push(`${decodeURIComponent(search)}${offset === 0 ? "" : ` from ${offset}`}`);
    const kind = this.#faults.get(type);
    if (kind !== undefined) throw Object.assign(new Error(`${type} is down`), { kind });
    if (params.has("unknown")) return rejectsUnknown ? rejected("unknown parameter") : undefined;
    const include = [...params.getAll("_include"), ...params.getAll("_include:iterate")].find((each) => !INCLUDES.has(each));
    if (include !== undefined) rejected(`unknown _include ${include}`);

    const found = keys?.map((key) => this.#resources.get(key)!) ?? this.#found(type, params);
    const end = offset + Math.min(Number(params.get("_count") ?? 20), maxCount);
    const matches = found.slice(offset, end);
    const entry = (mode: "match" | "include") => (resource: Resource): BundleEntry => ({ resource: this.#shown(resource), ...(withoutModes ? {} : { search: { mode } }) });
    const self = offset > 0 ? "?_page=0" : claimsSort ? search : type;
    const next = `${nextKeepsSearch ? search + "&" : "?"}_page=${this.#paged.push({ search, offset: end, ...(snapshotPaging && { keys: found.map(keyOf) }) }) - 1}`;
    return {
      resourceType: "Bundle",
      type: "searchset",
      link: [{ relation: "self", url: BASE + self }, ...(end < found.length ? [{ relation: "next", url: nextKeepsSearch ? BASE + next : BASE.slice(0, -1) + next }] : [])],
      entry: [...matches.map(entry("match")), ...this.#included(matches, params).map(entry("include")), { resource: { resourceType: "OperationOutcome" }, search: { mode: "outcome" } }],
    };
  }

  #found(type: string, params: URLSearchParams): Resource[] {
    const { ignoresSort = false, ignoresId = false } = this.options;
    const bounds = params.getAll("_lastUpdated");
    if (bounds.filter((bound) => bound.startsWith("ge")).length > 1) rejected("two lower bounds");
    const found = [...this.#resources.values()]
      .filter(({ resourceType }) => resourceType === type)
      .filter((resource) => !params.has("status") || (resource as { status?: string }).status === params.get("status"))
      .filter(({ id }) => ignoresId || !params.has("_id") || params.get("_id")!.split(",").includes(id!))
      .filter(({ meta }) => bounds.every((bound) => {
        const behind = Date.parse(meta!.lastUpdated!) - Date.parse(bound.slice(2));
        return bound.startsWith("ge") ? behind >= 0 : behind < 0;
      }));
    if (!ignoresSort) found.sort((a, b) => Date.parse(a.meta!.lastUpdated!) - Date.parse(b.meta!.lastUpdated!) || a.id!.localeCompare(b.id!));
    return found;
  }

  #included(matches: readonly Resource[], params: URLSearchParams): Resource[] {
    const follow = (from: readonly Resource[], includes: readonly string[]): Resource[] =>
      includes.flatMap((include) => {
        const { type, field } = INCLUDES.get(include)!;
        return from.filter(({ resourceType }) => resourceType === type).flatMap((resource) => {
          const { reference } = (resource as unknown as Record<string, { reference?: string }>)[field] ?? {};
          return this.#resources.get(reference ?? "") ?? [];
        });
      });
    const direct = follow(matches, params.getAll("_include"));
    return [...new Set([...direct, ...follow(direct, params.getAll("_include:iterate"))])];
  }

  #shown({ meta, ...resource }: Resource): Resource {
    return { ...resource, meta: this.options.withoutVersions ? { lastUpdated: meta!.lastUpdated } : meta } as Resource;
  }
}
