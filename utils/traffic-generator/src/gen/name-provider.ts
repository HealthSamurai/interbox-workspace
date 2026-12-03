// Kept apart from names.ts, which imports faker: the workspace's own tests
// type-check the files they reach here without this package's dependencies.
export interface NameProvider {
  firstName(): string;
  lastName(): string;
}
