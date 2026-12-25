import type { PlaceMode } from '#lib/place/types.js';

export const mode: PlaceMode = {
	id: 'needs',
	label: 'Local need',
	description:
		'One indicator at a time, such as fuel poverty or older residents, with the charities that work there. London only.',
	order: 20,
	load: () => import('./NeedsMode.svelte')
};
