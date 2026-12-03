/** Fail at the fixture access instead of hiding absent data behind a type assertion. */
export function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Expected fixture element to exist');
  return value;
}
