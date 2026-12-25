import { defineConfig, devices } from '@playwright/test';

/** Tests the built site, so run `pnpm build` first. */
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	use: { baseURL: 'http://localhost:4173' },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	],
	webServer: { command: 'pnpm preview --port 4173 --strictPort', port: 4173 }
});
