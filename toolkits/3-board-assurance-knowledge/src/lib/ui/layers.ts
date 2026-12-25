import type { Layer } from '#lib/rules/types.js';

export const LAYERS: Record<Layer, { label: string; heading: string; meaning: string }> = {
	law: {
		label: 'Must',
		heading: 'You must',
		meaning: 'The law or the regulator requires it. The board cannot opt out.'
	},
	'good-practice': {
		label: 'Expected',
		heading: 'You are expected to',
		meaning: 'Good practice. The board may do it differently if it can explain why.'
	},
	charity: {
		label: 'Yours',
		heading: 'Your charity decides',
		meaning: 'Set by your own governing document or board.'
	}
};
