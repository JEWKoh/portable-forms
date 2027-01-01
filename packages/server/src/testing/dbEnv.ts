type Env = Record<string, string | undefined>;

export const DB_ENV_NAMES = ['PF_TEST_POSTGRES_URL', 'PF_TEST_MONGO_URL'] as const;

/**
 * True where the database tests must run and a missing URL is a failure, not a skip.
 * That is any continuous integration run that is not a known job without databases (GitHub sets GITHUB_JOB),
 * and any run with PF_REQUIRE_DB_TESTS=1. On a developer machine the tests skip when the URLs are unset.
 */
export function dbTestsRequired(env: Env): boolean {
  if (env['PF_REQUIRE_DB_TESTS'] === '1') return true;
  if (env['CI'] !== 'true') return false;
  const job = env['GITHUB_JOB'];
  return job === undefined || job === 'db-tests';
}

/** The names of the database URLs that are not set. */
export function missingDbUrls(env: Env): string[] {
  return DB_ENV_NAMES.filter((name) => !env[name]);
}
