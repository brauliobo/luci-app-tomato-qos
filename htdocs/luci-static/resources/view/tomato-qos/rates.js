'use strict';
'require poll';
'require uci';
'require view';
'require tomato-qos.common as tomatoQos';
'require tomato-qos.monitor as monitor';
/* global tomatoQos monitor */

tomatoQos.addStylesheet();

function rateTable(rows, names, filters, refresh) {
	return E('div', { class: 'tomato-qos-table-wrap' }, [
		E('table', { class: 'tomato-qos-table' }, [
			E('thead', [ E('tr', [ E('th', [ _('Protocol') ]), E('th', [ _('Source') ]), E('th', [ _('Destination') ]), E('th', [ _('Class') ]), E('th', { class: 'numeric' }, [ _('Upload rate') ]), E('th', { class: 'numeric' }, [ _('Download rate') ]) ]) ]),
			E('tbody', rows.length ? rows.map(function(row) {
				let source = tomatoQos.endpoint(row, 'source');
				let destination = tomatoQos.endpoint(row, 'destination');
				return E('tr', [
					E('td', { 'data-label': _('Protocol') }, [ row.protocol || row.proto || '-' ]),
					E('td', { 'data-label': _('Source') }, [ monitor.endpointNode(source.address, source.port, names, filters, refresh) ]),
					E('td', { 'data-label': _('Destination') }, [ monitor.endpointNode(destination.address, destination.port, names, filters, refresh) ]),
					E('td', { 'data-label': _('Class') }, [ tomatoQos.classLabel(uci, row.class_section || row.class_id) ]),
					E('td', { class: 'numeric', 'data-label': _('Upload rate') }, [ tomatoQos.formatRate(row.upload_bps || row.origin_bps || row.tx_bps) ]),
					E('td', { class: 'numeric', 'data-label': _('Download rate') }, [ tomatoQos.formatRate(row.download_bps || row.reply_bps || row.rx_bps) ])
				]);
			}) : [ E('tr', [ E('td', { colspan: '6', class: 'tomato-qos-muted' }, [ _('No active connections match the selected filters.') ]) ]) ])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			uci.load('network'),
			L.resolveDefault(tomatoQos.callRates(), {}),
			L.resolveDefault(tomatoQos.callStatus(), {})
		]);
	},

	render: function(data) {
		let filters = Object.assign(monitor.defaultFilters('rates.filters'), tomatoQos.loadPreferences('rates.options', { interval: 2, inactive_seconds: 0 }));
		filters.gateway_addresses = tomatoQos.gatewayAddresses(uci);
		let state = { running: true, busy: false, rows: tomatoQos.rateRows(data[2]), last: 0, elapsedMs: (data[2] || {}).elapsed_ms || 0, sampleReady: !!(data[2] || {}).sample_ready, names: {} };
		let root = E('div', { class: 'tomato-qos-shell', id: 'tomato-qos-rates' });

		function save() {
			tomatoQos.savePreferences('rates.filters', filters);
			tomatoQos.savePreferences('rates.options', { interval: filters.interval, inactive_seconds: filters.inactive_seconds });
		}

		function draw() {
			let rows = state.rows.filter(function(row) { return monitor.matchesFilters(row, filters); });
			root.replaceChildren(
				tomatoQos.statusBanner(data[3]),
				E('h2', [ _('Per-connection transfer rates') ]),
				monitor.filterControls(filters, tomatoQos.classes(uci), function() { save(); refresh('filter'); }),
				E('div', { class: 'tomato-qos-toolbar' }, [
					E('label', [ E('span', [ _('Sample interval') ]), E('select', { change: function(ev) { filters.interval = Number(ev.currentTarget.value); save(); refresh('interval'); } }, Array.from({ length: 29 }, function(item, index) { let value = index + 2; return E('option', { value: value, selected: value == filters.interval ? 'selected' : null }, [ _('%d seconds').format(value) ]); })) ]),
					E('label', [ E('span', [ _('Hide connections inactive longer than (seconds)') ]), E('input', { type: 'number', min: '0', max: '86400', value: filters.inactive_seconds, change: function(ev) { filters.inactive_seconds = ev.currentTarget.value; save(); refresh('threshold'); } }) ]),
					E('button', { class: 'btn cbi-button cbi-button-action', disabled: state.busy ? 'disabled' : null, click: function() { refresh('manual'); } }, [ _('Refresh now') ]),
					E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() { state.running = !state.running; draw(); } }, [ state.running ? _('Stop polling') : _('Start polling') ]),
					E('span', { class: 'tomato-qos-note' }, [ state.sampleReady ? _('Actual sample duration: %s seconds').format((Number(state.elapsedMs) / 1000).toFixed(2)) : _('Waiting for a rate sample.') ])
				]),
				rateTable(rows, state.names, filters, refresh)
			);
		}

		function refresh(reason, address) {
			if (reason == 'resolve')
				return monitor.lookupAddresses([ { source: address } ], state.names, draw).catch(function(error) { tomatoQos.notifyError(_('Reverse lookup failed'), error); });
			if (state.busy)
				return Promise.resolve();
			if (reason == 'filter')
				save();
			state.busy = true;
			return tomatoQos.callRates(filters.class || null, monitor.backendFilter(filters.include_ip), monitor.backendFilter(filters.exclude_ip), Number(filters.inactive_seconds) || 0, 500).then(function(reply) {
				state.rows = tomatoQos.rateRows(reply);
				state.elapsedMs = (reply || {}).elapsed_ms || 0;
				state.sampleReady = !!(reply || {}).sample_ready;
				state.last = Date.now();
				if (filters.auto_resolve)
					return monitor.lookupAddresses(state.rows, state.names, function() {});
			}).catch(function(error) {
				tomatoQos.notifyError(_('Unable to refresh transfer rates'), error);
			}).finally(function() {
				state.busy = false;
				draw();
			});
		}

		draw();
		poll.add(function() {
			if (!document.documentElement.contains(root) || !state.running || state.busy || Date.now() - state.last < Number(filters.interval) * 1000)
				return;
			return refresh('poll');
		}, 1);
		return root;
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
