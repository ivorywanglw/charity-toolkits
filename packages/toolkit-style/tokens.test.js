import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const css = read('./tokens.css');
const colour = Object.fromEntries(
	[...css.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value])
);

const linear = (hex) =>
	[1, 3, 5]
		.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
		.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));

function luminance(hex) {
	const [r, g, b] = linear(hex);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The hue angle of a colour in OKLCH, in degrees. */
function hue(hex) {
	const [r, g, b] = linear(hex);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459939 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const across = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const down = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return (Math.atan2(down, across) * 180) / Math.PI;
}

function contrast(a, b) {
	const [dark, light] = [luminance(colour[a]), luminance(colour[b])].sort((x, y) => x - y);
	return (light + 0.05) / (dark + 0.05);
}

const tints = ['tint-peach', 'tint-aqua', 'tint-lilac', 'tint-sky'];
const plain = ['ground', 'surface', 'surface-2', 'accent-select'];
const text = [
	...['ink', 'ink-2', 'muted', 'accent', 'accent-hover', 'good', 'warn', 'bad'].flatMap((ink) =>
		plain.map((ground) => [ink, ground])
	),
	...['ink', 'ink-2', 'muted', 'accent'].flatMap((ink) =>
		['accent-soft', 'good-soft', 'warn-soft', 'bad-soft', 'source'].map((ground) => [ink, ground])
	),
	...['ink', 'ink-2', 'muted', 'accent'].flatMap((ink) =>
		tints.map((ground) => [ink, ground])
	),
	['good', 'good-soft'],
	['warn', 'warn-soft'],
	['bad', 'bad-soft'],
	['accent-ink', 'accent'],
	['accent-ink', 'accent-hover']
];

test('text reaches 4.5:1 (WCAG 1.4.3)', () => {
	for (const [ink, ground] of text)
		assert.ok(contrast(ink, ground) >= 4.5, `${ink} on ${ground}: ${contrast(ink, ground).toFixed(2)}`);
});

test('control edges and focus rings reach 3:1 (WCAG 1.4.11)', () => {
	for (const edge of ['line-strong', 'accent', 'bad'])
		for (const ground of plain)
			assert.ok(contrast(edge, ground) >= 3, `${edge} on ${ground}: ${contrast(edge, ground).toFixed(2)}`);
});

test('a tint cannot be mistaken for a colour that means something', () => {
	for (const tint of tints)
		for (const meaning of ['accent', 'source', 'good', 'warn', 'bad']) {
			const apart = Math.abs(hue(colour[tint]) - hue(colour[meaning])) % 360;
			assert.ok(Math.min(apart, 360 - apart) >= 15, `${tint} and ${meaning}: ${apart.toFixed(0)} degrees`);
		}
});

test('every variable that is used is defined, and every font file exists', () => {
	const files = ['./tokens.css', './base.css', './components.css'].map(read).join('');
	const defined = new Set([...css.matchAll(/--([\w-]+):/g)].map(([, name]) => name));
	for (const [, name] of files.matchAll(/var\(--([\w-]+)/g)) assert.ok(defined.has(name), `--${name}`);
	for (const [, path] of read('./fonts.css').matchAll(/url\('([^']+)'\)/g))
		assert.ok(existsSync(new URL(path, import.meta.url)), path);
});
