/**
 * Restoring an older copy must not bring back records that a later file has replaced. The words
 * come from the copy. The record IDs carry on from the last file that this browser saved.
 */
import type { AppSettings } from '../client/settings.ts';
import {
	BOARD_CHECK_KEYS,
	lastExported,
	withdrawnItem,
	type Board,
	type BoardCheck,
	type BoardCheckKey,
	type BoardItem,
	type WithdrawnItem
} from './board.ts';

type Named = Pick<AppSettings, 'orgName' | 'orgNumber'>;

/** False when both say which charity they are for and it is not the same one. */
export function sameCharity(a: Named, b: Named): boolean {
	const key = a.orgNumber && b.orgNumber ? 'orgNumber' : 'orgName';
	const [one, other] = [a, b].map((settings) => settings[key].trim().toLowerCase());
	return !one || !other || one === other;
}

export function carryOn(copy: Board, here: Board, now: Date): Board {
	const byId = <T extends WithdrawnItem>(items: T[]) => new Map(items.map((i) => [i.id, i]));
	const known = byId<WithdrawnItem>([...here.withdrawn, ...here.board]);
	/** What would stay if someone removed everything that is here now. */
	const cleared = byId([
		...here.withdrawn,
		...here.board.flatMap((item) => withdrawnItem(item, now) ?? [])
	]);

	function check({ id, checks }: WithdrawnItem, key: BoardCheckKey): BoardCheck {
		const theirs = checks[key];
		const ours = known.get(id)?.checks[key];
		// This browser never put this check in a file, or the copy knows a later file.
		if (!ours?.exportedAt || ours.exportedAt <= (theirs.exportedAt ?? '')) return theirs;
		if (ours.recordId === theirs.recordId) return ours;
		const { exportedAt } = ours;
		const supersedes = lastExported(ours);
		if (supersedes === lastExported(theirs)) return { ...theirs, exportedAt };
		if (theirs.answer === 'unknown') return cleared.get(id)!.checks[key];
		return {
			...theirs,
			recordId: crypto.randomUUID(),
			supersedes,
			exported: false,
			exportedAt
		};
	}
	const carry = <T extends WithdrawnItem>(item: T): T => ({
		...item,
		checks: Object.fromEntries(
			BOARD_CHECK_KEYS.map((key) => [key, check(item, key)])
		) as BoardItem['checks']
	});

	const inCopy = byId<WithdrawnItem>([...copy.board, ...copy.withdrawn]);
	return {
		board: copy.board.map(carry),
		withdrawn: [
			...copy.withdrawn.map(carry),
			...[...cleared.values()].filter((item) => !inCopy.has(item.id))
		]
	};
}
