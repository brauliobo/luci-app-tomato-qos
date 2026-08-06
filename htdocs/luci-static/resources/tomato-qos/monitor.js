'use strict';
'require baseclass';
'require tomato-qos.common as tomatoQos';
/* global tomatoQos */

function queryClass() {
	try {
		return new URLSearchParams(window.location.search).get('class') || '';
	}
	catch (e) {
		return '';
	}
}

function defaultFilters(key) {
	let filters = tomatoQos.loadPreferences(key, {
		class:             queryClass(),
		include_ip:        '',
		exclude_ip:        '',
		exclude_gateway:   false,
		exclude_broadcast: false,
		exclude_multicast: false,
		auto_resolve:      false,
		shortcuts:         true
	});
	let selectedClass = queryClass();
	if (selectedClass)
		filters.class = selectedClass;
	return filters;
}

function setFilterValue(state, node) {
	if (node.type == 'checkbox')
		state[node.name] = node.checked;
	else
		state[node.name] = node.value.trim();
}

function filterControls(state, classes, onChange) {
	function input(label, name, attrs) {
		attrs = Object.assign({ name: name }, attrs || {});
		if (attrs.type == 'checkbox')
			attrs.checked = state[name] ? 'checked' : null;
		else
			attrs.value = state[name] || '';
		attrs.change = function(ev) {
			setFilterValue(state, ev.currentTarget);
			onChange();
		};
		attrs.input = attrs.type == 'checkbox' ? null : function(ev) {
			setFilterValue(state, ev.currentTarget);
		};
		return E('label', [ E('span', [ label ]), E('input', attrs) ]);
	}

	let classOptions = [ E('option', { value: '', selected: !state.class ? 'selected' : null }, [ _('All classes') ]) ];
	classes.forEach(function(section) {
		classOptions.push(E('option', { value: section['.name'], selected: state.class == section['.name'] ? 'selected' : null }, [ section.name || section['.name'] ]));
	});

	return E('div', { class: 'tomato-qos-filters', role: 'group', 'aria-label': _('Connection filters') }, [
		E('label', [ E('span', [ _('Class') ]), E('select', {
			name: 'class',
			change: function(ev) { setFilterValue(state, ev.currentTarget); onChange(); }
		}, classOptions) ]),
		input(_('Include IPs'), 'include_ip', { placeholder: _('Comma-separated addresses') }),
		input(_('Exclude IPs'), 'exclude_ip', { placeholder: _('Comma-separated addresses') }),
		input(_('Hide gateway traffic'), 'exclude_gateway', { type: 'checkbox' }),
		input(_('Hide IPv4 broadcasts'), 'exclude_broadcast', { type: 'checkbox' }),
		input(_('Hide IPv4 multicasts'), 'exclude_multicast', { type: 'checkbox' }),
		input(_('Auto-resolve addresses'), 'auto_resolve', { type: 'checkbox' }),
		input(_('Show shortcuts'), 'shortcuts', { type: 'checkbox' })
	]);
}

function tokens(value) {
	return String(value || '').split(/[\s,]+/).map(function(item) { return item.trim(); }).filter(Boolean);
}

function isMulticast(value) {
	let match = String(value || '').match(/^(\d+)\./);
	return match && Number(match[1]) >= 224 && Number(match[1]) <= 239;
}

function isBroadcast(value) {
	return value == '255.255.255.255' || value == '0.0.0.0' || /\.255$/.test(value || '');
}

function rowClass(row) {
	return String(row.class_section || row.class_id || '');
}

function matchesFilters(row, filters) {
	let addresses = tomatoQos.tupleAddresses(row);
	let included = tokens(filters.include_ip);
	let excluded = tokens(filters.exclude_ip);

	if (filters.class && filters.class != rowClass(row))
		return false;
	if (included.length && !addresses.some(function(address) { return included.indexOf(address) >= 0; }))
		return false;
	if (excluded.length && addresses.some(function(address) { return excluded.indexOf(address) >= 0; }))
		return false;
	if (filters.exclude_gateway && addresses.some(function(address) {
		return (filters.gateway_addresses || []).indexOf(address) >= 0;
	}))
		return false;
	if (filters.exclude_broadcast && addresses.some(isBroadcast))
		return false;
	if (filters.exclude_multicast && addresses.some(isMulticast))
		return false;
	return true;
}

function backendFilter(value) {
	let values = tokens(value);
	return values.length == 1 ? values[0] : null;
}

function endpointNode(address, port, names, filters, refresh) {
	let label = names[address] || address || '-';
	let children = [ E('span', [ label + (port ? ':' + port : '') ]) ];

	if (filters.shortcuts && address) {
		children.push(E('span', { class: 'tomato-qos-shortcuts' }, [
			!names[address] ? E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() { refresh('resolve', address); } }, [ _('resolve') ]) : '',
			E('button', { class: 'btn cbi-button cbi-button-neutral', click: function() {
				let current = tokens(filters.exclude_ip);
				if (current.indexOf(address) < 0)
					current.push(address);
				filters.exclude_ip = current.join(', ');
				refresh('filter');
			} }, [ _('hide') ])
		]));
	}

	return E('span', { class: 'tomato-qos-endpoint' }, children);
}

function lookupAddresses(rows, names, callback) {
	let addresses = [];
	rows.forEach(function(row) {
		tomatoQos.tupleAddresses(row).forEach(function(address) {
			if (address && !names[address] && addresses.indexOf(address) < 0 && addresses.length < 20)
				addresses.push(address);
		});
	});

	if (!addresses.length)
		return Promise.resolve();

	return tomatoQos.callReverseLookup(addresses).then(function(reply) {
		if (!reply || reply.ok !== true)
			throw new Error((reply || {}).error || _('Reverse lookup failed.'));

		Object.keys(reply.names || {}).forEach(function(address) {
			if (reply.names[address])
				names[address] = reply.names[address];
		});
		callback();
	});
}

return baseclass.extend({
	defaultFilters:  defaultFilters,
	backendFilter:   backendFilter,
	endpointNode:    endpointNode,
	filterControls:  filterControls,
	lookupAddresses: lookupAddresses,
	matchesFilters:  matchesFilters,
	rowClass:        rowClass,
	tokens:          tokens
});
