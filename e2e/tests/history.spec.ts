import { test } from '@playwright/test';
import { historyWords, restoreOlder } from './journeys';

test('T-HIS-008: changes, a publish and the creation show as entries with words in the history', async ({ page }) => {
  await historyWords(page);
});

test('T-RST-004: an earlier state is compared, restored after a confirmation, and the published version stays', async ({ page }) => {
  await restoreOlder(page);
});
