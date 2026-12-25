import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

type Chosen = { id: string; need: string; counts: string; why: string };
type Level = { level: string; file: string; source_id: string };
type Measure = {
	id: string;
	label: string;
	counts: string;
	why: string;
	period: string;
	source_id: string;
	theme: string;
	levels: Level[];
};

const folder = new URL('../static/place/data/indicators/', import.meta.url);
const read = <T>(url: URL): T => JSON.parse(readFileSync(url, 'utf8'));

const chosen = read<Chosen[]>(new URL('../scripts/data/area-indicators.json', import.meta.url));
const registry = read<{ themes: { id: string }[]; indicators: Measure[] }>(
	new URL('registry.json', folder)
);
const sources = read<{ source_id: string; title: string }[]>(new URL('provenance.json', folder));
const levels = registry.indicators.flatMap((m) => m.levels);

test('the app offers the chosen measures and no others, each with its reason, count, date and source', () => {
	assert.deepEqual(
		registry.indicators.map((m) => m.id),
		chosen.map((c) => c.id).sort()
	);
	for (const measure of registry.indicators) {
		const choice = chosen.find((c) => c.id === measure.id)!;
		assert.equal(measure.why, choice.why);
		assert.equal(measure.counts, choice.counts);
		assert.ok(measure.period, `${measure.id} has no date`);
		assert.ok(
			sources.find((s) => s.source_id === measure.source_id)?.title,
			`${measure.id} has no source`
		);
	}
});

test('one measure stands for each need at each level', () => {
	const seen = new Map<string, string>();
	for (const { id, need } of chosen) {
		for (const { level } of registry.indicators.find((m) => m.id === id)!.levels) {
			const key = `${need}, ${level}`;
			assert.equal(seen.get(key), undefined, `${key}: ${seen.get(key)} and ${id}`);
			seen.set(key, id);
		}
	}
});

test('the download holds only the files, sources and themes that the measures use', () => {
	const files = [
		'registry.json',
		'provenance.json',
		...new Set(levels.map((l) => `areas.${l.level}.json`)),
		...levels.map((l) => l.file)
	];
	assert.deepEqual(readdirSync(folder).sort(), files.sort());

	const used = new Set([...registry.indicators, ...levels].map((x) => x.source_id));
	assert.deepEqual(sources.map((s) => s.source_id).sort(), [...used].sort());

	const themes = new Set(registry.indicators.map((m) => m.theme));
	assert.deepEqual(registry.themes.map((t) => t.id).sort(), [...themes].sort());
});
