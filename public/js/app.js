/* TopoFinder frontend — Leaflet map + results sidebar */
(function () {
	'use strict';

	const map = L.map('map').setView([40.1549, -98.5357], 4);
	L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
		maxZoom: 19,
		attribution: '&copy; OpenStreetMap contributors',
	}).addTo(map);

	const el = {
		searchInput: document.getElementById('search-input'),
		searchResults: document.getElementById('search-results'),
		sidebar: document.getElementById('sidebar'),
		results: document.getElementById('results'),
		resultCount: document.getElementById('result-count'),
		yearMin: document.getElementById('year-min'),
		yearMax: document.getElementById('year-max'),
		spinner: document.getElementById('spinner'),
		toast: document.getElementById('toast'),
		hint: document.getElementById('hint'),
	};

	let allItems = [];
	let footprint = null;
	let clickMarker = null;
	let toastTimer = null;
	let loadSeq = 0;

	function showToast(message) {
		el.toast.textContent = message;
		el.toast.hidden = false;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => { el.toast.hidden = true; }, 4000);
	}

	function setLoading(isLoading) {
		el.spinner.hidden = !isLoading;
	}

	async function fetchJson(url) {
		const res = await fetch(url);
		const body = await res.json();
		if (!body.success) throw new Error(body.error || 'Request failed');
		return body.data;
	}

	// --- Place search ---
	let searchTimer = null;
	el.searchInput.addEventListener('input', () => {
		clearTimeout(searchTimer);
		const q = el.searchInput.value.trim();
		if (q.length < 3) { el.searchResults.hidden = true; return; }
		searchTimer = setTimeout(() => runGeocode(q), 400);
	});

	async function runGeocode(q) {
		try {
			const matches = await fetchJson('/api/geocode?q=' + encodeURIComponent(q));
			el.searchResults.innerHTML = '';
			el.searchResults.hidden = matches.length === 0;
			matches.forEach((m) => {
				const li = document.createElement('li');
				li.textContent = m.name;
				li.addEventListener('click', () => {
					el.searchResults.hidden = true;
					el.searchInput.value = m.name;
					map.flyTo([m.lat, m.lon], 11);
					loadMaps(m.lat, m.lon);
				});
				el.searchResults.appendChild(li);
			});
		} catch (err) {
			showToast('Place search failed: ' + err.message);
		}
	}

	// --- Map click ---
	map.on('click', (e) => {
		loadMaps(e.latlng.lat, e.latlng.lng);
	});

	async function loadMaps(lat, lon) {
		const seq = ++loadSeq;
		setLoading(true);
		el.hint.hidden = true;
		if (clickMarker) map.removeLayer(clickMarker);
		clickMarker = L.marker([lat, lon]).addTo(map);
		try {
			const data = await fetchJson('/api/maps?lat=' + lat + '&lon=' + lon);
			if (seq !== loadSeq) return; // stale response, discard
			allItems = data.items;
			const years = allItems.map((i) => i.year).filter((y) => y !== null);
			el.yearMin.value = years.length ? Math.min(...years) : '';
			el.yearMax.value = years.length ? Math.max(...years) : '';
			renderResults();
			el.sidebar.hidden = false;
		} catch (err) {
			if (seq !== loadSeq) return; // stale response, discard
			showToast('Map search failed: ' + err.message);
			if (el.sidebar.hidden) el.hint.hidden = false;
		} finally {
			if (seq === loadSeq) setLoading(false);
		}
	}

	// --- Results rendering + year filter ---
	el.yearMin.addEventListener('change', renderResults);
	el.yearMax.addEventListener('change', renderResults);

	function filteredItems() {
		const min = Number(el.yearMin.value) || 0;
		const max = Number(el.yearMax.value) || 9999;
		return allItems.filter((i) => i.year === null || (i.year >= min && i.year <= max));
	}

	function renderResults() {
		const items = filteredItems();
		el.results.innerHTML = '';
		el.resultCount.textContent = items.length + ' of ' + allItems.length + ' maps';
		items.forEach((item) => {
			const li = document.createElement('li');

			const img = document.createElement('img');
			img.loading = 'lazy';
			img.alt = '';
			if (item.thumbnailUrl) img.src = item.thumbnailUrl;
			li.appendChild(img);

			const info = document.createElement('div');
			const title = document.createElement('div');
			title.className = 'result-title';
			title.textContent = item.title || 'Untitled map';
			info.appendChild(title);

			const meta = document.createElement('div');
			meta.className = 'result-meta';
			const parts = [];
			if (item.year) parts.push(item.year);
			if (item.scale) parts.push('1:' + item.scale.toLocaleString());
			if (item.state) parts.push(item.state);
			meta.textContent = parts.join(' · ');
			info.appendChild(meta);

			if (item.downloadUrl) {
				const a = document.createElement('a');
				a.className = 'download-btn';
				a.href = item.downloadUrl;
				a.textContent = 'Download GeoPDF';
				a.target = '_blank';
				a.rel = 'noopener';
				a.addEventListener('click', (e) => e.stopPropagation());
				info.appendChild(a);
			}
			li.appendChild(info);

			li.addEventListener('mouseenter', () => showFootprint(item.bbox));
			li.addEventListener('mouseleave', hideFootprint);
			li.addEventListener('click', () => {
				if (item.bbox) {
					map.fitBounds([[item.bbox[1], item.bbox[0]], [item.bbox[3], item.bbox[2]]]);
				}
			});

			el.results.appendChild(li);
		});
	}

	function showFootprint(bbox) {
		hideFootprint();
		if (!bbox) return;
		footprint = L.rectangle(
			[[bbox[1], bbox[0]], [bbox[3], bbox[2]]],
			{ color: '#c53030', weight: 2, fillOpacity: 0.08 }
		).addTo(map);
	}

	function hideFootprint() {
		if (footprint) {
			map.removeLayer(footprint);
			footprint = null;
		}
	}
})();
