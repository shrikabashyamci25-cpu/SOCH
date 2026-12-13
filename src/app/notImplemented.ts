/**
 * Placeholder body for skeleton functions: fails loudly so nothing silently depends on an unbuilt module.
 * Passing the arguments keeps `noUnusedParameters` happy without renaming the documented parameters.
 */
export function notImplemented(name: string, ..._args: unknown[]): never {
  throw new Error(`${name} is not implemented yet (skeleton).`)
}
