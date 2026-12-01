import { createHash } from "node:crypto";
import { isBlank as isBlankText } from "../text.ts";
import type { Pattern, Rule, Step, Translation, Tree, Value } from "./types.ts";

/** What a rule answers when it has nothing to write, so the field is left as it was. */
const NOTHING = Symbol("nothing");
type Written = Value | typeof NOTHING;

type Mode = "const" | "regular";
type Apply = ((value: Value, path: readonly Step[]) => Written) | undefined;

class NotACollection extends Error {}

const appended = new WeakSet<object>();

/**
 * A list that grows at its front and has no positions: a rule that steps into it by index starts a new item instead of
 * changing the one there. The lists of a document and the lists a rule builds through a pattern or `*` are such lists.
 */
export function sequence<T extends Value>(items: readonly T[]): readonly T[] {
  appended.add(items);
  return items;
}

export const isSequence = (value: Value): boolean => Array.isArray(value) && appended.has(value);
const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isTree = (value: Value): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);
const isNil = (value: Value): value is null | undefined => value === null || value === undefined;
const given = (value: Value): boolean => !isNil(value) && value !== false;
const has = (tree: Value, key: string): boolean => isTree(tree) && Object.hasOwn(tree, key);

function get(from: Value, key: Step | null | undefined): Value {
  if (isTree(from)) return typeof key === "string" && Object.hasOwn(from, key) ? from[key] : null;
  if (isList(from) && !isSequence(from) && typeof key === "number" && Number.isInteger(key) && key >= 0 && key < from.length) return from[key];
  return null;
}

function count(of: Value): number {
  if (isNil(of)) return 0;
  if (typeof of === "string" || isList(of)) return of.length;
  if (isTree(of)) return Object.keys(of).length;
  throw new NotACollection();
}

function isEmpty(of: Value): boolean {
  if (isNil(of)) return true;
  if (typeof of === "string" || isList(of)) return of.length === 0;
  if (isTree(of)) return Object.keys(of).length === 0;
  throw new NotACollection();
}

function items(of: Value): readonly Value[] {
  if (isNil(of)) return [];
  if (isList(of)) return of;
  if (isTree(of)) return Object.entries(of);
  if (typeof of === "string") return of.split("");
  throw new NotACollection();
}

function added(to: Value, item: Value): Value {
  if (isNil(to)) return sequence([item]);
  if (isList(to)) return isSequence(to) ? sequence([item, ...to]) : [...to, item];
  if (isTree(to)) {
    if (isNil(item)) return to;
    if (isTree(item)) return { ...to, ...item };
    if (isList(item) && item.length === 2 && typeof item[0] === "string") return { ...to, [item[0]]: item[1] };
  }
  throw new NotACollection();
}

function withField(tree: Value, key: Step, value: Value): Value {
  if (isNil(tree) && typeof key === "string") return { [key]: value };
  if (isTree(tree) && typeof key === "string") return { ...tree, [key]: value };
  if (isList(tree) && !isSequence(tree) && typeof key === "number" && key >= 0 && key <= tree.length) {
    const out = [...tree];
    out[key] = value;
    return out;
  }
  throw new NotACollection();
}

const lastOf = (of: Value): Value => {
  const all = items(of);
  return all.length === 0 ? null : all[all.length - 1];
};

/** Whether two values are the same: lists item by item, trees field by field. */
export function same(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (isNil(a) || isNil(b)) return isNil(a) && isNil(b);
  if (isList(a)) return isList(b) && a.length === b.length && a.every((item, index) => same(item, b[index]));
  if (isTree(a)) {
    if (!isTree(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
  }
  return false;
}

function matches(value: Value, pattern: Value): boolean {
  if (isTree(value) && isTree(pattern)) return Object.entries(pattern).every(([key, expected]) => matches(get(value, key), expected));
  if (isList(pattern) && isList(value)) return pattern.every((expected, index) => matches(value[index] ?? null, expected));
  return same(pattern, value);
}

/** Like `matches`, but a list in the pattern asks only that some item of the value match its first item. */
function matchesLoosely(value: Value, pattern: Value): boolean {
  if (isTree(pattern)) return isTree(value) && Object.entries(pattern).every(([key, expected]) => matchesLoosely(get(value, key), expected));
  if (isList(pattern) && !isSequence(pattern) && pattern.length > 0) return items(value).some((item) => matches(item, pattern[0]));
  return matches(value, pattern);
}

function isNullFlavor(value: Value): boolean {
  const flavor = get(value, "-nullFlavor");
  if (given(flavor) && given(get(value, "translation"))) return false;
  return given(flavor) && flavor !== "UNK" && flavor !== "OTH";
}

function isBlank(value: Value): boolean {
  try {
    if (isNil(value) || isEmpty(value) || isNullFlavor(value)) return true;
    if (typeof value === "string" || isTree(value)) return false;
    return items(value).every((item) => isEmpty(item));
  } catch (error) {
    if (error instanceof NotACollection) return false;
    throw error;
  }
}

function tableKey(sourceType: Value, source: Value): Value {
  if (!given(source)) return null;
  if (isNil(sourceType)) return source;
  const part = (value: Value): string => (isNil(value) ? "" : String(value));
  if (sourceType === "CD" || sourceType === "CE") return `${part(get(source, "-codeSystem"))}/${part(given(get(source, "-code")) ? get(source, "-code") : get(source, "-value"))}`;
  if (sourceType === "CS") return get(source, "-code");
  throw new NotACollection();
}

function translated(value: Value, table: Translation): Written {
  const key = tableKey(get(value, "cda/type"), value);
  const found = typeof key === "string" && table.map !== undefined && Object.hasOwn(table.map, key) ? table.map[key] : table.default;
  if (isNil(found)) return NOTHING;
  return given(table.merge) && isTree(found) && isTree(table.merge) ? { ...found, ...table.merge } : found;
}

/** How many `*` a step that means "every item" is written with, or 0 for any other step. */
const everyDepth = (key: Step | null | undefined): number => (typeof key === "string" && key.length > 0 && [...key].every((char) => char === "*") ? key.length : 0);

function bare(node: Value): Value {
  if (isTree(node)) {
    if (has(node, "fhir/value")) return node["fhir/value"];
    if (has(node, "fhir/type")) {
      const { "fhir/type": _, ...rest } = node;
      return rest;
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, bare(value)]));
  }
  return isList(node) ? node.map(bare) : node;
}

const meaningful = (value: Value): Value => (isNullFlavor(value) ? null : value);
const or = (value: Value, fallback: Value): Value => (given(value) ? value : fallback);

/** The value a path leads to. A step through a list gives the list of what each item holds. */
export function valueAt(node: Value, path: readonly Step[], at = 0, fallback: Value = null): Value {
  const key = at < path.length ? path[at] : null;
  if (isNil(key)) return isList(node) ? node.map((item) => or(meaningful(item), fallback)) : or(meaningful(node), fallback);
  if (everyDepth(key) > 0) {
    const all = items(node).map((item) => valueAt(item, path, at + 1, fallback));
    if (all.length === 0) return null;
    let wrapped: Value = all;
    for (let stars = everyDepth(key); stars > 1; stars--) wrapped = [wrapped];
    return wrapped;
  }
  if (key === "_revinclude") return null;
  return valueAt(stepped(node, key), path, at + 1, fallback);
}

function field(node: Value, key: string): Value {
  const found = get(node, key);
  return isNullFlavor(found) ? null : found;
}

function stepped(node: Value, key: Step): Value {
  if (isTree(key)) {
    return (isList(node) ? node : [node]).filter((item) => {
      const plain = bare(item);
      return !isNil(plain) && matchesLoosely(plain, key);
    });
  }
  if (typeof key === "number") {
    if (!isList(node)) return null;
    if (key < 0) {
      if (node.length + key < 0) throw new RangeError("index out of bounds");
      return node[node.length + key];
    }
    return key < node.length ? node[key] : null;
  }
  if (key.endsWith(".*")) {
    const prefix = `${key.slice(0, -2)}.`;
    return (isTree(node) ? Object.keys(node) : []).filter((own) => own.startsWith(prefix)).flatMap((own) => items(get(node, own)));
  }
  if (key.endsWith("?")) return or(get(node, key.slice(0, -1)), node);
  if (isList(node)) return node.map((item) => field(item, key));
  return field(node, key);
}

function patterned(base: Value, pattern: Pattern, extra: Written): Value {
  return added(added(isNil(base) ? {} : base, pattern), extra === NOTHING ? null : extra);
}

function written(acc: Value, path: readonly Step[], keys: readonly Step[], at: number, value: Value, mode: Mode, apply: Apply, annotation: string | undefined): Written {
  const key = at < keys.length ? keys[at] : null;
  const rest = at + 1;
  const deeper = (target: Value, step: Step, from: number, item: Value): Written => written(target, [...path, step], keys, from, item, mode, apply, annotation);

  if (isTree(key)) {
    const single = Number.isInteger(keys[rest]);
    const next = single ? rest + 1 : rest;
    const all = items(isNil(acc) ? [] : acc);
    const filled = (item: Value, index: number, own: Value): Value => patterned(item, key, deeper(added(isNil(item) ? {} : item, key), index, next, own));
    if (mode === "const") return sequence(all.map((item, index) => (isNil(item) || matches(item, key) ? filled(item, index, value) : item)));
    const values = single ? [value] : value;
    if (all.some((item) => matches(item, key))) {
      const paired = items(values);
      return sequence(all.slice(0, paired.length).map((item, index) => (matches(item, key) ? filled(item, index, paired[index]) : item)));
    }
    const fresh = items(values)
      .filter((item) => !isNil(item))
      .map((item, index) => {
        const made = written(key, [...path, key, index], keys, next, item, mode, apply, annotation);
        return added(key, made === NOTHING ? null : made);
      });
    const joined = [...all, ...fresh];
    return joined.length === 0 ? null : sequence(joined);
  }

  if (typeof key === "number" && key >= 0) {
    const fresh = deeper(get(acc, key), key, rest, value);
    if (fresh === NOTHING) return acc;
    const size = count(acc);
    if (size - 1 < key) {
      let padded: Value = isNil(acc) ? [] : acc;
      for (let i = size; i < key; i++) padded = added(padded, null);
      return added(padded, fresh);
    }
    const out = [...items(acc)];
    out[key] = fresh;
    return out;
  }

  if (typeof key === "number") {
    if (key !== -1) throw new Error("only -1 is allowed as a negative index in a path");
    const fresh = deeper(lastOf(acc), count(acc) - 1, rest, value);
    return added(isNil(acc) ? [] : acc, fresh === NOTHING ? null : fresh);
  }

  if (typeof key === "string" && key.endsWith(".*")) {
    const plain = key.slice(0, -2);
    return withField(
      acc,
      plain,
      items(value).map((item) => {
        const made = written(null, [...path, plain], keys, rest, item, mode, apply, annotation);
        return made === NOTHING ? null : made;
      }),
    );
  }

  if (typeof key === "string" && key.endsWith("?")) {
    const plain = key.slice(0, -1);
    return written(acc, [...path, plain], [plain, ...keys.slice(rest)], 0, value, mode, apply, annotation);
  }

  if (everyDepth(key) > 0) {
    let flat: Value = value;
    for (let stars = everyDepth(key); stars > 1; stars--) flat = sequence(items(flat).flatMap((inner) => items(inner)));
    if (mode === "const") {
      return items(acc).map((item, index) => {
        const made = deeper(item, index, rest, flat);
        return made === NOTHING ? null : made;
      });
    }
    const values = items(flat);
    const targets = isNil(acc) ? values.map(() => null) : items(acc).slice(0, values.length);
    const result = sequence(targets.map((item, index) => deeper(item, index, rest, values[index])).filter((item): item is Value => item !== NOTHING));
    return isBlank(result) ? NOTHING : result;
  }

  if (key === "_revinclude") return acc;

  if (isNil(key) && rest >= keys.length) return apply ? apply(value, path) : value;
  if (isNil(key)) throw new Error("a path holds an empty step");

  const fresh = deeper(get(acc, key), key, rest, value);
  if (fresh === NOTHING) return acc;
  const annotated = (item: Value): Value => (annotation === undefined ? item : withField(item, "cda/type-annotation", annotation));
  return withField(acc, key, annotated(fresh));
}

function hasContent(value: Value): boolean {
  if (isTree(value)) return !isNullFlavor(value) && Object.keys(value).length > 0;
  if (isList(value)) return !value.every((item) => isEmpty(item));
  return typeof value === "string";
}

const filledAt = (acc: Value, path: readonly Step[] | undefined): boolean => hasContent(valueAt(acc, path ?? []));

function holds(value: Value, expected: Value): boolean {
  if (isTree(value) && isTree(expected)) return Object.entries(expected).every(([key, item]) => has(value, key) && same(value[key], item));
  return same(value, expected);
}

function uuidOf(seed: string): string {
  const hex = createHash("md5").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** The id of a resource whose element carries none: the same for the same place in the same kind of document. */
export function idAt(path: readonly Step[]): string {
  return uuidOf(path.map((step) => (typeof step === "object" ? JSON.stringify(step) : String(step))).join("/"));
}

function applied(rule: Rule, source: Value, acc: Value, path: readonly Step[], context: Tree): Value {
  const fixed = rule.const;
  const isConst = Object.hasOwn(rule, "const");
  const target = rule.fhir ?? [];
  const exists = filledAt(acc, rule.fhir);
  const dependencyExists = filledAt(acc, rule.dependsOn);
  const from = given(fixed) ? [] : (rule.cda ?? []);
  const fromContext = rule.context === undefined ? null : get(context, rule.context);
  const nested = rule.rules;

  let apply: Apply;
  if (Object.hasOwn(rule, "cdaValue") && Object.hasOwn(rule, "fhirValue")) {
    apply = (value) => (holds(value, rule.cdaValue) ? rule.fhirValue : NOTHING);
  } else if (nested !== undefined) {
    apply = (value, at) => {
      if (isBlank(value)) return NOTHING;
      const result = isList(value)
        ? sequence(value.map((item, index) => mapped(nested, null, item, [...at, index], context)))
        : isTree(value)
          ? mapped(nested, null, value, at, context)
          : null;
      return isBlank(result) ? NOTHING : result;
    };
  } else if (rule.translate !== undefined) {
    const table = rule.translate;
    apply = (value) => translated(value, table);
  } else if (isConst) {
    apply = () => fixed;
  } else if (from[from.length - 1] === "_id") {
    apply = (value, at) => (isNil(value) || (typeof value === "string" && isBlankText(value)) ? idAt(at) : value);
  }

  const fallback = rule.dependsOn === undefined || dependencyExists ? rule.default : null;
  const value = given(fromContext) ? fromContext : valueAt(source, from, 0, fallback ?? null);

  if ((rule.override === false && exists) || (rule.dependsOn !== undefined && !dependencyExists && !given(fallback))) return acc;
  const result = written(acc, path, target, 0, value, isConst ? "const" : "regular", apply, rule.typeAnnotation);
  return result === NOTHING ? null : result;
}

/** What a mapping makes of a value of the document, added to what `acc` already holds. */
export function mapped(rules: readonly Rule[], acc: Value, source: Value, path: readonly Step[], context: Tree): Value {
  if (!given(source)) return acc;
  return rules.reduce<Value>((out, rule) => applied(rule, source, out, path, context), acc);
}
