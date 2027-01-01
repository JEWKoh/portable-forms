import { describe, expect, it } from 'vitest';
import { assertStep, createMemoryBackend, EXPECTED_STEP, StepError, type Backend } from './backend.js';
import { loadSteps } from './migrations.js';

function fake(step: number): Backend {
  return { store: createMemoryBackend().store, step: () => Promise.resolve(step), migrate: () => Promise.resolve([]), close: () => Promise.resolve() };
}

describe('database steps', () => {
  it('T-STO-007: the step files are numbered 1, 2, 3 without a gap, for both databases, and the server expects the last', () => {
    for (const kind of ['postgres', 'mongo'] as const) {
      const steps = loadSteps(kind);
      expect(steps.length, kind).toBeGreaterThan(0);
      expect(steps.map((s) => s.step), kind).toEqual(steps.map((_, i) => i + 1));
      expect(steps.length).toBe(EXPECTED_STEP);
    }
  });

  it('T-STO-006: a database on step 0 is refused with a plain message that names the command', async () => {
    await expect(assertStep(fake(0))).rejects.toThrow(StepError);
    await expect(assertStep(fake(0))).rejects.toThrow(/step 0.*step 2.*npm run migrate/s);
  });

  it('T-STO-006: a database on a newer step is refused too, and the right step passes', async () => {
    await expect(assertStep(fake(EXPECTED_STEP + 1))).rejects.toThrow(/newer/);
    await expect(assertStep(fake(EXPECTED_STEP))).resolves.toBe(EXPECTED_STEP);
  });

  it('T-STO-006: the message holds no connection string or stack', async () => {
    const error = (await assertStep(fake(0)).then(() => new Error('no error'), (e: unknown) => e)) as Error;
    expect(error.message).not.toMatch(/postgres:|mongodb:|\bat \S+\.ts/);
  });
});
