/**
 * What the three views share: the search result, the shortlist, the funding board and saved
 * workspaces. The last three live in this browser's storage. The board and saved workspaces never
 * leave it. The server sees the shortlist only when it drafts a summary, and keeps none of it.
 */
import {
	DEFAULT_SETTINGS,
	loadSettings,
	saveSettings,
	SETTINGS_KEY,
	type AppSettings
} from '#lib/client/settings.js';
import {
	readdBoardItem,
	withdrawnItem,
	type BoardItem,
	type WithdrawnItem
} from '#lib/funding/board.js';
import { markExported } from '#lib/funding/board-exchange.js';
import { carryOn, sameCharity } from '#lib/funding/board-restore.js';
import { parseProject, type SavedProject } from '#lib/funding/project.js';
import type { PeerSearch } from '#lib/server/charity.js';
import { parseWork, type Work } from './copy.js';
import {
	MAX_SHORTLIST,
	toShortlistPeer,
	type SavedWorkspace,
	type ShortlistPeer
} from './shortlist.js';

const KEYS = {
	shortlist: 'toolkit1_shortlist',
	board: 'toolkit1_funding_board',
	withdrawn: 'toolkit1_withdrawn_programmes',
	saved: 'toolkit1_workspaces',
	project: 'toolkit1_project'
} as const;
/** Partner drafts of the app this toolkit grew from. They could hold a contact email and notes. */
const OLD_DRAFTS = 'cpf_place_partner_draft_v1:';

function read(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

class Workspace {
	/** False until the browser's storage has been read. */
	ready = $state(false);
	/** Set when the browser refused to store something, so the page can say so. */
	storageFailed = $state(false);
	settings = $state<AppSettings>({ ...DEFAULT_SETTINGS });
	/** Null while a search is running or before the first one. */
	result = $state.raw<PeerSearch | null>(null);
	searching = $state(false);
	#shortlist = $state.raw<ShortlistPeer[]>([]);
	#board = $state.raw<BoardItem[]>([]);
	#withdrawn = $state.raw<WithdrawnItem[]>([]);
	#saved = $state.raw<SavedWorkspace[]>([]);
	#project = $state.raw<SavedProject>(parseProject(null));

	load() {
		if (this.ready) return;
		this.#readAll();
		// Earlier versions kept contact details, and a removed programme's words. Saving again drops them.
		saveSettings(this.settings);
		if (this.#withdrawn.length) this.#setWithdrawn(this.#withdrawn);
		// Another tab saved something. Without this, the next save here would undo it.
		window.addEventListener('storage', () => this.#readAll());
		this.ready = true;
	}

	#readAll() {
		this.settings = loadSettings();
		const work = parseWork(
			Object.fromEntries(Object.entries(KEYS).map(([name, key]) => [name, read(key)]))
		);
		this.#shortlist = work.shortlist;
		this.#board = work.board;
		this.#withdrawn = work.withdrawn;
		this.#saved = work.saved;
		this.#project = work.project;
	}

	#write(key: string, value: unknown) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
			this.storageFailed = false;
		} catch {
			this.storageFailed = true;
		}
	}

	get shortlist() {
		return this.#shortlist;
	}
	set shortlist(peers: ShortlistPeer[]) {
		this.#shortlist = peers.slice(0, MAX_SHORTLIST);
		this.#write(KEYS.shortlist, this.#shortlist);
	}

	get board() {
		return this.#board;
	}
	set board(items: BoardItem[]) {
		this.#board = items;
		this.#write(KEYS.board, items);
	}

	/** The IDs of removed programmes whose answers an exported file still carries. */
	get withdrawn() {
		return this.#withdrawn;
	}
	#setWithdrawn(items: WithdrawnItem[]) {
		this.#withdrawn = items;
		this.#write(KEYS.withdrawn, items);
	}

	get saved() {
		return this.#saved;
	}
	set saved(items: SavedWorkspace[]) {
		this.#saved = items;
		this.#write(KEYS.saved, items);
	}

	get project() {
		return this.#project;
	}
	set project(project: SavedProject) {
		this.#project = project;
		this.#write(KEYS.project, project);
	}

	saveSettings(settings: AppSettings) {
		this.settings = settings;
		saveSettings(settings);
	}

	isShortlisted(id: string) {
		return this.#shortlist.some((p) => p.id === id);
	}

	toggleShortlist(peer: ShortlistPeer) {
		this.shortlist = this.isShortlisted(peer.id)
			? this.#shortlist.filter((p) => p.id !== peer.id)
			: [...this.#shortlist, toShortlistPeer(peer)];
	}

	addToShortlist(peers: ShortlistPeer[]) {
		const fresh = peers.filter((p) => !this.isShortlisted(p.id));
		this.shortlist = [...this.#shortlist, ...fresh.map(toShortlistPeer)];
	}

	addToBoard(item: BoardItem) {
		if (this.#board.some((i) => i.id === item.id)) return;
		this.putBack(readdBoardItem(item, this.#withdrawn));
	}

	/** Undoes a removal: the programme returns with the answers it had. */
	putBack(item: BoardItem) {
		this.board = [...this.#board.filter((i) => i.id !== item.id), item];
		this.#setWithdrawn(this.#withdrawn.filter((i) => i.id !== item.id));
	}

	removeFromBoard(item: BoardItem) {
		this.board = this.#board.filter((i) => i.id !== item.id);
		const rest = withdrawnItem(item, new Date());
		if (rest) this.#setWithdrawn([...this.#withdrawn, rest]);
	}

	boardExported(role: string) {
		const now = new Date();
		this.board = markExported(this.#board, role, now);
		this.#setWithdrawn(markExported(this.#withdrawn, role, now));
	}

	updateBoard(item: BoardItem) {
		this.board = this.#board.map((i) => (i.id === item.id ? item : i));
	}

	/** Everything a copy holds. */
	get work(): Work {
		return {
			settings: this.settings,
			project: this.#project,
			shortlist: this.#shortlist,
			board: this.#board,
			withdrawn: this.#withdrawn,
			saved: this.#saved
		};
	}

	/** Puts a copy in place of what is here. False, with nothing changed, when it does not fit. */
	restore(copy: Work): boolean {
		const work = sameCharity(copy.settings, this.settings)
			? { ...copy, ...carryOn(copy, this.work, new Date()) }
			: copy;
		const next = Object.entries({ ...KEYS, settings: SETTINGS_KEY }).map(
			([name, key]) => [key, JSON.stringify(work[name as keyof Work])] as const
		);
		const before: [string, string | null][] = [];
		try {
			for (const [key] of next) before.push([key, localStorage.getItem(key)]);
			for (const [key, value] of next) localStorage.setItem(key, value);
		} catch {
			for (const [key] of before) localStorage.removeItem(key);
			for (const [key, value] of before) if (value !== null) localStorage.setItem(key, value);
			return false;
		}
		this.#readAll();
		this.storageFailed = false;
		return true;
	}

	/** Forgets everything this browser holds for the toolkit. */
	clear() {
		const names = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
		for (const key of [...Object.values(KEYS), ...names.filter((n) => n.startsWith(OLD_DRAFTS))])
			localStorage.removeItem(key);
		this.#shortlist = [];
		this.#board = [];
		this.#withdrawn = [];
		this.#saved = [];
		this.#project = parseProject(null);
		this.saveSettings({ ...DEFAULT_SETTINGS });
	}
}

export const workspace = new Workspace();
