import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: '.',
	fullyParallel: true,
	reporter: 'line',
	timeout: 600_000,
	use: { baseURL: 'http://localhost:4173' },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } },
		{ name: 'webkit-phone', use: { ...devices['iPhone SE (3rd gen)'] } }
	],
	webServer: {
		command: 'pnpm preview --port 4173 --strictPort',
		cwd: '..',
		port: 4173
	}
});
