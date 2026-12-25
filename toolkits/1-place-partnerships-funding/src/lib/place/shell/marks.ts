/**
 * What each kind of thing looks like on the map. The map and its key both draw from here, so the
 * key cannot show a mark the map does not use. Shapes differ as well as colours, so the marks can
 * be told apart in greyscale. Solid marks come from the person's own search or directory; hollow
 * ones are what else is nearby.
 */
export type MarkShape = 'star' | 'pin' | 'circle' | 'ring' | 'square' | 'box';
export type Mark = { label: string; shape: MarkShape; color: string };

export const MARKS = {
	focus: { label: 'Your charity', shape: 'star', color: '#b45309' },
	peer: { label: 'Charity from your search', shape: 'circle', color: '#2337c6' },
	origin: { label: 'Postcode', shape: 'pin', color: '#15171c' },
	service: { label: 'Service', shape: 'square', color: '#9d174d' },
	session: { label: 'Activity session', shape: 'square', color: '#6d28d9' },
	asset: { label: 'Community asset', shape: 'box', color: '#3f434c' },
	nearby: { label: 'Other charity nearby', shape: 'ring', color: '#4a5f5a' }
} as const satisfies Record<string, Mark>;

const OUTLINE: Record<MarkShape, string> = {
	star: '<path d="M12 1l3.3 6.9 7.5 1-5.5 5.2 1.4 7.5L12 18l-6.7 3.6 1.4-7.5L1.2 8.9l7.5-1z"/>',
	pin: '<path d="M12 23C7.5 17 4 13.2 4 9a8 8 0 0 1 16 0c0 4.2-3.5 8-8 14z"/>',
	circle: '<circle cx="12" cy="12" r="10.5"/>',
	ring: '<circle cx="12" cy="12" r="10"/>',
	square: '<rect x="1.5" y="1.5" width="21" height="21" rx="3"/>',
	box: '<rect x="2" y="2" width="20" height="20" rx="3"/>'
};
const HOLLOW: readonly MarkShape[] = ['ring', 'box'];

/** One mark as an inline picture. `count` is for a mark that stands for several places. */
export function markSvg(
	{ shape, color }: Pick<Mark, 'shape' | 'color'>,
	size: number,
	count?: number
): string {
	const hollow = HOLLOW.includes(shape);
	const paint = hollow ? `fill="#fff" stroke="${color}"` : `fill="${color}" stroke="#fff"`;
	const width = ((hollow ? 2.5 : 1.75) * 24) / size;
	const dot = shape === 'pin' ? '<circle cx="12" cy="9" r="3" fill="#fff"/>' : '';
	const text =
		count === undefined
			? ''
			: `<text x="12" y="12" text-anchor="middle" dominant-baseline="central" fill="${hollow ? color : '#fff'}" style="font-weight:700;font-size:${(14 * 24) / size}px">${count}</text>`;
	return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" data-mark="${shape}" aria-hidden="true"><g ${paint} stroke-width="${width.toFixed(2)}" stroke-linejoin="round">${OUTLINE[shape]}</g>${dot}${text}</svg>`;
}

/** The point of the mark that sits on the place: a pin's tip, the middle of anything else. */
export const markAnchor = (shape: MarkShape, size: number): [number, number] => [
	size / 2,
	shape === 'pin' ? size * (23 / 24) : size / 2
];

/** The key for what is on the map now, each kind once. */
export function mapKey(
	kinds: ('focus' | 'peer' | 'origin')[],
	layers: { kind: string; key?: Mark[] }[]
): Mark[] {
	const own = (['focus', 'peer', 'origin'] as const)
		.filter((k) => kinds.includes(k))
		.map((k) => MARKS[k]);
	const all: Mark[] = [
		...own,
		...layers.flatMap((l) => (l.kind === 'points' ? (l.key ?? []) : []))
	];
	return all.filter((mark, i) => all.findIndex((m) => m.label === mark.label) === i);
}
