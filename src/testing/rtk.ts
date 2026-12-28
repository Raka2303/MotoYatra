/* eslint-env jest */

/**
 * Test helper: what an RTK Query mutation hook returns, `[trigger, result]`.
 * `trigger` is the jest mock you pass in; whatever it returns becomes the
 * `unwrap()` value (throw from it to simulate an error).
 */
export function mockMutation(
  trigger: jest.Mock,
  result: Record<string, unknown> = {},
) {
  const wrapped = (...args: unknown[]) => {
    let value: unknown;
    let error: unknown;
    try {
      value = trigger(...args);
    } catch (e) {
      error = e;
    }
    const promise = error ? Promise.reject(error) : Promise.resolve(value);
    return { unwrap: () => promise };
  };
  return [wrapped, { isLoading: false, reset: jest.fn(), ...result }] as const;
}
