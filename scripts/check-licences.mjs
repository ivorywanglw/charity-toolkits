#!/usr/bin/env node
/**
 * Checks the licence split described in LICENSE.md:
 *  - every toolkit and package folder has the LICENSE file and package.json licence it should;
 *  - no code outside Toolkit 1 (AGPL) refers to Toolkit 1.
 * It cannot detect code that was copied across. Run: node scripts/check-licences.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const AGPL_FOLDER = 'toolkits/1-place-partnerships-funding';
const AGPL_PACKAGE = readJson(join(root, AGPL_FOLDER, 'package.json'))?.name;
const CODE = /(\.(js|mjs|cjs|ts|mts|cts|jsx|tsx|svelte|vue|py|css|scss|html)|(^|\/)(package|tsconfig[^/]*)\.json|(^|\/)pyproject\.toml)$/;

function readJson(path) {
	return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

const errors = [];
const folders = ['toolkits', 'packages'].flatMap((parent) =>
	readdirSync(join(root, parent), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => `${parent}/${entry.name}`)
);

for (const folder of folders) {
	const agpl = folder === AGPL_FOLDER;
	const licence = join(root, folder, 'LICENSE');
	const title = agpl ? /GNU AFFERO GENERAL PUBLIC LICENSE/ : /Apache License\s+Version 2\.0/;
	if (!existsSync(licence)) errors.push(`${folder}: LICENSE is missing.`);
	else if (!title.test(readFileSync(licence, 'utf8'))) errors.push(`${folder}: LICENSE is not the licence listed in LICENSE.md.`);
	const pkg = readJson(join(root, folder, 'package.json'));
	const expected = agpl ? 'AGPL-3.0-or-later' : 'Apache-2.0';
	if (pkg && pkg.license !== expected) errors.push(`${folder}/package.json: "license" must be "${expected}", not ${JSON.stringify(pkg.license)}.`);
}

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
	.split('\0')
	.filter((file) => CODE.test(file) && !file.startsWith(`${AGPL_FOLDER}/`) && file !== 'scripts/check-licences.mjs' && existsSync(join(root, file)));
const agplName = AGPL_FOLDER.split('/').pop();
for (const file of files) {
	const text = readFileSync(join(root, file), 'utf8');
	if (text.includes(agplName) || (AGPL_PACKAGE && (text.includes(`'${AGPL_PACKAGE}`) || text.includes(`"${AGPL_PACKAGE}`))))
		errors.push(`${file}: refers to Toolkit 1, which is AGPL. See LICENSE.md.`);
}

if (errors.length) {
	console.error(errors.join('\n'));
	process.exit(1);
}
console.log(`Licence check passed: ${folders.length} folders, ${files.length} code files outside Toolkit 1.`);
