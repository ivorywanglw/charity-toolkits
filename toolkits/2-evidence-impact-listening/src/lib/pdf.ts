import { createTypstCompiler } from '@myriaddreamin/typst.ts/compiler';
import {
	disableDefaultFontAssets,
	loadFonts
} from '@myriaddreamin/typst.ts/dist/esm/options.init.mjs';
import bold from '@expo-google-fonts/source-sans-3/700Bold/SourceSans3_700Bold.ttf?url';
import regular from '@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf?url';
import type { Printable } from './document';
import template from './report.typ?raw';

/**
 * Makes the PDF inside the browser with Typst. The compiler is 28 MB (11 MB compressed), so it is
 * fetched only when someone asks for a PDF. By default typst.ts downloads fonts from a public CDN;
 * this uses fonts served with the page instead.
 */

let compiler: Promise<ReturnType<typeof createTypstCompiler>> | undefined;

async function start() {
	const typst = createTypstCompiler();
	await typst.init({
		getModule: () => loadCompiler(),
		beforeBuild: [disableDefaultFontAssets(), loadFonts([regular, bold], { assets: false })]
	});
	return typst;
}

/** The compiler is stored compressed, because Cloudflare refuses single files over 25 MiB. */
async function loadCompiler(): Promise<ArrayBuffer> {
	const response = await fetch(`${import.meta.env.BASE_URL}typst-compiler.wasm.gz`);
	if (!response.ok || !response.body) throw new Error('The PDF maker could not be loaded.');
	const bytes = new Uint8Array(await response.arrayBuffer());
	// Some servers unpack .gz files on the way out. The first two bytes say which one arrived.
	if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer;
	const unpacked = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	return new Response(unpacked).arrayBuffer();
}

/** The first few letters that the PDF font cannot draw. Without this they print as empty boxes. */
export function cannotDraw(report: Printable): string {
	const letters = [...JSON.stringify(report)].filter(
		(c) =>
			!/[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u.test(
				c
			) || /\p{Emoji_Presentation}/u.test(c)
	);
	return [...new Set(letters)].slice(0, 5).join(' ');
}

export async function makePdf(report: Printable): Promise<Blob> {
	compiler ??= start();
	const typst = await compiler.catch((error) => {
		compiler = undefined;
		throw error;
	});
	typst.addSource('/main.typ', template);
	typst.mapShadow('/report.json', new TextEncoder().encode(JSON.stringify(report)));
	const { result, diagnostics } = await typst.compile({ mainFilePath: '/main.typ', format: 1 });
	if (!result) throw new Error(`The PDF could not be made. ${JSON.stringify(diagnostics)}`);
	return new Blob([result as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
