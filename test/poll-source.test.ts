import { expect, test } from "bun:test";
import { pollSource } from "../src/sources/poll.ts";
import { SourceRun } from "./support/source-run.ts";

interface Result {
  readonly id: number;
  readonly text: string;
}

const PER_PAGE = 10;

function labFeed(results: readonly Result[]): SourceRun<readonly Result[]> {
  return new SourceRun(
    pollSource<Result, number>({
      type: "lab-feed",
      async *read(token = 0) {
        for (; token < results.length; token += PER_PAGE) {
          const items = results.slice(token, token + PER_PAGE);
          yield { items, cursor: token + items.length };
        }
      },
    }),
  );
}

const resultOf = (id: number): Result => ({ id, text: `result ${id}` });

test("an API that hands out a token is read from the last token stored", async () => {
  const results = Array.from({ length: 25 }, (_, id) => resultOf(id));
  const run = labFeed(results);
  let pages = 0;
  run.onReceive = () => {
    if (++pages === 2) throw new Error("the database went away");
  };
  await expect(run.poll()).rejects.toThrow("the database went away");
  await run.poll();
  results.push(resultOf(25));
  await run.poll();
  expect(run.received.flat().map(({ id }) => id)).toEqual(results.map(({ id }) => id));
});

test("a source told to stop finishes the page it is storing and reads no more, and the next start goes on from there", async () => {
  const results = Array.from({ length: 50 }, (_, id) => resultOf(id));
  const run = labFeed(results);
  run.onReceive = () => run.stop();
  await run.poll();
  expect(run.received).toHaveLength(1);

  await run.poll();
  expect(run.received.flat().map(({ id }) => id)).toEqual(results.slice(0, 2 * PER_PAGE).map(({ id }) => id));
});

test("without identity an item read twice is stored twice", async () => {
  const run = new SourceRun(pollSource<string, never>({ type: "list", async *read() { yield { items: ["a"] }; } }));
  await run.poll();
  await run.poll();
  expect(run.received.flat()).toEqual(["a", "a"]);
});

test("stored names the items an earlier page stored, in this poll or one before, and none that were never read", async () => {
  const answers: string[][] = [];
  let pages = [["a"], ["b"]];
  const run = new SourceRun(
    pollSource<string, never>({
      type: "list",
      identity: (item) => ({ key: item, version: "1" }),
      async *read(_cursor, _signal, stored) {
        for (const items of pages) {
          answers.push([...(await stored(["a", "b", "c"]))].toSorted());
          yield { items };
        }
      },
    }),
  );
  await run.poll();
  pages = [["c"]];
  await run.poll();
  expect(answers).toEqual([[], ["a"], ["a", "b"]]);
});

test("without identity stored names none, though the items are stored", async () => {
  const answers: string[][] = [];
  const run = new SourceRun(
    pollSource<string, never>({
      type: "list",
      async *read(_cursor, _signal, stored) {
        yield { items: ["a"] };
        answers.push([...(await stored(["a"]))]);
      },
    }),
  );
  await run.poll();
  expect(run.received.flat()).toEqual(["a"]);
  expect(answers).toEqual([[]]);
});
