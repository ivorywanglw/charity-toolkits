import { expect, it } from 'vitest';
import { readNumber } from '#lib/charity/number.js';

it.each([
	['1069833', 'GB-CHC-1069833'],
	['1,069,833', 'GB-CHC-1069833'],
	['GB-CHC-1069833', 'GB-CHC-1069833'],
	['', null]
])('reads “%s”', (typed, id) => expect(readNumber(typed)).toEqual({ id, error: null }));

it.each([
	['01234567', /company number/],
	['SC212345', /only charities in England and Wales/],
	['SC1', /only charities in England and Wales/],
	['NIC100041', /only charities in England and Wales/],
	['GB-CHC-SC212345', /only charities in England and Wales/],
	['123', /six or seven digits/],
	['12345678', /six or seven digits/],
	['Charity 1069833', /Enter only the number/]
])('refuses “%s” with a reason', (typed, reason) =>
	expect(readNumber(typed)).toEqual({ id: null, error: expect.stringMatching(reason) })
);
