/**
 * Keeps the shared `place` state, the page address and the search result in step. Call
 * `mountPlaceShell` once while the Area picture page initialises, because it creates effects.
 */
import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { place } from '../state.svelte.js';
import type { PlaceContext } from '../types.js';
import { boundaryLayer, SHELL_OWNER } from './boundary.js';
import { parsePlaceUrl, placeKey, writePlaceUrl, type PlaceUrlState } from './url.js';

const currentState = (): PlaceUrlState => ({ active: place.active, params: place.params });

function applyState(state: PlaceUrlState) {
	place.active = state.active;
	place.params = state.params;
}

export function mountPlaceShell(getContext: () => PlaceContext) {
	// Before the first render, so a shared link opens with its own layers.
	untrack(() => applyState(parsePlaceUrl(page.url.search)));

	/** Key of the address we last asked for, until it arrives. */
	let pending: string | null = null;

	// Address to state: back and forward, a new search, a pasted link.
	$effect.pre(() => {
		const fromUrl = parsePlaceUrl(page.url.search);
		const key = placeKey(fromUrl);
		untrack(() => {
			// While our own change is on its way, an earlier one may land first. The state is newer.
			if (pending !== null) {
				if (key === pending) pending = null;
				return;
			}
			if (key !== placeKey(currentState())) applyState(fromUrl);
		});
	});

	// State to address: layer switches and layer settings.
	$effect(() => {
		const state = currentState();
		const key = placeKey(state);
		const url = page.url;
		if (key === placeKey(parsePlaceUrl(url.search))) return;
		pending = key;
		const query = writePlaceUrl(url.search, state).toString();
		void goto(`${url.pathname}${query ? `?${query}` : ''}`, { replace: true, reset: false })
			.catch(() => {})
			.finally(() => {
				if (pending === key) pending = null;
			});
	});

	// Search result to context, only when it changes.
	let lastContext = '';
	$effect(() => {
		const context = getContext();
		const key = JSON.stringify(context);
		if (key === lastContext) return;
		lastContext = key;
		untrack(() => {
			place.context = context;
		});
	});

	// Boundaries are always there to click.
	$effect(() => {
		const layer = boundaryLayer(place.params.areas);
		untrack(() => {
			if (layer) place.setLayers(SHELL_OWNER, [layer]);
			else place.clearLayers(SHELL_OWNER);
		});
	});
	$effect(() => () => untrack(() => place.clearLayers(SHELL_OWNER)));
}
