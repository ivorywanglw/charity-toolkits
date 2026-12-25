import { defineConfig, devices } from '@playwright/test';

const port = 4174;

/** Runs against the built site. Set CHROMIUM_PATH to use a browser that is already installed for Chromium. */
export default defineConfig({
	testDir: 'e2e',
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: `http://localhost:${port}`,
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				launchOptions: { executablePath: process.env.CHROMIUM_PATH },
			},
		},
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		// The engine behind Safari, not Safari itself.
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } },
	],
	webServer: {
		command: `pnpm build && pnpm exec vite preview --port ${port} --strictPort`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
	},
});
