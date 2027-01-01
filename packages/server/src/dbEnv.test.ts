import { describe, expect, it } from 'vitest';
import { dbTestsRequired, missingDbUrls } from './testing/dbEnv.js';

describe('database test settings', () => {
  it('T-STO-003: the database tests are required in CI and in the db-tests job, and skipped on a developer machine', () => {
    expect(dbTestsRequired({})).toBe(false);
    expect(dbTestsRequired({ CI: 'true' })).toBe(true);
    expect(dbTestsRequired({ CI: 'true', GITHUB_JOB: 'db-tests' })).toBe(true);
    expect(dbTestsRequired({ CI: 'true', GITHUB_JOB: 'check' })).toBe(false);
    expect(dbTestsRequired({ PF_REQUIRE_DB_TESTS: '1' })).toBe(true);
    expect(dbTestsRequired({ CI: 'false' })).toBe(false);
  });

  it('T-STO-003: the missing URLs are named', () => {
    expect(missingDbUrls({})).toEqual(['PF_TEST_POSTGRES_URL', 'PF_TEST_MONGO_URL']);
    expect(missingDbUrls({ PF_TEST_POSTGRES_URL: 'postgres://x', PF_TEST_MONGO_URL: '' })).toEqual(['PF_TEST_MONGO_URL']);
    expect(missingDbUrls({ PF_TEST_POSTGRES_URL: 'postgres://x', PF_TEST_MONGO_URL: 'mongodb://x' })).toEqual([]);
  });

  it('T-STO-003: guard, where the database tests are required both URLs must be set, so they cannot be skipped by mistake', () => {
    if (!dbTestsRequired(process.env)) return;
    expect(missingDbUrls(process.env)).toEqual([]);
  });
});
