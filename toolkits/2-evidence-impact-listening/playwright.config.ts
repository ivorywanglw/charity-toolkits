import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	timeout: 60_000,
	forbidOnly: !!process.env.CI,
	use: { baseURL: 'http://localhost:4174', acceptDownloads: true, actionTimeout: 5_000 },
	projects: [
		{ name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
		{
			name: 'phone',
			grep: /@phone/,
			use: { viewport: { width: 375, height: 760 }, hasTouch: true }
		},
		{
			name: 'firefox',
			use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 900 } }
		},
		// The engine behind Safari, not Safari itself.
		{
			name: 'webkit',
			use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 } }
		},
		{
			name: 'webkit-phone',
			grep: /@phone/,
			use: { ...devices['iPhone SE (3rd gen)'] }
		}
	],
	webServer: {
		command: 'npx vite build && npx vite preview --port 4174 --strictPort',
		url: 'http://localhost:4174',
		reuseExistingServer: false
	}
});
