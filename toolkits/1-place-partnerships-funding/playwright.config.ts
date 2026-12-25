import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests. `e2e/mock-services.mjs` answers for the charity register, postcodes and service
 * directories, so no network or key is needed. They run on the development server because
 * `vite preview` cannot load the Worker's `cloudflare:` modules.
 */
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
	testDir: 'e2e',
	timeout: 60_000,
	expect: { timeout: 15_000 },
	workers: 2,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } } }],
	webServer: {
		command: `node --import=./e2e/mock-services.mjs node_modules/vite/bin/vite.js dev --port ${port} --strictPort`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
		timeout: 180_000,
		stdout: 'ignore',
		stderr: 'pipe'
	}
});
