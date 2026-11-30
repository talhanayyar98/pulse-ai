/** `values` without `value` if it's there (as judged by `same`), else with it added at the end. */
export function toggle<T>(
  values: readonly T[],
  value: T,
  same: (a: T, b: T) => boolean = Object.is,
): T[] {
  return values.some((existing) => same(existing, value))
    ? values.filter((existing) => !same(existing, value))
    : [...values, value];
}
