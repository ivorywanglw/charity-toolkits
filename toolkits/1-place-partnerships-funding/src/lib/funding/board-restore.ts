/**
 * Restoring an older copy must not bring back records that a later file has replaced. The words
 * come from the copy. The record IDs carry on from the last file that this browser saved.
 */
import { newId } from 'record-helpers';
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
import { ownNumber } from './identifiers.ts';

type Owned = Board & { settings: Pick<AppSettings, 'orgName' | 'orgNumber' | 'defaultCountry'> };

const recordIds = ({ board, withdrawn }: Board) =>
	[...board, ...withdrawn].flatMap(({ checks }) =>
		Object.values(checks).flatMap((check) => [check.recordId, check.supersedes])
	);

/**
 * Whether the copy holds the same charity's work as this browser. Without two numbers to compare,
 * a copy with no name was probably saved before someone filled it in, and records in common show
 * that a name was only corrected.
 */
export function sameWork(copy: Owned, here: Owned): boolean {
	const [number, numberHere] = [copy, here].map((work) => ownNumber(work.settings).id);
	if (number && numberHere) return number === numberHere;
	const [name, nameHere] = [copy, here].map((w) => w.settings.orgName.trim().toLowerCase());
	const known = new Set(recordIds(here));
	return !name || name === nameHere || recordIds(copy).some((id) => id !== null && known.has(id));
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
			recordId: newId(),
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

/**
 * For a copy that somebody edited by hand. Any answer may now say something else than the record or
 * the source under its ID, so all of them get new IDs, and whoever saves the next file confirms them.
 */
export function renewRecords({ board, withdrawn }: Board): Board {
	const renew = <T extends WithdrawnItem>(item: T): T => {
		// By address, because one of the answers that shared a page may now name another.
		const urls = new Set(Object.values(item.checks).map((check) => check.url));
		const sources = new Map([...urls].map((url) => [url, newId()]));
		const checks = Object.entries(item.checks).map(([key, check]) => [
			key,
			!check.recordId
				? check
				: {
						...check,
						recordId: newId(),
						supersedes: lastExported(check),
						sourceId: check.sourceId && sources.get(check.url),
						exported: false,
						confirmedBy: null
					}
		]);
		return { ...item, checks: Object.fromEntries(checks) as BoardItem['checks'] };
	};
	return { board: board.map(renew), withdrawn: withdrawn.map(renew) };
}
