import { defineConfig, devices } from '@playwright/test';

const port = 4174;

/** Runs against the built site. Set CHROMIUM_PATH to use a browser that is already installed. */
export default defineConfig({
	testDir: 'e2e',
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		...devices['Desktop Chrome'],
		baseURL: `http://localhost:${port}`,
		launchOptions: { executablePath: process.env.CHROMIUM_PATH },
	},
	webServer: {
		command: `pnpm build && pnpm exec vite preview --port ${port} --strictPort`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
	},
});
