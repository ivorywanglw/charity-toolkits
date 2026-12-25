import type { PlaceMode } from '#lib/place/types.js';

export const mode: PlaceMode = {
	id: 'services',
	label: 'Services in public directories',
	description:
		'Services from directories that publish in the national Open Referral UK format. Only a few areas do so yet.',
	order: 15,
	load: () => import('./ServicesMode.svelte')
};
