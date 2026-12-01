/** A value the rules read from a document or write into a resource. */
export type Value = string | number | boolean | null | undefined | readonly Value[] | { readonly [key: string]: Value };
export type Tree = { readonly [key: string]: Value };

/** Fields a list item must already hold, or is given, where a path steps through a list. */
export type Pattern = Tree;

/**
 * One step of a path. A name steps into a field; `-name` is an attribute, `#Name` the children that declare a template, `name.*` every
 * field that starts with the name. A number is an index, `*` is every item, and a pattern is the items that match it.
 */
export type Step = string | number | Pattern;

/** Codes to replace as they are copied: `map` by the source code, `default` for any other, and `merge` added to whichever is taken. */
export interface Translation {
  readonly map?: Readonly<Record<string, Value>>;
  readonly default?: Value;
  readonly merge?: Value;
}

/**
 * One line of a mapping: the value at `cda` in the document goes to `fhir` in the resource.
 * - `const` writes a fixed value instead of one from the document.
 * - `rules` maps the value with a mapping of its own; each item of a list is mapped apart.
 * - `cdaValue` with `fhirValue` writes `fhirValue` only where the document holds `cdaValue`.
 * - `translate` replaces a code through a table.
 * - `default` is written where the document holds nothing.
 * - `override: false` leaves a field an earlier rule filled as it is.
 * - `dependsOn` skips the rule unless that field of the resource is filled.
 * - `context` takes the value from the document's shared context instead of `cda`.
 */
export interface Rule {
  readonly id?: string;
  readonly cda?: readonly Step[];
  readonly fhir?: readonly Step[];
  readonly const?: Value;
  readonly rules?: readonly Rule[];
  readonly cdaValue?: Value;
  readonly fhirValue?: Value;
  readonly translate?: Translation;
  readonly default?: Value;
  readonly override?: false;
  readonly dependsOn?: readonly Step[];
  readonly context?: string;
  readonly typeAnnotation?: string;
}

export interface SectionRules {
  readonly rules?: readonly Rule[];
  readonly entriesRequired?: boolean;
}
