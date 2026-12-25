import { createHash } from 'node:crypto';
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
 * The PDF compiler builds a few tiny functions from text, such as “return 0”, which the policy below
 * forbids. This swaps them for ordinary functions and refuses any text not on the list.
 */
const FIXED_FUNCTIONS = `
const fixedFunctions = {
	'return this': () => globalThis,
	'return 0': () => 0,
	'return true': () => true,
	'path|return path': (path) => path
};
function fixedFunction(...text) {
	const known = fixedFunctions[text.join('|')];
	if (known) return known;
	return () => { throw new Error('The PDF compiler asked to run: ' + text.join('|')); };
}
`;

function compilerWithoutEval(): Plugin {
	const uses: Record<string, number> = {
		'typst-ts-web-compiler/pkg/typst_ts_web_compiler.mjs': 2,
		'typst.ts/dist/esm/init.mjs': 1
	};
	return {
		name: 'compiler-without-eval',
		transform(code, id) {
			const file = Object.keys(uses).find((name) => id.split('?')[0]!.endsWith(name));
			if (!file) return;
			const parts = code.split('new Function(');
			if (parts.length !== uses[file]! + 1) this.error(`Check how ${file} now uses Function.`);
			return { code: `${FIXED_FUNCTIONS}\n${parts.join('fixedFunction(')}`, map: null };
		}
	};
}

const displayScript = readFileSync(
	createRequire(import.meta.url).resolve('toolkit-style/display.js'),
	'utf8'
);
const displayHash = createHash('sha256').update(displayScript).digest('base64');

/**
 * Backs up the promise that data stays on the computer. With this policy the browser refuses any
 * background request to another website, even one made by a library. It does not cover links that a
 * person follows, or requests to the site that hosts this page.
 */
const POLICY = [
	"default-src 'none'",
	`script-src 'self' 'wasm-unsafe-eval' 'sha256-${displayHash}'`,
	"style-src 'self'",
	"font-src 'self'",
	"img-src 'self' data:",
	"connect-src 'self'",
	"base-uri 'none'",
	"form-action 'none'"
].join('; ');

/** Puts the Display menu's script in the page, so that the chosen look applies before the first paint. */
function displayMenu(): Plugin {
	return {
		name: 'display-menu',
		transformIndexHtml: () => [{ tag: 'script', children: displayScript, injectTo: 'head-prepend' }]
	};
}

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
	plugins: [svelte(), typstCompiler(), compilerWithoutEval(), displayMenu(), contentPolicy()],
	build: {
		target: 'es2023',
		assetsInlineLimit: 0,
		license: { fileName: 'licences.md' },
		chunkSizeWarningLimit: 900
	},
	optimizeDeps: { exclude: ['@myriaddreamin/typst.ts', '@myriaddreamin/typst-ts-web-compiler'] },
	server: { fs: { allow: ['../../packages/toolkit-style'] } },
	// Some tests try thousands of random files, which is slow while other checks run beside them.
	test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 }
});
