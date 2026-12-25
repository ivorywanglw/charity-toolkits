import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

/** Lets +layout.svelte put the Display menu's script in the page. */
const displayScript = readFileSync(
	createRequire(import.meta.url).resolve('toolkit-style/display.js')
);
const displayHash =
	`sha256-${createHash('sha256').update(displayScript).digest('base64')}` as const;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Nothing that a page loads or sends may go to another site. Svelte sets some styles inline.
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
					'form-action': ['none']
				}
			},
			// Set BASE_PATH (such as /board) to serve the site from a sub-folder.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	],
	// The name that e2e/plain-http.spec.ts uses for a host without HTTPS.
	preview: { allowedHosts: ['board.test'] },
	server: { fs: { allow: ['../../packages/toolkit-style'] } },
	test: { include: ['tests/**/*.test.ts'] }
});
