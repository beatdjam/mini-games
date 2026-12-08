// The tests run in node, but the project has no @types/node and this task does not add a package. This declares the
// one function the comparison test writes the table with.
declare module 'node:fs' {
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  export function writeFileSync(path: string, data: string): void;
}
