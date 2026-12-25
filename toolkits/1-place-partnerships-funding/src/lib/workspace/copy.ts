/**
 * A copy of everything this browser holds for the toolkit, as a file someone can keep and restore.
 * It includes the record IDs that later files of confirmed facts need to correct earlier ones.
 */
import { isUnedited, withChecksum } from 'record-helpers';
import { readSettings, type AppSettings } from '../client/settings.ts';
import {
	parseBoard,
	parseWithdrawn,
	type BoardItem,
	type WithdrawnItem
} from '../funding/board.ts';
import { renewRecords } from '../funding/board-restore.ts';
import { parseProject, type SavedProject } from '../funding/project.ts';
import { plural } from '../format.ts';
import {
	parseSavedWorkspaces,
	parseShortlist,
	type SavedWorkspace,
	type ShortlistPeer
} from './shortlist.ts';

const FORMAT = 'place-partnerships-funding-copy/1';

export type Work = {
	settings: AppSettings;
	project: SavedProject;
	shortlist: ShortlistPeer[];
	board: BoardItem[];
	withdrawn: WithdrawnItem[];
	saved: SavedWorkspace[];
};

/** Reads work from storage or a file, dropping whatever the app cannot use. */
export const parseWork = (raw: Record<string, unknown>): Work => ({
	settings: readSettings(raw.settings),
	project: parseProject(raw.project),
	shortlist: parseShortlist(raw.shortlist),
	board: parseBoard(raw.board),
	withdrawn: parseWithdrawn(raw.withdrawn),
	saved: parseSavedWorkspaces(raw.saved)
});

export const writeCopy = (work: Work, now: Date): string =>
	JSON.stringify(
		withChecksum({ format: FORMAT, savedOn: now.toISOString(), ...parseWork(work) }),
		null,
		2
	);

/** True when nothing that the file holds was dropped or changed in reading it. */
function kept(raw: unknown, read: unknown): boolean {
	if (raw === null || typeof raw !== 'object') return raw === read;
	if (read === null || typeof read !== 'object' || Array.isArray(raw) !== Array.isArray(read))
		return false;
	if (Array.isArray(raw) && raw.length !== (read as unknown[]).length) return false;
	return Object.entries(raw).every(([key, value]) =>
		kept(value, (read as Record<string, unknown>)[key])
	);
}

/** `edited` is also true for copies from before this toolkit wrote a checksum. */
export type Copy = { savedOn: string; edited: boolean; work: Work };

/** Throws, in words for the page, unless all of the file can be used. */
export function readCopy(text: string): Copy {
	let raw: Record<string, unknown> | null;
	try {
		raw = JSON.parse(text);
	} catch {
		throw new Error('This file is damaged, or it is not a copy from this toolkit.');
	}
	if (raw?.format !== FORMAT)
		throw new Error(
			'This file is not a copy from this toolkit. A file of confirmed facts cannot bring your board back.'
		);
	const { format: _, savedOn, checksum, ...rest } = raw;
	const work = parseWork(rest);
	const whole = Object.keys(work).every((key) => key in rest) && kept(rest, work);
	if (!whole || typeof savedOn !== 'string' || !Number.isFinite(Date.parse(savedOn)))
		throw new Error('This copy is damaged.');
	const edited = !isUnedited(raw);
	return { savedOn, edited, work: edited ? { ...work, ...renewRecords(work) } : work };
}

/** What someone would lose or get back, in a few words. */
export const describeWork = ({ board, shortlist, saved, withdrawn }: Work): string =>
	[
		`${plural(board.length, 'programme')} on the board`,
		plural(shortlist.length, 'shortlisted charity', 'shortlisted charities'),
		plural(saved.length, 'saved workspace'),
		...(withdrawn.length
			? [`${plural(withdrawn.length, 'removed programme')} that an earlier file named`]
			: [])
	]
		.join(', ')
		.replace(/, (?=[^,]*$)/, ' and ');
