import assert from 'node:assert/strict';
import { test } from 'node:test';
import cases from './cases.json' with { type: 'json' };
import { parseAreaCode, parseOrgId, parsePostcode, primaryOrgId } from './index.js';

const readers = { org_id: parseOrgId, primary_org_id: primaryOrgId, postcode: parsePostcode, area_code: parseAreaCode };
for (const [name, read] of Object.entries(readers))
	for (const { raw, expect } of cases[name])
		test(`${name}: ${JSON.stringify(raw)}`, () => assert.deepEqual(read(raw), expect));
