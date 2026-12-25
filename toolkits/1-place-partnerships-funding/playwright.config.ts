import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the built Worker. `e2e/worker.js` answers for postcodes and
 * service directories, and the charities are the invented ones in `tests/fixtures/register.sql`, so no network, key or Cloudflare account is needed.
 */
const port = Number(process.env.E2E_PORT ?? 4173);
const viewport = { width: 1440, height: 960 };

export default defineConfig({
	testDir: 'e2e',
	timeout: 60_000,
	expect: { timeout: 15_000 },
	workers: 2,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: `http://localhost:${port}`,
		trace: 'retain-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				viewport,
				// Set E2E_CHROMIUM to use a browser that is already installed.
				launchOptions: { executablePath: process.env.E2E_CHROMIUM || undefined }
			}
		},
		{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
		// The engine behind Safari, not Safari itself.
		{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport } }
	],
	webServer: {
		command: `pnpm build && pnpm exec wrangler d1 execute tests --local --config e2e/wrangler.jsonc --file tests/fixtures/register.sql && pnpm exec wrangler dev --config e2e/wrangler.jsonc --port ${port}`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
		timeout: 180_000,
		stdout: 'ignore',
		stderr: 'pipe'
	}
});
