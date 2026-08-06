'use strict';
'require poll';
'require uci';
'require view';
'require tomato-qos.common as tomatoQos';
/* global tomatoQos */

tomatoQos.addStylesheet();

function metricRows(reply) {
	return tomatoQos.asArray((reply || {}).classes).map(function(entry) {
		return {
			id:          tomatoQos.number(entry.id),
			section:     entry.section,
			name:        entry.name || entry.section || _('Unnamed class'),
			connections: tomatoQos.number(entry.connections),
			upload:      tomatoQos.number(entry.upload_bps),
			download:    tomatoQos.number(entry.download_bps),
			upbytes:     tomatoQos.number(entry.upload_bytes),
			downbytes:   tomatoQos.number(entry.download_bytes)
		};
	});
}

function piePath(start, end) {
	let startAngle = (start * Math.PI * 2) - Math.PI / 2;
	let endAngle = (end * Math.PI * 2) - Math.PI / 2;
	let x1 = 50 + 42 * Math.cos(startAngle);
	let y1 = 50 + 42 * Math.sin(startAngle);
	let x2 = 50 + 42 * Math.cos(endAngle);
	let y2 = 50 + 42 * Math.sin(endAngle);
	let large = end - start > .5 ? 1 : 0;
	return 'M 50 50 L %s %s A 42 42 0 %s 1 %s %s Z'.format(x1, y1, large, x2, y2);
}

function pieChart(title, rows, key, onSelect) {
	let total = rows.reduce(function(sum, row) { return sum + row[key]; }, 0);
	let cursor = 0;
	let pieces = total ? rows.filter(function(row) { return row[key] > 0; }).map(function(row) {
		let next = cursor + row[key] / total;
		let attrs = {
			fill: tomatoQos.classColor(row.id),
			role: 'button',
			tabindex: '0',
			'aria-label': _('%s: %s').format(row.name, row[key]),
			click: function() { onSelect(row); },
			keydown: function(ev) { if (ev.key == 'Enter' || ev.key == ' ') { ev.preventDefault(); onSelect(row); } }
		};
		let path = next - cursor >= .999 ? E('circle', Object.assign({ cx: '50', cy: '50', r: '42' }, attrs)) : E('path', Object.assign({ d: piePath(cursor, next) }, attrs));
		cursor = next;
		return path;
	}) : [ E('circle', { cx: '50', cy: '50', r: '42', fill: '#d9d9d9' }) ];

	return E('div', { class: 'tomato-qos-card' }, [
		E('h3', [ title ]),
		E('svg', { class: 'tomato-qos-pie', viewBox: '0 0 100 100', role: 'img', 'aria-label': title }, pieces),
		E('p', { class: 'tomato-qos-note' }, [ total ? _('Click a slice to inspect that class.') : _('No live traffic in this distribution.') ])
	]);
}

function distributionTable(rows, key, label, onSelect, capacity) {
	let total = rows.reduce(function(sum, row) { return sum + row[key]; }, 0);
	let denominator = capacity ? Math.max(capacity, total) : total;
	return E('div', { class: 'tomato-qos-table-wrap' }, [
		E('table', { class: 'tomato-qos-table' }, [
			E('thead', [ E('tr', [ E('th', [ _('Class') ]), E('th', { class: 'numeric' }, [ label ]), E('th', { class: 'numeric' }, [ _('Share') ]) ]) ]),
			E('tbody', rows.map(function(row) {
				return E('tr', { class: 'tomato-qos-clickable', tabindex: '0', click: function() { onSelect(row); }, keydown: function(ev) { if (ev.key == 'Enter') onSelect(row); } }, [
					E('td', { 'data-label': _('Class') }, [ E('span', { class: 'tomato-qos-class-swatch', style: 'background:' + tomatoQos.classColor(row.id) }), row.name ]),
					E('td', { class: 'numeric', 'data-label': label }, [ key == 'connections' ? String(row[key]) : tomatoQos.formatRate(row[key]) ]),
					E('td', { class: 'numeric', 'data-label': _('Share') }, [ denominator ? (row[key] * 100 / denominator).toFixed(1) + '%' : '0.0%' ])
				]);
			}))
		])
	]);
}

function selectedCapacity() {
	return uci.sections('tomato-qos', 'interface').filter(function(section) { return section.enabled !== '0'; }).reduce(function(total, section) {
		return {
			upload: total.upload + tomatoQos.number(section.upload_kbit) * 1000,
			download: total.download + tomatoQos.number(section.download_kbit) * 1000
		};
	}, { upload: 0, download: 0 });
}

function firstValue(object, names) {
	for (let name of names)
		if (object && Object.prototype.hasOwnProperty.call(object, name) && object[name] != null && object[name] !== '')
			return object[name];
	return null;
}

function optionalText(value) {
	return value == null || value === '' ? _('Unavailable') : String(value);
}

function optionalCount(value) {
	if (value == null || value === '')
		return _('Unavailable');
	let parsed = Number(value);
	return Number.isFinite(parsed) ? parsed.toLocaleString() : String(value);
}

function optionalBytes(value) {
	return value == null || value === '' ? _('Unavailable') : tomatoQos.formatBytes(value);
}

function activeRate(direction) {
	let bits = firstValue(direction, [ 'active_rate_bps', 'rate_bps', 'bandwidth_bps' ]);
	if (bits != null)
		return tomatoQos.formatRate(bits);
	let kbit = firstValue(direction, [ 'active_rate_kbit', 'rate_kbit' ]);
	if (kbit != null && Number.isFinite(Number(kbit)))
		return tomatoQos.formatRate(Number(kbit) * 1000);
	return optionalText(firstValue(direction, [ 'active_rate', 'rate', 'bandwidth' ]));
}

function queueDelay(direction) {
	let delay = firstValue(direction, [ 'delay', 'delay_text' ]);
	if (delay != null)
		return String(delay);
	let usec = firstValue(direction, [ 'delay_us', 'peak_delay_us' ]);
	if (usec != null)
		return _('%s us').format(optionalCount(usec));
	let msec = firstValue(direction, [ 'delay_ms', 'peak_delay_ms' ]);
	return msec == null ? _('Unavailable') : _('%s ms').format(optionalCount(msec));
}

function queueMemory(direction) {
	let bytes = firstValue(direction, [ 'memory_bytes', 'memory_used_bytes' ]);
	return bytes == null ? optionalText(firstValue(direction, [ 'memory', 'memory_used' ])) : optionalBytes(bytes);
}

function queueRows(reply) {
	let rows = [];
	tomatoQos.asArray((reply || {}).interfaces).forEach(function(iface) {
		[ [ 'upload', _('Upload') ], [ 'download', _('Download') ] ].forEach(function(spec) {
			let direction = iface[spec[0]] || {};
			let root = direction.root || {};
			let raw = firstValue(direction, [ 'raw', 'raw_output', 'qdisc_raw' ]);
			let kind = firstValue(root, [ 'qdisc_kind', 'qdisc', 'kind' ]);
			let bytes = firstValue(root, [ 'bytes', 'sent_bytes' ]);
			let packets = firstValue(root, [ 'packets', 'sent_packets' ]);
			let drops = firstValue(root, [ 'drops', 'dropped' ]);
			let tins = firstValue(root, [ 'tins', 'cake_tins' ]);
			if (tins == null && direction.cake)
				tins = direction.cake.tins;
			rows.push({
				network:      iface.network,
				direction:    spec[0],
				directionText: spec[1],
				profile:      direction.profile || iface.profile,
				rate:         activeRate(Object.assign({}, root, direction)),
				kind:         kind,
				bytes:        bytes,
				packets:      packets,
				drops:        drops,
				ecn:          firstValue(root, [ 'ecn_marks', 'marks' ]),
				overlimits:   firstValue(root, [ 'overlimits' ]),
				delay:        queueDelay(root),
				memory:       queueMemory(root),
				flows:        firstValue(root, [ 'active_flows', 'flows' ]),
				tins:         tomatoQos.asArray(tins),
				raw:          raw,
				rawFallback:  raw != null && bytes == null && packets == null && drops == null
			});
		});
	});
	return rows;
}

function queueStatusTable(rows) {
	let headings = [ _('WAN'), _('Direction'), _('Profile'), _('Active rate'), _('Qdisc'), _('Bytes'), _('Packets'), _('Drops'), _('ECN marks'), _('Overlimits'), _('Delay'), _('Memory'), _('Active flows') ];
	return E('div', { class: 'tomato-qos-table-wrap' }, [
		E('table', { class: 'tomato-qos-table tomato-qos-queue-table' }, [
			E('thead', [ E('tr', headings.map(function(label) { return E('th', [ label ]); })) ]),
			E('tbody', rows.length ? rows.map(function(row) {
				let values = [
					optionalText(row.network), row.directionText, optionalText(row.profile), row.rate, optionalText(row.kind),
					optionalBytes(row.bytes), optionalCount(row.packets), optionalCount(row.drops), optionalCount(row.ecn),
					optionalCount(row.overlimits), row.delay, row.memory, optionalCount(row.flows)
				];
				return E('tr', values.map(function(value, index) {
					return E('td', { class: index >= 5 && index != 10 ? 'numeric' : null, 'data-label': headings[index] }, [ value ]);
				}));
			}) : [ E('tr', [ E('td', { colspan: String(headings.length), class: 'tomato-qos-muted' }, [ _('No queue statistics are available.') ]) ]) ])
		])
	]);
}

function cakeTinRows(rows) {
	let result = [];
	rows.forEach(function(row) {
		row.tins.forEach(function(tin, index) {
			result.push({
				network:   row.network,
				direction: row.directionText,
				name:      firstValue(tin, [ 'name', 'tin_name' ]) || _('Tin %s').format(firstValue(tin, [ 'id', 'tin' ]) || index + 1),
				rate:      activeRate({
					active_rate_bps:  firstValue(tin, [ 'threshold_bps', 'rate_bps' ]),
					active_rate_kbit: firstValue(tin, [ 'threshold_kbit', 'rate_kbit' ])
				}),
				bytes:     firstValue(tin, [ 'bytes', 'sent_bytes' ]),
				packets:   firstValue(tin, [ 'packets', 'sent_packets' ]),
				drops:     firstValue(tin, [ 'drops', 'dropped' ]),
				ecn:       firstValue(tin, [ 'ecn_marks', 'marks' ]),
				delay:     queueDelay(tin),
				flows:     firstValue(tin, [ 'active_flows', 'flows' ])
			});
		});
	});
	return result;
}

function cakeTinTable(rows) {
	let headings = [ _('WAN'), _('Direction'), _('CAKE tin'), _('Threshold'), _('Bytes'), _('Packets'), _('Drops'), _('ECN marks'), _('Delay'), _('Active flows') ];
	return E('div', { class: 'tomato-qos-table-wrap' }, [
		E('table', { class: 'tomato-qos-table tomato-qos-queue-table' }, [
			E('thead', [ E('tr', headings.map(function(label) { return E('th', [ label ]); })) ]),
			E('tbody', rows.map(function(row) {
				let values = [ row.network, row.direction, row.name, row.rate, optionalBytes(row.bytes), optionalCount(row.packets), optionalCount(row.drops), optionalCount(row.ecn), row.delay, optionalCount(row.flows) ];
				return E('tr', values.map(function(value, index) { return E('td', { class: index >= 4 && index != 8 ? 'numeric' : null, 'data-label': headings[index] }, [ optionalText(value) ]); }));
			}))
		])
	]);
}

function rawQueueFallback(rows) {
	let raw = rows.filter(function(row) { return row.rawFallback; });
	if (!raw.length)
		return '';
	return E('div', [
		E('h4', [ _('Raw queue fallback') ]),
		E('p', { class: 'tomato-qos-note' }, [ _('The backend could not normalize these qdisc statistics, so the original output is shown without inventing counters.') ]),
		raw.map(function(row) {
			let output = typeof row.raw == 'object' ? JSON.stringify(row.raw, null, 2) : String(row.raw);
			return E('div', [ E('strong', [ _('%s %s').format(optionalText(row.network), row.directionText) ]), E('pre', { class: 'tomato-qos-queue-raw' }, [ output ]) ]);
		})
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			L.resolveDefault(tomatoQos.callGraphs(), {}),
			L.resolveDefault(tomatoQos.callStatus(), {}),
			L.resolveDefault(tomatoQos.callQueueStats(), {})
		]);
	},

	render: function(data) {
		let state = { running: true, interval: 2, capacityShare: true, busy: false, last: 0, reply: data[1] || {}, queueReply: data[3] || {} };
		let root = E('div', { class: 'tomato-qos-shell', id: 'tomato-qos-graphs' });

		function drillDown(row) {
			if (row.section)
				window.location.assign(L.url('admin/network/tomato-qos/details') + '?class=' + encodeURIComponent(row.section));
		}

		function draw() {
			let rows = metricRows(state.reply);
			let queues = queueRows(state.queueReply);
			let tins = cakeTinRows(queues);
			let capacity = selectedCapacity();
			root.replaceChildren(
				tomatoQos.statusBanner(data[2]),
				E('h2', [ _('View Graphs') ]),
				E('div', { class: 'tomato-qos-toolbar' }, [
					E('button', { class: 'btn cbi-button cbi-button-action', disabled: state.busy ? 'disabled' : null, click: refresh }, [ _('Refresh now') ]),
					E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() { state.running = !state.running; draw(); } }, [ state.running ? _('Stop polling') : _('Start polling') ]),
					E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() { state.capacityShare = !state.capacityShare; draw(); } }, [ state.capacityShare ? _('Show traffic share') : _('Show capacity share') ]),
					E('label', [ E('span', [ _('Refresh interval') ]), E('select', { change: function(ev) { state.interval = Number(ev.currentTarget.value); } }, [ 2, 5, 10, 30 ].map(function(value) { return E('option', { value: value, selected: value == state.interval ? 'selected' : null }, [ _('%d seconds').format(value) ]); })) ])
				]),
				E('h3', [ _('Queue status') ]),
				E('p', { class: 'tomato-qos-note' }, [ _('Live per-WAN queue state shows the active profile and each shaping direction. Missing kernel counters are reported as unavailable rather than zero.') ]),
				queueStatusTable(queues),
				tins.length ? E('h4', [ _('CAKE tins') ]) : '',
				tins.length ? cakeTinTable(tins) : '',
				rawQueueFallback(queues),
				E('h3', [ _('Traffic by class') ]),
				E('div', { class: 'tomato-qos-chart-grid' }, [ pieChart(_('Connection distribution'), rows, 'connections', drillDown), pieChart(_('Upload distribution'), rows, 'upload', drillDown), pieChart(_('Download distribution'), rows, 'download', drillDown) ]),
				E('div', { class: 'tomato-qos-monitor-grid' }, [
					E('div', { class: 'tomato-qos-card' }, [ E('h3', [ _('Connections by class') ]), distributionTable(rows, 'connections', _('Connections'), drillDown, 0) ]),
					E('div', { class: 'tomato-qos-card' }, [ E('h3', [ _('Upload by class') ]), distributionTable(rows, 'upload', _('Upload'), drillDown, state.capacityShare ? capacity.upload : 0) ]),
					E('div', { class: 'tomato-qos-card' }, [ E('h3', [ _('Download by class') ]), distributionTable(rows, 'download', _('Download'), drillDown, state.capacityShare ? capacity.download : 0) ])
				]),
				E('p', { class: 'tomato-qos-note' }, [ state.capacityShare
					? _('Capacity shares use the sum of configured active-WAN capacities: upload %s, download %s.').format(tomatoQos.formatRate(capacity.upload), tomatoQos.formatRate(capacity.download))
					: _('Traffic shares use the current total measured traffic.') ])
			);
		}

		function refresh() {
			if (state.busy)
				return Promise.resolve();
			state.busy = true;
			draw();
			return Promise.all([ tomatoQos.callGraphs(), tomatoQos.callQueueStats() ]).then(function(replies) {
				state.reply = replies[0] || {};
				state.queueReply = replies[1] || {};
				state.last = Date.now();
			}).catch(function(error) {
				tomatoQos.notifyError(_('Unable to refresh graphs and queue status'), error);
			}).finally(function() {
				state.busy = false;
				draw();
			});
		}

		draw();
		poll.add(function() {
			if (!document.documentElement.contains(root) || !state.running || state.busy || Date.now() - state.last < state.interval * 1000)
				return;
			return refresh();
		}, 2);
		return root;
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
