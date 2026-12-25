import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createGzip, gzipSync } from 'node:zlib';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const COMPILER = 'typst-compiler.wasm.gz';

/** Serves the PDF compiler compressed: Cloudflare refuses single files over 25 MiB. */
function typstCompiler(): Plugin {
	const path = createRequire(import.meta.url).resolve(
		'@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm'
	);
	return {
		name: 'typst-compiler',
		configureServer(server) {
			server.middlewares.use(`/${COMPILER}`, (_, response) => {
				createReadStream(path).pipe(createGzip()).pipe(response);
			});
		},
		generateBundle() {
			this.emitFile({
				type: 'asset',
				fileName: COMPILER,
				source: gzipSync(readFileSync(path), { level: 9 })
			});
		}
	};
}

/**
 * The promise that data stays on the computer is enforced by the browser: with this policy the page
 * cannot send anything to another website, whatever its code or its libraries try to do.
 */
const POLICY = [
	"default-src 'none'",
	"script-src 'self' 'wasm-unsafe-eval'",
	"style-src 'self'",
	"font-src 'self'",
	"img-src 'self' data:",
	"connect-src 'self'",
	"base-uri 'none'",
	"form-action 'none'"
].join('; ');

function contentPolicy(): Plugin {
	return {
		name: 'content-policy',
		apply: 'build',
		transformIndexHtml: () => [
			{
				tag: 'meta',
				attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
				injectTo: 'head-prepend'
			}
		]
	};
}

export default defineConfig({
	base: './',
	plugins: [svelte(), typstCompiler(), contentPolicy()],
	build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
	optimizeDeps: { exclude: ['@myriaddreamin/typst.ts', '@myriaddreamin/typst-ts-web-compiler'] },
	test: { include: ['tests/**/*.test.ts'] }
});
