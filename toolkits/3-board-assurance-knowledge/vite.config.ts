import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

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
