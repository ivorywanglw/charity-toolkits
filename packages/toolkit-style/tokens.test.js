import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const css = read('./tokens.css');
const looksCss = read('./looks.css');
const colours = (text) =>
	Object.fromEntries([...text.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));

/** The colours that one block of looks.css changes. */
function block(selector) {
	const start = looksCss.indexOf(`\t\t${selector} {`);
	assert.ok(start > 0, selector);
	return colours(looksCss.slice(start, looksCss.indexOf('\n\t\t}\n', start)));
}

const standard = colours(css);
const dark = { ...standard, ...block(":root[data-theme='dark']") };
const easy = block(":root[data-read='easy']");
const easyDark = block(":root[data-theme='dark'][data-read='easy']");
const looks = {
	standard,
	dark,
	'easier to read': { ...standard, ...easy },
	'dark and easier to read': { ...dark, ...easy, ...easyDark }
};
const lookPairs = Object.entries(looks);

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
	const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (high + 0.05) / (low + 0.05);
}

/** The dark hero, made as looks.css makes it: the hue of the tint, darker and a little stronger. */
function heroOnDark(tint) {
	const [r, g, blue] = linear(tint);
	const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459939 * blue);
	const medium = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * blue);
	const short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * blue);
	const L = 0.32;
	const a = 1.3 * (1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short);
	const b = 1.3 * (0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return `#${[
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
	]
		.map((c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
		.map((c) => Math.round(255 * Math.min(1, Math.max(0, c))).toString(16).padStart(2, '0'))
		.join('')}`;
}
for (const [name, look] of lookPairs)
	for (const tint of ['tint-peach', 'tint-aqua', 'tint-lilac', 'tint-sky'])
		look[`hero, ${tint}`] = name.startsWith('dark') ? heroOnDark(look[tint]) : look[tint];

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
		tints.map((tint) => [ink, `hero, ${tint}`])
	),
	['example', 'surface'],
	['good', 'good-soft'],
	['warn', 'warn-soft'],
	['bad', 'bad-soft'],
	['accent-ink', 'accent'],
	['accent-ink', 'accent-hover']
];

for (const [name, look] of lookPairs) {
	const least = name.includes('easier') ? 7 : 4.5;
	test(`${name}: text reaches ${least}:1 (WCAG ${least === 7 ? '1.4.6' : '1.4.3'})`, () => {
		const short = text
			.map(([ink, ground]) => [ink, ground, contrast(look[ink], look[ground])])
			.filter(([, , ratio]) => ratio < least)
			.map(([ink, ground, ratio]) => `${ink} on ${ground}: ${ratio.toFixed(2)}`);
		assert.deepEqual(short, []);
	});

	test(`${name}: control edges and focus rings reach 3:1 (WCAG 1.4.11)`, () => {
		for (const edge of ['line-strong', 'accent', 'bad'])
			for (const ground of [...plain, ...tints.map((tint) => `hero, ${tint}`)]) {
				const ratio = contrast(look[edge], look[ground]);
				assert.ok(ratio >= 3, `${edge} on ${ground}: ${ratio.toFixed(2)}`);
			}
	});

	test(`${name}: each colour that means something keeps its hue, away from every tint`, () => {
		const apart = (a, b) => {
			const angle = Math.abs(hue(a) - hue(b)) % 360;
			return Math.min(angle, 360 - angle);
		};
		for (const meaning of ['accent', 'source', 'good', 'warn', 'bad']) {
			const drift = apart(look[meaning], standard[meaning]);
			assert.ok(drift < 15, `${meaning} drifts by ${drift.toFixed(0)} degrees`);
			for (const tint of tints) {
				const gap = apart(look[tint], look[meaning]);
				assert.ok(gap >= 15, `${tint} and ${meaning}: ${gap.toFixed(0)} degrees`);
			}
		}
	});
}

test('every variable that is used is defined, and every font file exists', () => {
	const files = ['./tokens.css', './looks.css', './base.css', './components.css'].map(read).join('');
	const defined = new Set([...css.matchAll(/--([\w-]+):/g)].map(([, name]) => name));
	for (const [, name] of files.matchAll(/var\(--([\w-]+)/g)) assert.ok(defined.has(name), `--${name}`);
	for (const [, path] of read('./fonts.css').matchAll(/url\('([^']+)'\)/g))
		assert.ok(existsSync(new URL(path, import.meta.url)), path);
});
