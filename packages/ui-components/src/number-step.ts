/**
 * Returns a number moved by whole steps and limited to a range.
 *
 * The result is rounded to 15 significant digits so repeated decimal steps don't drift.
 *
 * @param current - The value to start from. Non-finite values, such as `NaN`, count as `0`.
 * @param direction - The number of steps to move. Negative values move down.
 * @param step - The size of one step.
 * @param min - The lowest allowed result, inclusive. Defaults to `-Infinity`.
 * @param max - The highest allowed result, inclusive. Defaults to `Infinity`.
 */
export function stepNumber(
  current: number,
  direction: number,
  step: number,
  min = -Infinity,
  max = Infinity,
) {
  return Math.min(
    max,
    Math.max(
      min,
      Number(((Number.isFinite(current) ? current : 0) + direction * step).toPrecision(15)),
    ),
  );
}
