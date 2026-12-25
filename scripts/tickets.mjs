#!/usr/bin/env node
/**
 * Lists the tickets in .scratch/ and what can start now, and checks that they are well formed.
 * The rules are in docs/agents/issue-tracker.md. Run: node scripts/tickets.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '.scratch');
const STATUSES = ['needs-triage', 'needs-info', 'ready-for-agent', 'ready-for-human', 'claimed', 'resolved', 'wontfix'];

const errors = [];
const tickets = new Map();
const folders = readdirSync(root, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.sort();

for (const folder of folders) {
	if (!existsSync(join(root, folder, 'spec.md'))) errors.push(`${folder}: spec.md is missing.`);
	const issues = join(root, folder, 'issues');
	for (const file of existsSync(issues) ? readdirSync(issues).sort() : []) {
		const where = `${folder}/issues/${file}`;
		const number = file.match(/^(\d{2})-[a-z0-9-]+\.md$/)?.[1];
		if (!number) {
			errors.push(`${where}: name it <NN>-<slug>.md.`);
			continue;
		}
		const id = `${folder}/${number}`;
		if (tickets.has(id)) errors.push(`${where}: number ${number} is used twice.`);

		const text = readFileSync(join(issues, file), 'utf8');
		const title = text.match(/^# (\d{2}): (.+)$/m);
		if (title?.[1] !== number) errors.push(`${where}: start with "# ${number}: <title>".`);
		const status = text.match(/^\*\*Status:\*\* (.+)$/m)?.[1].trim();
		if (!STATUSES.includes(status)) errors.push(`${where}: status must be one of ${STATUSES.join(', ')}.`);
		if (!/^- \[[ x]\] /m.test(text)) errors.push(`${where}: add at least one "- [ ]" criterion.`);
		if (status === 'resolved' && /^- \[ \] /m.test(text)) errors.push(`${where}: resolved, but a criterion is not ticked.`);

		const line = text.match(/^\*\*Blocked by:\*\* (.+)$/m)?.[1].trim();
		let blockers = [];
		if (!line) errors.push(`${where}: add a "**Blocked by:**" line.`);
		else if (!/^None\b/.test(line)) {
			blockers = line.split(',').map((part) => part.trim());
			blockers = blockers.map((blocker) => (/^\d{2}$/.test(blocker) ? `${folder}/${blocker}` : blocker));
		}
		tickets.set(id, { title: title?.[2] ?? file, status, blockers, where });
	}
}

for (const { blockers, where } of tickets.values())
	for (const blocker of blockers) if (!tickets.has(blocker)) errors.push(`${where}: blocked by "${blocker}", which does not exist.`);

const settled = new Set();
function findCycle(id, path = []) {
	if (path.includes(id)) return errors.push(`Tickets block each other: ${[...path.slice(path.indexOf(id)), id].join(' > ')}.`);
	if (settled.has(id)) return;
	for (const blocker of tickets.get(id)?.blockers ?? []) findCycle(blocker, [...path, id]);
	settled.add(id);
}
for (const id of tickets.keys()) findCycle(id);

const waitingFor = ({ blockers }) => blockers.filter((blocker) => tickets.get(blocker)?.status !== 'resolved');
for (const folder of folders) {
	console.log(`\n${folder}`);
	for (const [id, ticket] of tickets) {
		if (!id.startsWith(`${folder}/`)) continue;
		const waiting = ticket.status === 'resolved' ? [] : waitingFor(ticket);
		const note = waiting.length ? `  (waits for ${waiting.map((blocker) => blocker.replace(`${folder}/`, '')).join(', ')})` : '';
		console.log(`  ${id.slice(-2)}  ${String(ticket.status).padEnd(15)}  ${ticket.title}${note}`);
	}
}

const ready = [...tickets].filter(([, ticket]) => ticket.status?.startsWith('ready-for-') && !waitingFor(ticket).length);
console.log('\nCan start now');
for (const [id, ticket] of ready) console.log(`  ${id}  ${ticket.title}${ticket.status === 'ready-for-human' ? '  (needs a person)' : ''}`);
if (!ready.length) console.log('  Nothing.');

if (errors.length) {
	console.error(`\n${errors.join('\n')}`);
	process.exit(1);
}
