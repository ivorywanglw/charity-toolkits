import type { PlaceMode } from '#lib/place/types.js';

export const mode: PlaceMode = {
	id: 'expansion',
	label: 'Where need outruns provision',
	description:
		'Boroughs where a need is high and few local charities name it as their area. London only.',
	order: 30,
	load: () => import('./ExpansionMode.svelte')
};
