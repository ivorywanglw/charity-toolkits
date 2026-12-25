/** The charity's data, kept in this browser's localStorage and nowhere else. */
import { factsIn, noteChanges } from './exchange';
import { emptyState, parseState, type State } from './state';

const KEY = 'it-check-up';

class Store {
	data = $state<State>(emptyState());
	/** False until the saved data has been read, so pages do not flash an empty state. */
	ready = $state(false);
	/** Set when something is wrong with saving or reading. Shown at the top of every page. */
	problem = $state<'unreadable' | 'not-saving' | null>(null);
	/** What the data said when we last looked. */
	#facts = new Map<string, string>();

	/** Reads saved data. Data we cannot read is left where it is and never overwritten. */
	load(): void {
		let saved: string | null;
		try {
			saved = localStorage.getItem(KEY);
		} catch {
			// The browser blocks storage altogether, so there is nothing to rescue.
			this.problem = 'not-saving';
			this.ready = true;
			return;
		}
		try {
			this.data = saved ? parseState(JSON.parse(saved)) : emptyState();
			this.problem = null;
		} catch {
			this.data = emptyState();
			this.problem = 'unreadable';
		}
		this.#facts = factsIn(this.data);
		this.ready = true;
	}

	/** Call this after every change to the data. */
	save(): void {
		const facts = factsIn(this.data);
		const exported = noteChanges(this.data.exported, this.#facts, facts);
		if (exported) this.data.exported = exported;
		this.#facts = facts;

		const content = JSON.stringify(this.data);
		if (!this.ready || this.problem === 'unreadable') return;
		try {
			localStorage.setItem(KEY, content);
			this.problem = null;
		} catch {
			this.problem = 'not-saving';
		}
	}

	/** Another tab saved a change: show it here, so the two tabs do not overwrite each other. */
	onStorage(event: StorageEvent): void {
		if (event.key === KEY || event.key === null) this.load();
	}

	/** The saved text exactly as it is, for someone rescuing data we could not read. */
	rawSaved(): string {
		return localStorage.getItem(KEY) ?? '';
	}

	replace(state: State): void {
		this.data = state;
		this.#facts = factsIn(state);
		this.problem = null;
	}

	clear(): void {
		try {
			localStorage.removeItem(KEY);
		} catch {
			// Nothing was saved. Saving the empty state below reports the problem again.
		}
		this.replace(emptyState());
	}
}

export const store = new Store();
