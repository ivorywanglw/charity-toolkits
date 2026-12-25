/**
 * What the three views share: the search result, the shortlist, the funding board and saved
 * workspaces. The last three live in this browser's storage and are never sent anywhere.
 */
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from '#lib/client/settings.js';
import { parseBoard, type BoardItem } from '#lib/funding/board.js';
import { parseProject, type SavedProject } from '#lib/funding/project.js';
import type { PeerSearch } from '#lib/server/charity.js';
import {
	MAX_SHORTLIST,
	parseSavedWorkspaces,
	parseShortlist,
	toShortlistPeer,
	type SavedWorkspace,
	type ShortlistPeer
} from './shortlist.js';

const KEYS = {
	shortlist: 'toolkit1_shortlist',
	board: 'toolkit1_funding_board',
	saved: 'toolkit1_workspaces',
	project: 'toolkit1_project'
} as const;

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
	#saved = $state.raw<SavedWorkspace[]>([]);
	#project = $state.raw<SavedProject>(parseProject(null));

	load() {
		if (this.ready) return;
		this.settings = loadSettings();
		this.#shortlist = parseShortlist(read(KEYS.shortlist));
		this.#board = parseBoard(read(KEYS.board));
		this.#saved = parseSavedWorkspaces(read(KEYS.saved));
		this.#project = parseProject(read(KEYS.project));
		this.ready = true;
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
		if (!this.#board.some((i) => i.id === item.id)) this.board = [...this.#board, item];
	}

	updateBoard(item: BoardItem) {
		this.board = this.#board.map((i) => (i.id === item.id ? item : i));
	}

	/** Forgets everything this browser holds for the toolkit. */
	clear() {
		for (const key of Object.values(KEYS)) localStorage.removeItem(key);
		this.#shortlist = [];
		this.#board = [];
		this.#saved = [];
		this.#project = parseProject(null);
		this.saveSettings({ ...DEFAULT_SETTINGS });
	}
}

export const workspace = new Workspace();
