import { text } from '@sveltejs/kit';
import atkinson from 'toolkit-style/fonts/AtkinsonHyperlegibleNext-OFL.txt?raw';
import baskerville from 'toolkit-style/fonts/LibreBaskerville-OFL.txt?raw';
import outfit from 'toolkit-style/fonts/Outfit-OFL.txt?raw';
import tabler from 'toolkit-style/icons/LICENSE?raw';
import kit from '../../../node_modules/@sveltejs/kit/LICENSE?raw';
import papaparse from '../../../node_modules/papaparse/LICENSE?raw';
import svelte from '../../../node_modules/svelte/LICENSE.md?raw';
import notices from '../../../THIRD-PARTY-NOTICES.md?raw';

export const prerender = true;

/** These licences ask for their text to travel with every copy, and the built site is one. */
export function GET() {
	return text(
		[
			notices,
			`# Outfit\n\n${outfit}`,
			`# Libre Baskerville\n\n${baskerville}`,
			`# Atkinson Hyperlegible Next\n\n${atkinson}`,
			`# Tabler Icons\n\n${tabler}`,
			`# Svelte\n\n${svelte}`,
			`# SvelteKit\n\n${kit}`,
			`# Papa Parse\n\n${papaparse}`
		].join('\n\n')
	);
}
