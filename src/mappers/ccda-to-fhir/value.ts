import { createHash } from "node:crypto";
import type { Tree, Value } from "./rules/types.ts";

export const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
export const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
export const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
/** What the source counts as a value: anything but a missing one and `false`. An empty string counts. */
export const given = (value: Value): boolean => !isNil(value) && value !== false;
export const get = (tree: Value, key: string): Value => (isTree(tree) && Object.hasOwn(tree, key) ? tree[key] : null);

export function uuidOf(seed: string): string {
  const hex = createHash("md5").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
