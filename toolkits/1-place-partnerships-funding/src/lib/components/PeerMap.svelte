<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Feature, FeatureCollection } from 'geojson';
	import { MAP_REGIONS, type MapBounds, type MapPoint } from '#lib/data/peers.js';
	import { place } from '#lib/place/state.svelte.js';
	import type {
		LineLayer,
		PlaceLayer,
		PointItem,
		PointLayer,
		PolygonLayer
	} from '#lib/place/types.js';
	import { loadGeoJson } from '#lib/place/shell/geo.js';
	import { MARKS, mapKey, markAnchor, markSvg, type Mark } from '#lib/place/shell/marks.js';
	import {
		LINE_STATUS_LABEL,
		categoryColors,
		clusterSize,
		gridCluster,
		lineColor,
		lineDash,
		lineWidth
	} from '#lib/place/shell/style.js';

	type Props = {
		points: MapPoint[];
		activeId?: string | null;
		preferredBasemap?: 'modern' | 'osm';
		preferredRegion?: (typeof MAP_REGIONS)[number]['id'];
		onSelect?: (id: string) => void;
		/** Optional Place layers, drawn under the peer points. Absent or empty: today's map. */
		placeLayers?: PlaceLayer[];
	};

	let {
		points,
		activeId = null,
		preferredBasemap = 'modern',
		preferredRegion = 'uk',
		onSelect,
		placeLayers = []
	}: Props = $props();

	let mapEl: HTMLDivElement | undefined = $state();
	let ready = $state(false);
	let error = $state<string | null>(null);
	let basemap = $state<'modern' | 'osm'>('modern');

	let map: import('leaflet').Map | null = null;
	let layer: import('leaflet').LayerGroup | null = null;
	let Lref: typeof import('leaflet') | null = null;
	let drawnActive: string | null = null;
	let markersById = new Map<string, import('leaflet').Marker>();
	let tileLayers: import('leaflet').TileLayer[] = [];

	/** Starts folded on a phone, where the key would cover much of the map. */
	let keyOpen = $state(true);
	let keyEl: HTMLElement | undefined = $state();

	const STACK = { peer: 0, origin: 10_000, focus: 20_000 } as const;
	const key = $derived(
		mapKey(
			points.map((p) => p.kind),
			placeLayers
		)
	);

	function leafletApi(mod: typeof import('leaflet')) {
		return ((mod as unknown as { default?: typeof import('leaflet') }).default ??
			mod) as typeof import('leaflet');
	}

	/** Size across in pixels. A closer match is a little larger. */
	function sizeFor(point: MapPoint) {
		if (point.kind !== 'peer') return 28;
		return Math.min(24, 15 + (point.score ?? 40) / 10);
	}

	/** One mark on the map. `count` is for a group of places. */
	function markIcon(
		mark: Pick<Mark, 'shape' | 'color'>,
		size: number,
		className: string,
		count?: number
	) {
		const [x, y] = markAnchor(mark.shape, size);
		return Lref!.divIcon({
			className: `map-mark ${className}`,
			html: markSvg(mark, size, count),
			iconSize: [size, size],
			iconAnchor: [x, y],
			popupAnchor: [0, -y]
		});
	}

	function popupHtml(point: MapPoint) {
		const meta: string[] = [];
		if (point.area) meta.push(escapeHtml(point.area));
		if (point.distanceKm != null) meta.push(`${point.distanceKm} km`);
		if (point.sizeBand) meta.push(escapeHtml(point.sizeBand));
		if (point.score != null && point.kind === 'peer') meta.push(`Match ${Math.round(point.score)}`);

		const links: string[] = [];
		if (point.href) {
			links.push(
				`<a href="${escapeAttr(point.href)}" target="_blank" rel="noreferrer">Register profile</a>`
			);
		}

		return `
			<div class="pm-pop">
				<span class="pm-kind pm-kind-${point.kind}">${MARKS[point.kind].label}</span>
				<strong class="pm-title">${escapeHtml(point.name)}</strong>
				${meta.length ? `<p class="pm-meta">${meta.join(' · ')}</p>` : ''}
				${point.purpose ? `<p class="pm-purpose">${escapeHtml(point.purpose.slice(0, 140))}${point.purpose.length > 140 ? '…' : ''}</p>` : ''}
				${links.length ? `<div class="pm-links">${links.join('')}</div>` : ''}
			</div>
		`;
	}

	function escapeHtml(s: string) {
		return s
			.replaceAll('&', '&amp;')
			.replaceAll('<', '&lt;')
			.replaceAll('>', '&gt;')
			.replaceAll('"', '&quot;');
	}

	function escapeAttr(s: string) {
		return escapeHtml(s).replaceAll("'", '&#39;');
	}

	function pointIcon(point: MapPoint, active: boolean) {
		return markIcon(
			MARKS[point.kind],
			sizeFor(point) + (active ? 6 : 0),
			`pm-marker pm-marker-${point.kind}${active ? ' is-active' : ''}`
		);
	}

	/** Only the two marks that change are redrawn, so the keyboard keeps its place. */
	function markActive(id: string | null) {
		if (id !== drawnActive) {
			for (const point of points)
				if (point.id === id || point.id === drawnActive)
					markersById.get(point.id)?.setIcon(pointIcon(point, point.id === id));
			drawnActive = id;
		}
		if (id) markersById.get(id)?.openPopup();
	}

	function paint(opts?: { fit?: boolean }) {
		if (!map || !layer || !Lref) return;
		const L = Lref;
		layer.clearLayers();
		markersById.clear();
		drawnActive = null;

		const latLngs: import('leaflet').LatLngExpression[] = [];

		for (const point of points) {
			const marker = L.marker([point.lat, point.lng], {
				icon: pointIcon(point, false),
				title: `${MARKS[point.kind].label}: ${point.name}`,
				// Charities can share an address, so the two marks people look for are drawn on top.
				zIndexOffset: STACK[point.kind]
			});
			marker.bindPopup(popupHtml(point), {
				className: 'peer-map-popup',
				maxWidth: 280,
				offset: [0, -4]
			});
			const select = () => {
				onSelect?.(point.id);
				marker.openPopup();
			};
			marker.on('click', select);
			marker.on('keypress', (e) => {
				if (e.originalEvent.key === 'Enter') select();
			});
			marker.addTo(layer);
			markersById.set(point.id, marker);
			latLngs.push([point.lat, point.lng]);
		}

		if (opts?.fit && latLngs.length) {
			if (latLngs.length === 1) map.setView(latLngs[0], 12);
			else map.fitBounds(L.latLngBounds(latLngs), { padding: [44, 44], maxZoom: 13 });
		}
		map.invalidateSize();
	}

	export function flyToPoint(lat: number, lng: number, zoom = 13) {
		map?.flyTo([lat, lng], zoom, { duration: 0.6 });
	}

	export function flyToBounds(bounds: MapBounds) {
		if (!map || !Lref) return;
		map.flyToBounds(
			Lref.latLngBounds([
				[bounds.south, bounds.west],
				[bounds.north, bounds.east]
			]),
			{ padding: [28, 28], duration: 0.75 }
		);
	}

	function goRegion(id: string) {
		const region = MAP_REGIONS.find((r) => r.id === id);
		if (region) flyToBounds(region.bounds);
	}

	/** The key and the credits lie over the map. A pop-up fits between them, and scrolls if it is tall. */
	function clearOfKey({ popup }: import('leaflet').PopupEvent) {
		const box = popup.getElement();
		const content = box?.querySelector<HTMLElement>('.leaflet-popup-content');
		if (!map || !box || !content) return;
		const top = keyEl ? keyEl.offsetTop + keyEl.offsetHeight + 5 : 5;
		const bottom = map.attributionControl.getContainer()!.offsetHeight + 5;
		const frame =
			box.offsetHeight + parseFloat(getComputedStyle(box).marginBottom) - content.offsetHeight;
		popup.options.maxHeight = Math.max(120, map.getSize().y - top - bottom - frame);
		popup.options.autoPanPaddingTopLeft = [5, top];
		popup.options.autoPanPaddingBottomRight = [5, bottom];
		popup.update();
	}

	function clearTiles() {
		if (!map) return;
		for (const t of tileLayers) map.removeLayer(t);
		tileLayers = [];
	}

	function addBasemap(L: typeof import('leaflet'), prefer: 'modern' | 'osm') {
		if (!map) return;
		clearTiles();

		if (prefer === 'modern') {
			basemap = 'modern';
			let fails = 0;
			// Esri World Street Map: full colour, no API key; softened in CSS (.map-tiles)
			const streets = L.tileLayer(
				'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
				{
					maxZoom: 19,
					className: 'map-tiles',
					attribution:
						'Tiles &copy; <a href="https://www.esri.com/">Esri</a> · &copy; OpenStreetMap'
				}
			);
			streets.on('tileerror', () => {
				fails += 1;
				if (fails >= 4 && basemap === 'modern') addBasemap(L, 'osm');
			});
			streets.addTo(map);
			tileLayers = [streets];
		} else {
			basemap = 'osm';
			const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
				maxZoom: 19,
				attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
			});
			osm.addTo(map);
			tileLayers = [osm];
		}
	}

	// ---- Place layers -------------------------------------------------------------------
	// Each layer gets its own feature group in a pane below the peer points (overlayPane, 400):
	// polygons 350, lines 360, points 370. Layers are keyed by id and rebuilt only when the layer
	// object changes, so a mode republishing one layer does not refetch the others.
	const PLACE_PANES = {
		polygon: 'placePolygons',
		lines: 'placeLines',
		points: 'placePoints'
	} as const;

	type PlaceEntry = {
		source: PlaceLayer;
		group: import('leaflet').FeatureGroup;
		restyle?: () => void;
		/** The chosen area, drawn after its neighbours so that they do not cover its outline. */
		selected?: import('leaflet').Path;
		redraw?: () => void;
	};

	let placeEntries = new Map<string, PlaceEntry>();
	let placePanesReady = false;
	let placeZoomBound = false;
	let placeFitted = false;
	let selectedAreaCode: string | null = null;
	let placeError = $state<string | null>(null);

	function safeHref(href: string | undefined) {
		return href && /^(https?:\/\/|\/)/i.test(href) ? href : null;
	}

	function ensurePlacePanes() {
		if (!map || placePanesReady) return;
		const make = (name: string, z: number) => {
			const pane = map!.createPane(name);
			pane.style.zIndex = String(z);
		};
		make(PLACE_PANES.polygon, 350);
		make(PLACE_PANES.lines, 360);
		make(PLACE_PANES.points, 370);
		placePanesReady = true;
	}

	function onPlaceZoom() {
		for (const entry of placeEntries.values()) entry.redraw?.();
	}

	function orderPlaceLayers() {
		for (const layer of untrack(() => placeLayers)) {
			const entry = placeEntries.get(layer.id);
			entry?.group.bringToFront();
			entry?.selected?.bringToFront();
		}
	}

	function syncPlaceLayers(layers: PlaceLayer[]) {
		if (!map || !Lref) return;
		const wanted = new Map(layers.map((l) => [l.id, l]));
		for (const [id, entry] of placeEntries) {
			if (wanted.get(id) === entry.source) continue;
			entry.group.remove();
			placeEntries.delete(id);
		}
		if (!layers.length) return;
		ensurePlacePanes();
		if (!placeZoomBound) {
			map.on('zoomend', onPlaceZoom);
			placeZoomBound = true;
		}
		for (const source of layers) {
			if (placeEntries.has(source.id)) continue;
			const entry: PlaceEntry = { source, group: Lref.featureGroup().addTo(map) };
			placeEntries.set(source.id, entry);
			const layer = $state.snapshot(source) as PlaceLayer;
			if (layer.kind === 'polygon') drawPolygons(layer, entry);
			else if (layer.kind === 'points') drawPoints(layer, entry);
			else drawLines(layer, entry);
		}
		orderPlaceLayers();
	}

	function drawPolygons(layer: PolygonLayer, entry: PlaceEntry) {
		const L = Lref!;
		const s = layer.style ?? {};
		const base = s.color ?? '#0f766e';
		const fillOpacity = s.fill_opacity ?? (layer.fillByCode ? 0.65 : 0.08);
		const propsOf = (f?: Feature) => (f?.properties ?? {}) as Record<string, unknown>;
		const codeOf = (f?: Feature) => {
			const v = propsOf(f)[layer.featureIdProperty];
			return v == null ? '' : String(v);
		};
		const labelOf = (f?: Feature) => {
			const v = layer.labelProperty ? propsOf(f)[layer.labelProperty] : null;
			return v == null || v === '' ? codeOf(f) : String(v);
		};
		const layerClass = `place-poly place-poly-${layer.id.replace(/[^a-z0-9_-]/gi, '-')}${layer.fillByCode ? ' place-scale' : ''}${layer.outlineOnly ? ' place-outline' : ''}`;
		const isSelected = (f?: Feature) =>
			Boolean(layer.selectable && codeOf(f) && codeOf(f) === selectedAreaCode);
		const styleFor = (f?: Feature): import('leaflet').PathOptions => {
			const code = codeOf(f);
			const selected = isSelected(f);
			return {
				color: selected ? 'var(--selected-line)' : lineColor(base),
				weight: (s.weight ?? 1.2) + (selected ? 1.8 : 0),
				opacity: 0.9,
				dashArray: s.dash,
				fillColor: layer.fillByCode?.[code] ?? s.fill_color ?? base,
				fillOpacity: selected && !layer.fillByCode ? Math.max(fillOpacity, 0.16) : fillOpacity,
				className: layerClass
			};
		};

		const render = (fc: FeatureCollection) => {
			if (!map || placeEntries.get(layer.id) !== entry) return;
			const gj = L.geoJSON(fc, {
				pane: PLACE_PANES.polygon,
				interactive: !layer.outlineOnly,
				style: (f) => styleFor(f),
				onEachFeature: (f, lyr) => {
					const code = codeOf(f);
					const label = labelOf(f);
					const extra = layer.tooltipByCode?.[code];
					lyr.bindTooltip(
						`<strong>${escapeHtml(label)}</strong>${extra ? `<br />${escapeHtml(extra)}` : ''}${
							layer.illustrative ? '<br /><em>Illustrative data, not real</em>' : ''
						}`,
						{ sticky: true, direction: 'top', className: 'place-tip' }
					);
					if (layer.selectable && code) {
						lyr.on('click', () => {
							place.selectedArea = { code, name: label, level: layer.level ?? 'borough' };
						});
					}
				}
			});
			gj.addTo(entry.group);
			entry.restyle = () => {
				gj.setStyle((f) => styleFor(f));
				entry.selected = undefined;
				gj.eachLayer((lyr) => {
					const path = lyr as import('leaflet').Path & { feature?: Feature };
					const selected = isSelected(path.feature);
					path.getElement()?.classList.toggle('is-selected', selected);
					if (selected) entry.selected = path;
				});
			};
			entry.restyle();
			orderPlaceLayers();
			if (!placeFitted && !untrack(() => points.length)) {
				placeFitted = true;
				const bounds = gj.getBounds();
				if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], animate: false });
			}
		};

		if (layer.data) render(layer.data);
		else if (layer.url) {
			loadGeoJson(layer.url)
				.then(render)
				.catch((e: Error) => {
					console.error(e);
					placeError = `${layer.title} could not be loaded.`;
				});
		}
	}

	function pointPopupHtml(p: PointItem, layer: PointLayer) {
		const href = safeHref(p.href);
		return `
			<div class="pm-pop">
				<span class="pm-kind">${escapeHtml(p.category.replace(/_/g, ' '))}</span>
				<strong class="pm-title">${escapeHtml(p.label)}</strong>
				${p.detail ? `<p class="pm-meta">${escapeHtml(p.detail)}</p>` : ''}
				${layer.caveat ? `<p class="pm-caveat">${escapeHtml(layer.caveat)}</p>` : ''}
				${layer.illustrative ? '<p class="pm-caveat">Illustrative data, not real</p>' : ''}
				${href ? `<div class="pm-links"><a href="${escapeAttr(href)}" target="_blank" rel="noreferrer">Open</a></div>` : ''}
			</div>
		`;
	}

	function drawPoints(layer: PointLayer, entry: PlaceEntry) {
		const L = Lref!;
		const colors = categoryColors(
			layer.points.map((p) => p.category),
			layer.colorByCategory ?? {}
		);
		const draw = () => {
			if (!map || placeEntries.get(layer.id) !== entry) return;
			entry.group.clearLayers();
			const zoom = map.getZoom();
			const groups =
				layer.cluster && zoom < 16
					? gridCluster(layer.points, (lat, lng) => map!.project([lat, lng], zoom))
					: layer.points.map((p) => ({ items: [p], lat: p.lat, lng: p.lng }));
			for (const g of groups) {
				if (g.items.length === 1) {
					const p = g.items[0];
					const shape = layer.shapeByCategory?.[p.category] ?? layer.key[0].shape;
					L.marker([p.lat, p.lng], {
						pane: PLACE_PANES.points,
						icon: markIcon(
							{ shape, color: colors[p.category] },
							shape === 'star' ? 24 : 15,
							'place-mark'
						),
						zIndexOffset: shape === 'star' ? 20_000 : 0,
						// Hundreds of these would each be a tab stop. The table under the map lists them.
						keyboard: false
					})
						.bindPopup(pointPopupHtml(p, layer), {
							className: 'peer-map-popup',
							maxWidth: 280,
							offset: [0, -4]
						})
						.addTo(entry.group);
					continue;
				}
				const n = g.items.length;
				const size = clusterSize(n);
				const cluster = L.marker([g.lat, g.lng], {
					pane: PLACE_PANES.points,
					icon: markIcon(layer.key[0], size, 'place-cluster', n),
					title: `${n} places in ${layer.title}. Select to zoom in.`,
					keyboard: true
				});
				cluster.on('click', () => {
					if (!map) return;
					const bounds = L.latLngBounds(g.items.map((p) => [p.lat, p.lng] as [number, number]));
					if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
						map.setView(bounds.getCenter(), Math.min(zoom + 2, 18));
					} else {
						map.fitBounds(bounds, { padding: [40, 40], maxZoom: Math.min(zoom + 3, 18) });
					}
				});
				cluster.addTo(entry.group);
			}
		};
		if (layer.cluster) entry.redraw = draw;
		draw();
	}

	function drawLines(layer: LineLayer, entry: PlaceEntry) {
		const L = Lref!;
		for (const line of layer.lines) {
			L.polyline([line.from, line.to], {
				pane: PLACE_PANES.lines,
				color: lineColor(layer.color ?? '#a21caf'),
				weight: lineWidth(line.weight),
				opacity: line.status === 'documented' ? 0.85 : 0.7,
				dashArray: lineDash(line.status),
				lineCap: 'round'
			})
				.bindTooltip(
					`<strong>${escapeHtml(line.label)}</strong><br />${LINE_STATUS_LABEL[line.status]}${
						layer.illustrative ? '<br /><em>Illustrative data, not real</em>' : ''
					}`,
					{ sticky: true, className: 'place-tip' }
				)
				.addTo(entry.group);
		}
	}

	onMount(() => {
		if (mapEl && mapEl.clientWidth < 480) keyOpen = false;
		let cancelled = false;
		let ro: ResizeObserver | null = null;

		(async () => {
			try {
				const mod = await import('leaflet');
				await import('leaflet/dist/leaflet.css');
				const L = leafletApi(mod);
				if (cancelled || !mapEl) return;

				Lref = L;
				map = L.map(mapEl, {
					scrollWheelZoom: true,
					zoomControl: false,
					attributionControl: true
				}).setView([52.5, -1.5], 6);

				L.control.zoom({ position: 'bottomright' }).addTo(map);
				map.on('popupopen', clearOfKey);
				addBasemap(L, preferredBasemap);

				const region = MAP_REGIONS.find((r) => r.id === preferredRegion) ?? MAP_REGIONS[0];
				map.fitBounds(
					[
						[region.bounds.south, region.bounds.west],
						[region.bounds.north, region.bounds.east]
					],
					{ padding: [28, 28], animate: false }
				);

				layer = L.layerGroup().addTo(map);
				ready = true;

				const refresh = () => {
					if (cancelled || !map) return;
					map.invalidateSize();
					paint({ fit: true });
				};

				requestAnimationFrame(() => requestAnimationFrame(refresh));
				ro = new ResizeObserver(() => {
					map?.invalidateSize();
				});
				if (mapEl.parentElement) ro.observe(mapEl.parentElement);
			} catch (e) {
				console.error(e);
				error = (e as Error).message || 'Map failed to load';
			}
		})();

		return () => {
			cancelled = true;
			ro?.disconnect();
			map?.remove();
			map = null;
			layer = null;
			Lref = null;
			tileLayers = [];
			markersById.clear();
			placeEntries.clear();
			placePanesReady = false;
			placeZoomBound = false;
		};
	});

	$effect(() => {
		points;
		if (!ready) return;
		paint({ fit: true });
	});

	// After the effect above, so that a new search is drawn before one of its marks is picked out.
	$effect(() => {
		points;
		const id = activeId;
		if (ready) untrack(() => markActive(id));
	});

	$effect(() => {
		const layers = placeLayers;
		if (!ready) return;
		untrack(() => syncPlaceLayers(layers));
	});

	$effect(() => {
		const code = place.selectedArea?.code ?? null;
		if (!ready) return;
		untrack(() => {
			if (code === selectedAreaCode) return;
			selectedAreaCode = code;
			for (const entry of placeEntries.values()) entry.restyle?.();
			orderPlaceLayers();
		});
	});

	$effect(() => {
		const prefer = preferredBasemap;
		if (!ready || !Lref) return;
		// Only a changed setting may switch the map. Reading `basemap` here would put Esri straight
		// back each time its tiles fail and the fallback takes over.
		untrack(() => {
			if (basemap !== prefer) addBasemap(Lref!, prefer);
		});
	});
</script>

<div class="peer-map-wrap">
	{#if error}
		<p class="error" role="alert">{error}</p>
	{:else}
		<div class="map-toolbar">
			<div class="region-row" role="group" aria-label="Jump to region">
				{#each MAP_REGIONS as region}
					<button type="button" class="region-btn" onclick={() => goRegion(region.id)}>
						{region.label}
					</button>
				{/each}
			</div>
			<p class="map-status muted">
				{#if !ready}
					Loading map…
				{:else if !points.length}
					No charities to show yet
				{:else}
					{points.filter((p) => p.kind === 'peer').length} charities · {basemap === 'modern'
						? 'Colour basemap'
						: 'OSM'}
				{/if}
			</p>
		</div>
		<div
			class="peer-map-frame"
			class:empty-map={!points.length}
			class:has-place={placeLayers.length > 0}
			class:has-scale={placeLayers.some((l) => l.kind === 'polygon' && l.fillByCode)}
		>
			<div
				class="peer-map"
				bind:this={mapEl}
				role="application"
				aria-label="Map of your charity and similar peers"
			></div>
			{#if key.length}
				<details class="map-overlay" bind:this={keyEl} bind:open={keyOpen}>
					<summary>Key</summary>
					<ul>
						{#each key as mark (mark.label)}
							<li>{@html markSvg(mark, 16)} {mark.label}</li>
						{/each}
					</ul>
				</details>
			{:else if !placeLayers.length}
				<div class="empty-overlay">
					<p class="muted">Charities appear here after a search.</p>
				</div>
			{/if}
			{#if placeError && placeLayers.length}
				<p class="place-map-error" role="status">{placeError}</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.peer-map-wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 0.45rem;
		height: 100%;
		min-height: 0;
	}

	.map-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.35rem 0.65rem;
		flex: 0 0 auto;
	}

	.region-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.28rem;
	}

	.region-btn {
		appearance: none;
		border: 1px solid var(--line-strong);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 650;
		padding: 0.3rem 0.55rem;
		border-radius: 999px;
		cursor: pointer;
		transition:
			background 140ms ease,
			color 140ms ease,
			border-color 140ms ease;
	}

	.region-btn:hover {
		background: var(--accent-soft);
		color: var(--accent);
		border-color: var(--accent-line);
	}

	.map-status {
		margin: 0;
		font-size: var(--text-sm);
	}

	.peer-map-frame {
		min-height: 0;
		height: 100%;
		width: 100%;
		border-radius: 0.85rem;
		border: 1px solid var(--line);
		overflow: hidden;
		background: var(--surface);
		position: relative;
		z-index: 0;
		isolation: isolate;
	}

	.empty-overlay {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 1.25rem;
		background: color-mix(in srgb, var(--surface) 82%, transparent);
		z-index: 450;
		pointer-events: none;
	}

	.peer-map {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 1;
	}

	.peer-map :global(.leaflet-container) {
		width: 100%;
		height: 100%;
	}

	.map-overlay {
		position: absolute;
		left: 0.7rem;
		top: 0.7rem;
		max-width: calc(100% - 1.4rem);
		z-index: 500;
		padding: 0.4rem 0.55rem;
		border-radius: 0.65rem;
		background: color-mix(in srgb, var(--surface) 90%, transparent);
		border: 1px solid var(--line);
		backdrop-filter: blur(8px);
		box-shadow: var(--shadow-pop);
		font-size: var(--text-sm);
		font-weight: 650;
		color: var(--muted);
	}

	.map-overlay summary {
		cursor: pointer;
	}

	.map-overlay ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.7rem;
		margin: 0.3rem 0 0;
		padding: 0;
		list-style: none;
	}

	.map-overlay li {
		display: inline-flex;
		align-items: center;
		gap: 0.32rem;
	}

	:global(.peer-map.leaflet-container) {
		width: 100%;
		height: 100%;
		font: inherit;
		background: var(--ground);
	}

	:global(.peer-map .leaflet-control-zoom) {
		border: none !important;
		box-shadow: var(--shadow-pop) !important;
		border-radius: 0.65rem !important;
		overflow: hidden;
		margin: 0 0.75rem 0.75rem 0 !important;
	}

	:global(.peer-map .leaflet-control-zoom a) {
		width: 2rem !important;
		height: 2rem !important;
		line-height: 2rem !important;
		font-size: 1rem !important;
		color: var(--ink-2) !important;
		background: var(--surface) !important;
		border-bottom: 1px solid var(--line) !important;
	}

	:global(.peer-map .leaflet-control-zoom a:hover) {
		background: var(--surface-2) !important;
		color: var(--accent) !important;
	}

	:global(.peer-map .leaflet-control-attribution a) {
		color: var(--accent);
	}

	:global(.peer-map .leaflet-control-attribution) {
		background: color-mix(in srgb, var(--surface) 90%, transparent) !important;
		backdrop-filter: blur(6px);
		color: var(--muted) !important;
		font-size: var(--text-sm) !important;
		border-radius: 0.4rem 0 0 0;
		padding: 0.15rem 0.4rem !important;
		margin: 0 !important;
	}

	:global(.peer-map-popup .leaflet-popup-content-wrapper) {
		border-radius: 0.75rem;
		font-family: var(--font);
		box-shadow: var(--shadow-pop);
		background: var(--surface);
		color: var(--ink);
		border: 1px solid var(--line);
		padding: 0;
	}

	:global(.peer-map-popup .leaflet-popup-content) {
		margin: 0;
		line-height: 1.4;
		font-size: var(--text-sm);
		min-width: 12rem;
	}

	:global(.peer-map-popup .leaflet-popup-tip) {
		background: var(--surface);
		box-shadow: none;
	}

	:global(.peer-map-popup .pm-pop) {
		padding: 0.7rem 0.8rem 0.75rem;
		display: grid;
		gap: 0.28rem;
	}

	:global(.peer-map-popup .pm-kind) {
		display: inline-flex;
		width: fit-content;
		font-size: var(--text-sm);
		font-weight: 700;
		padding: 0.12rem 0.4rem;
		border-radius: 999px;
		background: var(--surface-2);
		color: var(--ink-2);
	}

	:global(.peer-map-popup .pm-kind-peer) {
		background: var(--accent-soft);
		color: var(--ink);
		font-weight: 500;
	}

	:global(.peer-map-popup .pm-kind-focus) {
		background: var(--warn-soft);
		color: var(--warn);
	}

	:global(.peer-map-popup .pm-title) {
		font-size: 0.92rem;
		color: var(--ink);
		letter-spacing: -0.01em;
	}

	:global(.peer-map-popup .pm-meta),
	:global(.peer-map-popup .pm-purpose) {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}

	:global(.peer-map-popup .pm-links) {
		margin-top: 0.2rem;
	}

	:global(.peer-map-popup .pm-caveat) {
		margin: 0;
		color: var(--warn);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* Place layers: let clicks reach areas in lower panes; interactive paths still catch them. */
	.peer-map-frame.has-place :global(.leaflet-pane > svg) {
		pointer-events: none;
	}

	.place-map-error {
		position: absolute;
		left: 0.7rem;
		bottom: 0.7rem;
		z-index: 500;
		margin: 0;
		padding: 0.3rem 0.55rem;
		border-radius: 0.5rem;
		background: var(--surface);
		border: 1px solid var(--bad);
		color: var(--bad);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	:global(.peer-map .place-tip) {
		font: inherit;
		font-size: var(--text-sm);
		line-height: 1.35;
		color: var(--ink);
		border-radius: 0.5rem;
		border: 1px solid var(--line);
		box-shadow: var(--shadow-pop);
		background: var(--surface);
		padding: 0.35rem 0.55rem;
	}

	:global(.peer-map .place-tip.leaflet-tooltip-top::before) {
		border-top-color: var(--surface);
	}

	:global(.peer-map .place-tip.leaflet-tooltip-left::before) {
		border-left-color: var(--surface);
	}

	:global(.peer-map .place-tip.leaflet-tooltip-right::before) {
		border-right-color: var(--surface);
	}

	:global(.peer-map .map-mark svg) {
		display: block;
		overflow: visible;
	}

	:global(.peer-map-popup .pm-links a) {
		font-weight: 650;
		color: var(--accent);
		text-decoration: none;
	}

	:global(.peer-map-popup .pm-links a:hover) {
		text-decoration: underline;
	}
	:global(.map-tiles) {
		filter: saturate(0.7) brightness(1.04);
	}

	/* The shading keeps the colours of its key. The land on the background map is almost white, or
	   almost black in dark, and these blends make that see-through. Streets and names stay. */
	:global(.has-scale .leaflet-placePolygons-pane) {
		mix-blend-mode: multiply;
	}
	:global(.has-scale .leaflet-tile-pane) {
		filter: saturate(0.5) contrast(0.7) brightness(1.2);
	}

	@media screen {
		/* The background maps come in one version only, so their light and dark are swapped here. */
		:global([data-theme='dark'] .peer-map .leaflet-tile-pane) {
			filter: invert(1) hue-rotate(180deg) saturate(0.6) brightness(0.9) contrast(0.9);
		}
		:global([data-theme='dark'] .has-scale .leaflet-placePolygons-pane) {
			mix-blend-mode: screen;
		}
		:global([data-theme='dark'] .has-scale .peer-map .leaflet-tile-pane) {
			filter: invert(1) hue-rotate(180deg) saturate(0.4) brightness(0.6);
		}
		/* An outline with a dark edge stands out from the palest area and from the darkest. */
		:global([data-theme='dark'] .peer-map .place-poly.is-selected),
		:global([data-theme='dark'] .peer-map .place-outline) {
			filter: drop-shadow(0 0 1.5px #000) drop-shadow(0 0 1.5px #000);
		}
	}
</style>
