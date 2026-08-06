'use strict';
'require poll';
'require uci';
'require view';
'require tomato-qos.common as tomatoQos';
'require tomato-qos.monitor as monitor';
/* global tomatoQos monitor */

tomatoQos.addStylesheet();

function connectionTable(rows, names, filters, refresh) {
	return E('div', { class: 'tomato-qos-table-wrap' }, [
		E('table', { class: 'tomato-qos-table' }, [
			E('thead', [ E('tr', [
				E('th', [ _('Protocol') ]), E('th', [ _('Source') ]), E('th', [ _('Destination') ]), E('th', [ _('Class') ]), E('th', [ _('Matched rule') ]), E('th', { class: 'numeric' }, [ _('Sent') ]), E('th', { class: 'numeric' }, [ _('Received') ]), E('th', { class: 'numeric' }, [ _('Timeout') ])
			]) ]),
			E('tbody', rows.length ? rows.map(function(row) {
				let source = tomatoQos.endpoint(row, 'source');
				let destination = tomatoQos.endpoint(row, 'destination');
				let classId = row.class_section || row.class_id;
				return E('tr', [
					E('td', { 'data-label': _('Protocol') }, [ row.protocol || row.proto || '-' ]),
					E('td', { 'data-label': _('Source') }, [ monitor.endpointNode(source.address, source.port, names, filters, refresh) ]),
					E('td', { 'data-label': _('Destination') }, [ monitor.endpointNode(destination.address, destination.port, names, filters, refresh) ]),
					E('td', { 'data-label': _('Class') }, [ tomatoQos.classLabel(uci, classId) ]),
					E('td', { 'data-label': _('Matched rule') }, [ row.default || row.rule_id == 255 ? _('Default') : String(row.rule_id || '-') ]),
					E('td', { class: 'numeric', 'data-label': _('Sent') }, [ tomatoQos.formatBytes(row.origin_bytes || row.sent_bytes || row.upload_bytes) ]),
					E('td', { class: 'numeric', 'data-label': _('Received') }, [ tomatoQos.formatBytes(row.reply_bytes || row.received_bytes || row.download_bytes) ]),
					E('td', { class: 'numeric', 'data-label': _('Timeout') }, [ row.timeout == null ? '-' : _('%ss').format(row.timeout) ])
				]);
			}) : [ E('tr', [ E('td', { colspan: '8', class: 'tomato-qos-muted' }, [ _('No classified connections match the selected filters.') ]) ]) ])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			uci.load('network'),
			L.resolveDefault(tomatoQos.callConnections(), {}),
			L.resolveDefault(tomatoQos.callStatus(), {})
		]);
	},

	render: function(data) {
		let filters = monitor.defaultFilters('details.filters');
		filters.gateway_addresses = tomatoQos.gatewayAddresses(uci);
		let state = { running: true, busy: false, rows: tomatoQos.connectionRows(data[2]), last: 0, names: {} };
		let root = E('div', { class: 'tomato-qos-shell', id: 'tomato-qos-details' });

		function draw() {
			let rows = state.rows.filter(function(row) { return monitor.matchesFilters(row, filters); });
			root.replaceChildren(
				tomatoQos.statusBanner(data[3]),
				E('h2', [ _('Classified connection details') ]),
				monitor.filterControls(filters, tomatoQos.classes(uci), function() { tomatoQos.savePreferences('details.filters', filters); refresh('filter'); }),
				E('div', { class: 'tomato-qos-toolbar' }, [
					E('button', { class: 'btn cbi-button cbi-button-action', disabled: state.busy ? 'disabled' : null, click: function() { refresh('manual'); } }, [ _('Refresh now') ]),
					E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() { state.running = !state.running; draw(); } }, [ state.running ? _('Stop polling') : _('Start polling') ]),
					E('span', { class: 'tomato-qos-note' }, [ _('%d of %d connections shown').format(rows.length, state.rows.length) ])
				]),
				connectionTable(rows, state.names, filters, refresh)
			);
		}

		function refresh(reason, address) {
			if (reason == 'resolve') {
				return monitor.lookupAddresses([ { source: address } ], state.names, draw).catch(function(error) { tomatoQos.notifyError(_('Reverse lookup failed'), error); });
			}
			if (state.busy)
				return Promise.resolve();
			if (reason == 'filter')
				tomatoQos.savePreferences('details.filters', filters);
			state.busy = true;
			return tomatoQos.callConnections(filters.class || null, monitor.backendFilter(filters.include_ip), monitor.backendFilter(filters.exclude_ip), 500).then(function(reply) {
				state.rows = tomatoQos.connectionRows(reply);
				state.last = Date.now();
				if (filters.auto_resolve)
					return monitor.lookupAddresses(state.rows, state.names, function() {});
			}).catch(function(error) {
				tomatoQos.notifyError(_('Unable to refresh connection details'), error);
			}).finally(function() {
				state.busy = false;
				draw();
			});
		}

		draw();
		poll.add(function() {
			if (!document.documentElement.contains(root) || !state.running || state.busy || Date.now() - state.last < 2000)
				return;
			return refresh('poll');
		}, 2);
		return root;
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
