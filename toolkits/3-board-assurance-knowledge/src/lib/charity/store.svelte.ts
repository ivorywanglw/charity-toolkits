/** The charity's own records. They live in this browser and go nowhere else. */
import { SvelteDate } from 'svelte/reactivity';
import { today } from '../reviews/dates.js';
import { factsIn, noteChanges } from './exchange.js';
import { EMPTY_LOG } from './exchange-log.js';
import { parseCharityJson, toJson, type SavedCharity } from './parse.js';
import { EMPTY_CHARITY, type Item, type Profile, type ReviewRecord } from './types.js';

const KEY = 'board-toolkit/1';
/** Where a copy that we cannot read is kept, so that the next save does not destroy it. */
const UNREADABLE_KEY = `${KEY}/unreadable`;

const STUCK =
	'The copy saved in this browser cannot be read, and the browser is too full to set it aside. Nothing is saved until you download that copy and discard it, under “Your charity”.';

function empty(): SavedCharity {
	return { ...structuredClone(EMPTY_CHARITY), exportLog: structuredClone(EMPTY_LOG) };
}

class CharityStore {
	/** False until the browser's copy has been read, so pages do not flash "nothing here". */
	ready = $state(false);
	/** A problem with reading or saving that the person must know about. */
	problem = $state<string | null>(null);
	/** The raw text of a saved copy that this version cannot read. */
	unreadable = $state<string | null>(null);
	#data = $state<SavedCharity>(empty());
	/** What the records said at the last save, to notice which of them an edit changes. */
	#facts = new Map<string, string>();
	/** The browser is too full to set the unreadable copy aside, so a save would destroy it. */
	#stuck = false;
	#now = new SvelteDate();

	get data(): SavedCharity {
		return this.#data;
	}

	get today(): string {
		return today(this.#now);
	}

	get hasContent(): boolean {
		const { items, profile, exportLog } = this.#data;
		return (
			items.length > 0 ||
			exportLog.entries.length > 0 ||
			Object.values(profile).some((value) => value !== '' && value !== null)
		);
	}

	/** Reads the browser's copy and follows changes made in other tabs. Returns a clean-up function. */
	start(): () => void {
		// Not over a copy that we could not read: it may still be there.
		if (this.#read()) this.#dropOldHashes();
		this.ready = true;
		const onStorage = (event: StorageEvent) => {
			if (event.key === KEY || event.key === null) this.#read();
		};
		// A tab left open overnight must not keep yesterday's date.
		const onVisible = () => this.#now.setTime(Date.now());
		window.addEventListener('storage', onStorage);
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			window.removeEventListener('storage', onStorage);
			document.removeEventListener('visibilitychange', onVisible);
		};
	}

	/** Returns whether the browser holds a copy that we could read. */
	#read(): boolean {
		// Another tab may have discarded the copy that kept this one from saving.
		if (this.#stuck) this.problem = null;
		this.#stuck = false;
		let saved: string | null;
		try {
			saved = localStorage.getItem(KEY);
			this.unreadable = localStorage.getItem(UNREADABLE_KEY);
		} catch {
			this.problem =
				'This browser does not allow saving, so your entries will be lost when you leave.';
			return false;
		}
		if (saved === null) {
			this.#set(empty());
			return false;
		}
		const result = parseCharityJson(saved);
		if (result.ok) {
			this.#set(result.data);
			return true;
		}
		this.unreadable = [this.unreadable, saved].filter((copy) => copy !== null).join('\n\n');
		try {
			localStorage.setItem(UNREADABLE_KEY, this.unreadable);
			localStorage.removeItem(KEY);
			this.problem = 'The copy saved in this browser cannot be read, so we set it aside.';
		} catch {
			this.#stuck = true;
			this.problem = STUCK;
		}
		return false;
	}

	/**
	 * An earlier version kept hashes in the export log, from which a title could be guessed. Saving
	 * writes the log without them. Never save because another tab did: saving trims text, so it would
	 * take away the space that somebody has just typed there.
	 */
	#dropOldHashes() {
		try {
			// A quotation mark inside a text is stored as \", so only a key can match.
			if (localStorage.getItem(KEY)?.includes('"hash":')) this.#save();
		} catch {
			// This browser keeps nothing, so there is nothing to remove.
		}
	}

	discardUnreadable() {
		try {
			localStorage.removeItem(UNREADABLE_KEY);
			// Removed even if there is no room for what was typed in the meantime, which is saved next.
			if (this.#stuck) localStorage.removeItem(KEY);
		} catch {
			// This browser keeps nothing, so there is nothing to remove.
		}
		this.unreadable = null;
		if (this.#stuck) {
			this.#stuck = false;
			this.#save();
		}
	}

	#set(data: SavedCharity) {
		this.#data = data;
		this.#facts = factsIn(data);
	}

	#save() {
		if (this.#stuck) {
			this.problem = STUCK;
			return;
		}
		const facts = factsIn(this.#data);
		this.#data.exportLog = noteChanges(this.#data.exportLog, this.#facts, facts);
		this.#facts = facts;
		try {
			localStorage.setItem(KEY, toJson($state.snapshot(this.#data)));
			this.problem = null;
		} catch {
			this.problem = 'Your last change could not be saved in this browser. Download a copy now.';
		}
	}

	replace(data: SavedCharity) {
		this.#set(data);
		this.#save();
	}

	/** Deletes everything, the set-aside copy included. */
	clear() {
		this.replace(empty());
		this.discardUnreadable();
	}

	setProfile(profile: Profile) {
		this.#data.profile = profile;
		this.#save();
	}

	setCapacity(capacity: number) {
		this.#data.monthlyCapacity = capacity;
		this.#save();
	}

	/** Adds the item, or replaces the one with the same id. */
	putItem(item: Item) {
		const index = this.#data.items.findIndex((other) => other.id === item.id);
		if (index === -1) this.#data.items.push(item);
		else this.#data.items[index] = item;
		this.#save();
	}

	addItems(items: Item[]) {
		this.#data.items.push(...items);
		this.#save();
	}

	removeItem(id: string) {
		this.#data.items = this.#data.items.filter((item) => item.id !== id);
		this.#save();
	}

	recordReview(id: string, review: ReviewRecord) {
		const item = this.#data.items.find((item) => item.id === id);
		if (!item) return;
		item.history.push(review);
		item.lastReviewedOn = review.on;
		item.plannedMonth = null;
		this.#save();
	}

	/** Sets the chosen month of each item named, or clears it with null. */
	setPlannedMonths(months: Map<string, string | null>) {
		for (const item of this.#data.items) {
			const month = months.get(item.id);
			if (month !== undefined) item.plannedMonth = month;
		}
		this.#save();
	}

	setExportLog(log: SavedCharity['exportLog']) {
		this.#data.exportLog = log;
		this.#save();
	}
}

export const charity = new CharityStore();
