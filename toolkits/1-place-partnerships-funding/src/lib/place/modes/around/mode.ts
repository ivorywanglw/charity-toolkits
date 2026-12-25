import type { PlaceMode } from '#lib/place/types.js';

export const mode: PlaceMode = {
	id: 'around',
	label: 'Charities and places nearby',
	description:
		'Registered charities, community buildings and activity sessions near your postcode. London only.',
	order: 10,
	load: () => import('./AroundMode.svelte')
};
