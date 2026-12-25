import { text } from '@sveltejs/kit';
import font from '../../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/LICENSE?raw';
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
			`# Atkinson Hyperlegible Next\n\n${font}`,
			`# Svelte\n\n${svelte}`,
			`# SvelteKit\n\n${kit}`,
			`# Papa Parse\n\n${papaparse}`
		].join('\n\n')
	);
}
