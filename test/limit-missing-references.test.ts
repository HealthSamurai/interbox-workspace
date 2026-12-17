import { expect, test } from "bun:test";
import { rejected, retry, wait, type ItemOutcome, type Sender, type SenderRunContext } from "@health-samurai/interbox/chain";
import { limitMissingReferences } from "../src/senders/limit-missing-references.ts";

const answering = (outcome: ItemOutcome): Sender<string> => ({ kind: "sender", maxRetries: 10, run: async (_ctx, seeds) => ({ items: seeds.map(({ id }) => ({ id, outcome })) }) });

async function outcomeOf(outcome: ItemOutcome): Promise<ItemOutcome | undefined> {
  const { items } = await limitMissingReferences(answering(outcome)).run({} as SenderRunContext<string>, [{ id: 1n, unitId: 1n, key: "Encounter/e1", payload: "", meta: {} }]);
  expect(items.map(({ id }) => id)).toEqual([1n]);
  return items[0]?.outcome;
}

test("a missing reference counts a retry and keeps the name of what is missing", async () => {
  const missing = { kind: "sender/reference_missing", message: "Practitioner/d1" };
  expect(await outcomeOf(wait(missing))).toEqual(retry(missing));
});

test.each<ItemOutcome>([
  "sent",
  "unchanged",
  wait({ kind: "sender/aidbox_unreachable", message: "Aidbox is down" }),
  wait({ kind: "sender/edit_conflict", message: "Encounter/e1" }),
  retry({ kind: "sender/aidbox_unreachable", message: "503" }),
  rejected({ kind: "sender/aidbox_rejected", message: "Encounter.status is required" }),
])("%j stays as the sender answered it", async (outcome) => {
  expect(await outcomeOf(outcome)).toEqual(outcome);
});

test("the sender's own settings stay", () => {
  expect(limitMissingReferences(answering("sent"))).toMatchObject({ kind: "sender", maxRetries: 10 });
});
