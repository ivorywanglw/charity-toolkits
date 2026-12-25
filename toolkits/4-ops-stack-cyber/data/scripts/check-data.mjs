#!/usr/bin/env node
/**
 * Checks the data in this folder. Fails on anything wrong, and lists what is due for a fresh look.
 *
 *   node data/scripts/check-data.mjs                        offline checks
 *   node data/scripts/check-data.mjs --online               also compare support dates with endoflife.date
 *   node data/scripts/check-data.mjs --today=2027-04-01     see what will be due by then
 *
 * Behind a proxy, set NODE_USE_ENV_PROXY=1 for --online.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8'));
const flag = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];

/** Discounts change without notice, so look again after this many days. */
const OFFER_DAYS = 90;
const SUPPORT_DAYS = 180;

const STATUS = ['confirmed', 'ask', 'none-found'];
const UK = ['named', 'not-named', 'excluded'];
const NOT_FOR = [
	'cic',
	'faith',
	'school',
	'health',
	'government',
	'political',
	'grant-maker',
	'member-body',
];
const PROVED_BY = ['goodstack', 'techsoup', 'seller', null];
const BASIS = ['quote', 'paraphrase', 'mixed'];

const errors = [];
const due = [];
const today = flag('today') ?? new Date().toISOString().slice(0, 10);

const fail = (where, what) => errors.push(`${where}: ${what}`);
const isDay = (value) =>
	/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') &&
	!Number.isNaN(Date.parse(value)) &&
	new Date(value).toISOString().startsWith(value);
const daysSince = (day) => (Date.parse(today) - Date.parse(day)) / 86_400_000;
const isLink = (value) =>
	/^https:\/\/[^\s?#]+/.test(value ?? '') && !/[?&](utm_|gclid|aff)/i.test(value);
const figuresIn = (text) => text.replace(/,(?=\d{3})/g, '').match(/\d+(\.\d+)?/g) ?? [];
/** The same rule as findTool in the app. */
const normalise = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

if (!isDay(today)) throw new Error(`--today must look like 2027-04-01, not ${today}`);

function checkRead(where, checked, limit) {
	if (!isDay(checked)) fail(where, `"checked" is not a real date: ${checked}`);
	else if (daysSince(checked) < 0 && !flag('today'))
		fail(where, `"checked" is in the future: ${checked}`);
	else if (daysSince(checked) > limit) due.push(`${where}: last read ${checked}`);
}

function checkLibrary() {
	const { functions, tools } = read('tech-library.json');
	const evidence = new Map(read('offer-evidence.json').offers.map((entry) => [entry.tool, entry]));
	const jobs = new Set(functions.map((job) => job.id));
	const owners = new Map();
	const ids = new Set();
	let offers = 0;

	for (const tool of tools) {
		const where = `tech-library ${tool.id}`;
		if (ids.has(tool.id)) fail(where, 'id is used twice');
		ids.add(tool.id);
		if (!jobs.has(tool.job)) fail(where, `unknown job ${tool.job}`);
		for (const job of tool.alsoIncludes) {
			if (!jobs.has(job) || job === tool.job) fail(where, `bad alsoIncludes ${job}`);
		}
		for (const name of new Set([tool.name, ...tool.aliases].map(normalise))) {
			if (!name) fail(where, 'has an empty name');
			if (owners.has(name)) fail(where, `"${name}" also belongs to ${owners.get(name)}`);
			owners.set(name, tool.id);
		}

		const offer = tool.charityOffer;
		const proof = evidence.get(tool.id);
		evidence.delete(tool.id);
		if (offer === null) {
			if (proof) fail(where, 'has evidence but no offer');
			due.push(`${where}: no seller's page read yet`);
			continue;
		}
		offers += 1;
		if (!STATUS.includes(offer.status)) fail(where, `unknown status ${offer.status}`);
		if (!UK.includes(offer.uk)) fail(where, `unknown uk value ${offer.uk}`);
		if (!PROVED_BY.includes(offer.provedBy)) fail(where, `unknown provedBy ${offer.provedBy}`);
		for (const kind of offer.notFor)
			if (!NOT_FOR.includes(kind)) fail(where, `unknown notFor ${kind}`);
		if (offer.maxBudgetUsd !== null && !(offer.maxBudgetUsd > 0))
			fail(where, 'maxBudgetUsd is not an amount');
		if (offer.uk === 'excluded' && offer.status !== 'none-found')
			fail(where, 'offers something the UK cannot have');
		if (!offer.summary.trim() || offer.summary.length > 260)
			fail(where, 'summary is empty or too long');
		if (offer.status === 'confirmed' && !offer.summary.startsWith('You may qualify for ')) {
			fail(where, 'must start "You may qualify for", because only the seller decides');
		}
		if (!isLink(offer.url)) fail(where, `link is not a clean https address: ${offer.url}`);
		checkRead(where, offer.checked, OFFER_DAYS);
		if (!proof) fail(where, 'has an offer but no evidence');
		else {
			if (proof.url !== offer.url || proof.pageCopyDated !== offer.checked)
				fail(where, 'evidence is for another page or date');
			if (!BASIS.includes(proof.basis) || !proof.words.trim())
				fail(where, 'evidence is empty or unlabelled');
			// Every figure a charity reads must be in the words we took from the seller's page.
			const proved = new Set(figuresIn(proof.words));
			for (const figure of figuresIn(offer.summary)) {
				if (!proved.has(figure)) fail(where, `"${figure}" is not in the evidence`);
			}
		}
	}
	for (const tool of evidence.keys()) fail('offer-evidence', `${tool} has no offer in the library`);
	return { tools: tools.length, offers };
}

const wordsOf = (name) =>
	new Set(
		name
			.toLowerCase()
			.split(/[^a-z0-9.]+/)
			.filter(Boolean),
	);

/** Finds the support date for what a charity typed. The app should use the same rule. */
function findSupport(products, name) {
	const typed = wordsOf(name);
	return products
		.filter((product) => product.words.every((word) => typed.has(word)))
		.filter((product) => !product.unlessWords.some((word) => typed.has(word)))
		.sort((a, b) => b.words.length - a.words.length)[0];
}

function checkSupport() {
	const { products } = read('support-dates.json');
	const ids = new Set();
	for (const product of products) {
		const where = `support-dates ${product.id}`;
		if (ids.has(product.id)) fail(where, 'id is used twice');
		ids.add(product.id);
		if (!isDay(product.supportEnds)) fail(where, 'supportEnds is not a real date');
		if (product.paidUpdatesUntil !== null && !(product.paidUpdatesUntil > product.supportEnds)) {
			fail(where, 'paidUpdatesUntil is not after supportEnds');
		}
		if (!figuresIn(product.name).every((version) => product.words.includes(version))) {
			fail(where, 'its version is missing from words, so it would match every version');
		}
		if (!isLink(product.url)) fail(where, 'link is not a clean https address');
		if (findSupport(products, product.name)?.id !== product.id)
			fail(where, 'its own name does not find it');
		checkRead(where, product.checked, SUPPORT_DAYS);
	}
	for (const { file, supportEnds = {} } of read('test-files/expected.json').cases) {
		for (const [name, expected] of Object.entries(supportEnds)) {
			const found = findSupport(products, name)?.supportEnds ?? null;
			if (found !== expected)
				fail(`${file} "${name}"`, `support ends ${found}, expected ${expected}`);
		}
	}
	return products;
}

/** endoflife.date is only an alarm here. The maker's page decides. */
async function compareOnline(products) {
	const cache = new Map();
	for (const product of products.filter((entry) => entry.crossCheck)) {
		const [file, cycle] = product.crossCheck.split(':');
		if (!cache.has(file)) {
			const url = `https://cdn.jsdelivr.net/gh/endoflife-date/endoflife.date@master/products/${file}.md`;
			const response = await fetch(url);
			if (!response.ok) throw new Error(`${url} answered ${response.status}`);
			cache.set(file, (await response.text()).split(/^\s*- releaseCycle:\s*/m).slice(1));
		}
		const block = cache.get(file).find(
			(text) =>
				text
					.split('\n')[0]
					.trim()
					.replace(/^["']|["']$/g, '') === cycle,
		);
		const theirs = /^\s+eol:\s*(\S+)/m.exec(block ?? '')?.[1] ?? 'nothing';
		if (theirs !== product.supportEnds) {
			fail(
				`support-dates ${product.id}`,
				`we have ${product.supportEnds}, endoflife.date has ${theirs}. Read the maker's page again.`,
			);
		}
	}
}

const counts = checkLibrary();
const products = checkSupport();
if (process.argv.includes('--online')) await compareOnline(products);

if (due.length) console.log(`Due for a fresh look (${due.length}):\n  ${due.join('\n  ')}\n`);
if (errors.length) {
	console.error(`Problems (${errors.length}):\n  ${errors.join('\n  ')}`);
	process.exit(1);
}
console.log(
	`Data check passed: ${counts.tools} tools, ${counts.offers} offers read, ${products.length} support dates.`,
);
