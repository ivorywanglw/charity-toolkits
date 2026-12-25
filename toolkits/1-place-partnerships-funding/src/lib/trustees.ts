/** Possible shared trustees between charities, as counts. Names never leave this comparison. */

const TITLES = /\b(qfsm|mbe|obe|cbe|jp|dl|qc|kc|dr|prof|professor|sir|dame|rev|reverend|the|mr|mrs|ms|miss)\b/g;

export function normaliseTrusteeName(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, ' ')
		.replace(TITLES, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** `count` is a name match: two different people can share a name. */
export type BoardOverlap = { a: string; b: string; count: number };

export function sharedBoardCounts(boards: { id: string; names: string[] }[]): BoardOverlap[] {
	const sets = boards.map((board) => ({
		id: board.id,
		names: new Set(board.names.map(normaliseTrusteeName).filter(Boolean))
	}));
	const overlaps: BoardOverlap[] = [];
	for (const [i, a] of sets.entries())
		for (const b of sets.slice(i + 1))
			overlaps.push({
				a: a.id,
				b: b.id,
				count: [...a.names].filter((name) => b.names.has(name)).length
			});
	return overlaps;
}
