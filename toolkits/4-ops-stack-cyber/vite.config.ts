import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// Set BASE_PATH (for example "/charity-toolkit/it") when the site is served from a sub-folder.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

/** Lets +layout.svelte put the Display menu's script in the page. */
const displayScript = readFileSync(
	createRequire(import.meta.url).resolve('toolkit-style/display.js'),
);
const displayHash =
	`sha256-${createHash('sha256').update(displayScript).digest('base64')}` as const;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: { runes: true },
			adapter: adapter(),
			paths: { base },
			// The promise on every page is that nothing typed here leaves the browser. This policy
			// makes the browser enforce it: the page may only talk to the site it came from.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', displayHash],
					'connect-src': ['self'],
					'img-src': ['self', 'data:'],
					'style-src': ['self', 'unsafe-inline'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['none'],
				},
			},
		}),
	],
	// The name that e2e/plain-http.spec.ts uses for a host without HTTPS.
	preview: { allowedHosts: ['charity.test'] },
	server: { fs: { allow: ['../../packages/toolkit-style'] } },
	test: { include: ['tests/**/*.test.ts'] },
});
