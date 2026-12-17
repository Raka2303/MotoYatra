module.exports = {
  root: true,
  extends: '@react-native',
  // Edge Functions are Deno code, checked with `deno lint` in CI.
  ignorePatterns: ['supabase/functions/**'],
};
