'use strict';
'require baseclass';
'require rpc';
'require ui';
/* global ui */

const OBJECT = 'tomato-qos';
const CLASS_COLORS = [ '#427aa1', '#4f9d69', '#8a6bb8', '#d17a22', '#b34d5c', '#3b9c9c', '#85704d', '#6c7a89', '#9a5b9d', '#be8a33' ];
const NAMED_DSCP = [ 'BE', 'CS1', 'CS2', 'CS3', 'CS4', 'CS5', 'CS6', 'CS7', 'AF11', 'AF12', 'AF13', 'AF21', 'AF22', 'AF23', 'AF31', 'AF32', 'AF33', 'AF41', 'AF42', 'AF43', 'EF' ];

const callStatus = rpc.declare({ object: OBJECT, method: 'status', expect: { } });
const callCapabilities = rpc.declare({ object: OBJECT, method: 'capabilities', expect: { } });
const callGraphs = rpc.declare({ object: OBJECT, method: 'graphs', expect: { } });
const callQueueStats = rpc.declare({ object: OBJECT, method: 'queue_stats', params: [ 'network', 'direction' ], expect: { } });
const callConnections = rpc.declare({
	object: OBJECT,
	method: 'connections',
	params: [ 'class', 'include_ip', 'exclude_ip', 'limit' ],
	expect: { }
});
const callRates = rpc.declare({
	object: OBJECT,
	method: 'rates',
	params: [ 'class', 'include_ip', 'exclude_ip', 'inactive_seconds', 'limit' ],
	expect: { }
});
const callReverseLookup = rpc.declare({ object: OBJECT, method: 'reverse_lookup', params: [ 'addresses' ], expect: { } });
const callDiagnostics = rpc.declare({ object: OBJECT, method: 'diagnostics', params: [ 'section' ], expect: { } });
const callValidate = rpc.declare({ object: OBJECT, method: 'validate', expect: { } });
const callControl = rpc.declare({ object: OBJECT, method: 'control', params: [ 'action', 'confirm' ], expect: { } });
const callRebuild = rpc.declare({ object: OBJECT, method: 'rebuild', params: [ 'confirm' ], expect: { } });
const callSqmPreview = rpc.declare({ object: OBJECT, method: 'sqm_preview', expect: { } });
const callSqmImport = rpc.declare({ object: OBJECT, method: 'sqm_import', params: [ 'confirm' ], expect: { } });

function addStylesheet() {
	if (document.querySelector('link[data-tomato-qos-style="1"]'))
		return;

	document.querySelector('head').appendChild(E('link', {
		'data-tomato-qos-style': '1',
		rel:                         'stylesheet',
		type:                        'text/css',
		href:                        L.resource('view/tomato-qos/tomato-qos.css')
	}));
}

function asArray(value) {
	if (value == null || value === '')
		return [];
	return Array.isArray(value) ? value : [ value ];
}

function number(value, fallback) {
	let parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : (fallback == null ? 0 : fallback);
}

function integer(value, min, max) {
	return /^\d+$/.test(String(value == null ? '' : value)) &&
		number(value) >= min && number(value) <= max;
}

function percentage(value, ceiling) {
	return integer(value, ceiling ? 0 : 1, 100);
}

function validClassName(value) {
	return /^[\x21-\x7e]{1,10}$/.test(value || '');
}

function validPort(value) {
	let match = String(value || '').match(/^(\d+)(?:[-:](\d+))?$/);
	if (!match)
		return false;

	let start = number(match[1]);
	let end = match[2] == null ? start : number(match[2]);
	return start >= 1 && end >= start && end <= 65535;
}

function validPortList(value) {
	let values = String(value || '').split(/[\s,]+/).filter(Boolean);
	return !values.length || values.every(validPort);
}

function validIPv4(value) {
	let parts = String(value || '').split('.');
	return parts.length == 4 && parts.every(function(part) {
		return /^\d+$/.test(part) && number(part) >= 0 && number(part) <= 255;
	});
}

function validIPv6(value) {
	let address = String(value || '').toLowerCase();
	if (!address || address.split('::').length > 2)
		return false;
	if (address.indexOf('.') >= 0)
		return false;

	let groups = address.replace('::', ':').split(':').filter(Boolean);
	return groups.length <= 8 && groups.every(function(group) {
		return /^[0-9a-f]{1,4}$/.test(group);
	}) && (address.indexOf('::') >= 0 || groups.length == 8);
}

function validAddress(value, allowDomain) {
	let parts = String(value || '').trim().split('/');
	let address = parts[0];
	if (!address)
		return false;
	if (parts.length > 2)
		return false;
	if (validIPv4(address))
		return parts.length == 1 || integer(parts[1], 0, 32);
	if (validIPv6(address))
		return parts.length == 1 || integer(parts[1], 0, 128);
	return !!allowDomain && parts.length == 1 && /^(?=.{1,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(address);
}

function validMac(value) {
	return /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(value || '');
}

function validRange(value) {
	let parts = String(value || '').trim().split('-');
	return parts.length == 2 && validAddress(parts[0]) && validAddress(parts[1]) &&
		((validIPv4(parts[0].split('/')[0]) && validIPv4(parts[1].split('/')[0])) ||
		 (validIPv6(parts[0].split('/')[0]) && validIPv6(parts[1].split('/')[0])));
}

function validDscp(value) {
	return value === '' || NAMED_DSCP.indexOf(String(value || '').toUpperCase()) >= 0 || integer(value, 0, 63);
}

function formatBytes(value) {
	let bytes = Math.max(0, number(value));
	let units = [ 'B', 'KiB', 'MiB', 'GiB', 'TiB' ];
	let index = 0;
	while (bytes >= 1024 && index < units.length - 1) {
		bytes /= 1024;
		index++;
	}
	return '%s %s'.format(bytes >= 10 || index == 0 ? bytes.toFixed(0) : bytes.toFixed(1), units[index]);
}

function formatRate(value) {
	let bits = Math.max(0, number(value));
	let units = [ 'bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s' ];
	let index = 0;
	while (bits >= 1000 && index < units.length - 1) {
		bits /= 1000;
		index++;
	}
	return '%s %s'.format(bits >= 10 || index == 0 ? bits.toFixed(0) : bits.toFixed(1), units[index]);
}

function classes(uci) {
	return uci.sections('tomato-qos', 'class').sort(function(a, b) {
		return number(a['.index']) - number(b['.index']);
	});
}

function classLabel(uci, value) {
	let matching = classes(uci).filter(function(section) { return section['.name'] == value; })[0];
	if (matching)
		return matching.name || matching['.name'];
	let index = number(value) - 1;
	let section = classes(uci)[index];
	if (section)
		return section.name || section['.name'];
	return value == 0 || value === '0' ? _('Unclassified') : _('Class %s').format(value || '?');
}

function classColor(value) {
	return CLASS_COLORS[Math.max(0, number(value) - 1) % CLASS_COLORS.length];
}

function gatewayAddresses(uci) {
	let addresses = [];
	uci.sections('network', 'interface').forEach(function(section) {
		asArray(section.ipaddr).concat(asArray(section.ip6addr)).forEach(function(value) {
			let address = String(value || '').split('/')[0];
			if (address && addresses.indexOf(address) < 0)
				addresses.push(address);
		});
	});
	return addresses;
}

function statusBanner(status) {
	let errors = asArray((status || {}).errors);
	let warnings = asArray((status || {}).warnings);
	let mode = (status || {}).service_mode || _('unknown');
	let running = (status || {}).running;
	let text;

	if (errors.length)
		text = _('Tomato QoS reports: %s').format(errors.map(message).join('; '));
	else if (warnings.length)
		text = _('Mode: %s. Attention: %s').format(mode, warnings.map(message).join('; '));
	else
		text = _('Mode: %s. Service: %s.').format(mode, running === false ? _('not running') : _('ready'));

	return E('div', { class: 'tomato-qos-banner %s'.format(!errors.length && !warnings.length ? 'is-ok' : ''), role: 'status' }, [ text ]);
}

function message(value) {
	if (value == null)
		return _('Unknown error');
	if (typeof value == 'string')
		return value;
	return value.message || value.code || JSON.stringify(value);
}

function validationMessage(result) {
	let errors = asArray((result || {}).errors);
	if ((result || {}).valid === false && !errors.length)
		errors.push((result || {}).error || _('Backend validation failed.'));
	if ((result || {}).ok === false && !errors.length)
		errors.push((result || {}).error || _('Backend validation failed.'));
	return errors.length ? errors.map(message).join('; ') : null;
}

function notifyError(prefix, error) {
	ui.addNotification(null, E('p', [ '%s: %s'.format(prefix, message(error)) ]), 'danger');
}

function savePreferences(key, value) {
	try {
		window.localStorage.setItem('tomato-qos.' + key, JSON.stringify(value));
	}
	catch (e) {
		/* A private browser session can deny storage without affecting QoS monitoring. */
	}
}

function loadPreferences(key, fallback) {
	try {
		let value = window.localStorage.getItem('tomato-qos.' + key);
		return value == null ? fallback : Object.assign({}, fallback, JSON.parse(value));
	}
	catch (e) {
		return fallback;
	}
}

function applyConfiguration(save, mode, action) {
	return Promise.resolve(save()).then(function() {
		return callValidate();
	}).then(function(result) {
		let error = validationMessage(result);
		if (error)
			throw new Error(error);

		let afterApply = function() {
			document.removeEventListener('uci-applied', afterApply);
			if (action)
				L.resolveDefault(callControl(action), {}).then(function(reply) {
					let controlError = validationMessage(reply);
					if (controlError)
						notifyError(_('Tomato QoS control failed'), controlError);
				});
		};

		document.addEventListener('uci-applied', afterApply);
		ui.changes.apply(mode == '0');
	}).catch(function(error) {
		notifyError(_('Settings were not applied'), error);
		throw error;
	});
}

function endpoint(row, side) {
	let prefix = side == 'source' ? 'source' : 'destination';
	return {
		address: row[prefix] || '',
		port:    row[prefix + '_port'] || ''
	};
}

function tupleAddresses(row) {
	return [ row.source, row.destination, row.reply_source, row.reply_destination ].filter(function(address, index, values) {
		return !!address && values.indexOf(address) == index;
	});
}

function connectionRows(reply) {
	return asArray((reply || {}).connections || (reply || {}).rows || reply);
}

function rateRows(reply) {
	return asArray((reply || {}).rates || (reply || {}).connections || (reply || {}).rows || reply);
}

return baseclass.extend({
	NAMED_DSCP:          NAMED_DSCP,
	addStylesheet:       addStylesheet,
	applyConfiguration:  applyConfiguration,
	asArray:             asArray,
	callCapabilities:    callCapabilities,
	callConnections:     callConnections,
	callControl:         callControl,
	callDiagnostics:     callDiagnostics,
	callGraphs:          callGraphs,
	callQueueStats:      callQueueStats,
	callRates:           callRates,
	callRebuild:         callRebuild,
	callReverseLookup:   callReverseLookup,
	callSqmImport:       callSqmImport,
	callSqmPreview:      callSqmPreview,
	callStatus:          callStatus,
	callValidate:        callValidate,
	classColor:          classColor,
	classLabel:          classLabel,
	classes:             classes,
	connectionRows:      connectionRows,
	endpoint:            endpoint,
	formatBytes:         formatBytes,
	formatRate:          formatRate,
	gatewayAddresses:     gatewayAddresses,
	integer:             integer,
	loadPreferences:     loadPreferences,
	message:             message,
	notifyError:         notifyError,
	number:              number,
	rateRows:            rateRows,
	savePreferences:     savePreferences,
	statusBanner:        statusBanner,
	tupleAddresses:       tupleAddresses,
	validAddress:        validAddress,
	validClassName:      validClassName,
	validDscp:           validDscp,
	validMac:            validMac,
	validPortList:       validPortList,
	validRange:          validRange,
	validationMessage:   validationMessage
});
