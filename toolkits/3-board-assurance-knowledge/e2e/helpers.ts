import { expect, type Page } from '@playwright/test';

export async function loadExample(page: Page) {
	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Show me an example charity' }).click();
	await expect(page.getByRole('table')).toBeVisible();
}
