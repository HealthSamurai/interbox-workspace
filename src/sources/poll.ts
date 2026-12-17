import { defineSource, defineState, type ChainSource, type SourceRunContext } from "@health-samurai/interbox/chain";

/** What one transaction stores: the items, and the cursor to go on from once they are stored. */
export interface Page<Item, Cursor> {
  readonly items: readonly Item[];
  /** Leave it out to keep the saved one: after a restart the source reads from there again. */
  readonly cursor?: Cursor;
}

export interface PollOptions<Item, Cursor> {
  /** The source's name in the dashboard. */
  readonly type: string;
  /** Reads what is new since `cursor`, page by page. `cursor` is undefined until a page with one is stored. */
  readonly read: (cursor: Cursor | undefined, signal: AbortSignal, stored: Stored) => AsyncIterable<Page<Item, Cursor>>;
  /** With it, a version of an item that is already stored is not stored again. */
  readonly identity?: (item: Item) => { readonly key: string; readonly version: string };
  /** 30 seconds when unset. */
  readonly pollIntervalMs?: number;
}

/** The keys, of those given, of items an earlier page stored, in this poll or one before. `identity` gives an item its key, so without it there are none. */
export type Stored = (keys: readonly string[]) => Promise<ReadonlySet<string>>;

const CURSOR = "cursor";
const cursors = defineState<unknown>("poll.cursor");
const versions = defineState<string>("poll.versions");

/**
 * A source that polls an API. Its rows are pages, so the first step splits them into units: `.step((pages) => pages.flatMap((items) => items))`.
 * The units of a page, their versions and the cursor are stored in one transaction.
 */
export function pollSource<Item, Cursor>({ type, read, identity, pollIntervalMs }: PollOptions<Item, Cursor>): ChainSource<readonly Item[]> {
  const source = defineSource({
    type,
    kind: "pull",
    start: async (_config: { readonly pollIntervalMs?: number }, { receive, state, signal }: SourceRunContext<readonly Item[]>) => {
      const unseen = async (items: readonly Item[]): Promise<readonly Item[]> => {
        if (identity === undefined || items.length === 0) return items;
        const byKey = new Map(items.map((item) => [identity(item).key, item]));
        const stored = await state(versions).get([...byKey.keys()]);
        return [...byKey].filter(([key, item]) => stored.get(key) !== identity(item).version).map(([, item]) => item);
      };
      const stored: Stored = async (keys) => new Set((await state(versions).get(keys)).keys());

      return async () => {
        let saved = ((await state(cursors).get(CURSOR)) ?? undefined) as Cursor | undefined;
        for await (const { items, cursor = saved } of read(saved, signal, stored)) {
          const fresh = await unseen(items);
          if (fresh.length > 0 || !Bun.deepEquals(cursor, saved)) {
            if (identity !== undefined) state(versions).set(fresh.map((item) => [identity(item).key, identity(item).version]));
            if (cursor !== undefined) state(cursors).set(CURSOR, cursor);
            await receive(fresh);
            saved = cursor;
          }
          if (signal.aborted) return;
        }
      };
    },
  });
  return source(pollIntervalMs === undefined ? {} : { pollIntervalMs });
}
