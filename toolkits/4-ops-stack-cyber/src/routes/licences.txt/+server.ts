/** The licence notices that must travel with the built site. The repository has them already. */
import { text } from '@sveltejs/kit';
import notice from '../../../NOTICE.md?raw';
import font from '../../../node_modules/@fontsource/atkinson-hyperlegible/LICENSE?raw';
import kit from '../../../node_modules/@sveltejs/kit/LICENSE?raw';
import papaparse from '../../../node_modules/papaparse/LICENSE?raw';
import svelte from '../../../node_modules/svelte/LICENSE.md?raw';

export const prerender = true;
export const trailingSlash = 'never';

export function GET() {
	const parts = [
		notice,
		`Atkinson Hyperlegible\n\n${font}`,
		`Svelte\n\n${svelte}`,
		`SvelteKit\n\n${kit}`,
		`Papa Parse\n\n${papaparse}`,
	];
	return text(parts.map((part) => part.trim()).join(`\n\n${'-'.repeat(72)}\n\n`) + '\n');
}
