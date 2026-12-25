import { afterEach, describe, expect, it, vi } from 'vitest';
import { newBoardItem } from '../funding/board.ts';
import { workspace } from './workspace.svelte.ts';

/** Enough of a browser for the workspace: storage, and the event other tabs send. */
function browser(entries: Record<string, string> = {}) {
	const held = new Map(Object.entries(entries));
	const target = new EventTarget();
	vi.stubGlobal('window', target);
	vi.stubGlobal('localStorage', {
		get length() {
			return held.size;
		},
		key: (i: number) => [...held.keys()][i] ?? null,
		getItem: (key: string) => held.get(key) ?? null,
		setItem: (key: string, value: string) => void held.set(key, value),
		removeItem: (key: string) => void held.delete(key)
	});
	return { held, target };
}
afterEach(() => vi.unstubAllGlobals());

const item = (id: string) =>
	newBoardItem({ id, title: id, funder: '', url: 'https://example.org' }, new Date());

describe('workspace', () => {
	it('deletes drafts from the old app along with everything else, and leaves other keys alone', () => {
		const { held } = browser({
			'cpf_place_partner_draft_v1:ew/1:ew/2': '{"contactEmail":"someone@example.org"}',
			toolkit1_shortlist: '[]',
			unrelated: 'keep'
		});
		workspace.clear();
		expect([...held.keys()].filter((k) => k !== 'cpf_settings_v1')).toEqual(['unrelated']);
	});

	it('takes in what another tab saved, so that neither overwrites the other', () => {
		const { held, target } = browser();
		workspace.load();
		workspace.addToBoard(item('one'));
		held.set('toolkit1_funding_board', JSON.stringify([...workspace.board, item('two')]));
		target.dispatchEvent(Object.assign(new Event('storage'), { key: 'toolkit1_funding_board' }));
		workspace.addToBoard(item('three'));
		expect(workspace.board.map((i) => i.id)).toEqual(['one', 'two', 'three']);
	});
});
