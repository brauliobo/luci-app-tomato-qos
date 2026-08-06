'use strict';
'require form';
'require uci';
'require ui';
'require view';
'require tomato-qos.common as tomatoQos';
/* global ui tomatoQos */

tomatoQos.addStylesheet();

function validateRuleAddress(section_id, value) {
	if (!value)
		return true;
	return tomatoQos.validAddress(value, true) || tomatoQos.validMac(value)
		? true
		: _('Use an IPv4/IPv6 host or CIDR, a hostname, or a MAC address.');
}

function validatePorts(section_id, value) {
	return tomatoQos.validPortList(value)
		? true
		: _('Use ports from 1-65535, ranges such as 1000-2000, or comma-separated values.');
}

function validateBytes(section_id, value) {
	return value == null || value === '' || tomatoQos.integer(value, 0, 1048576)
		? true
		: _('Use a value between 0 and 1048576 KiB.');
}

function validateRules() {
	let rules = uci.sections('tomato-qos', 'rule');
	if (rules.length > 80)
		throw new Error(_('A maximum of 80 classification rules is allowed.'));

	rules.forEach(function(rule) {
		let protocol = rule.protocol || 'tcpudp';
		let ports = tomatoQos.asArray(rule.port);
		let min = rule.bytes_min_kib;
		let max = rule.bytes_max_kib;
		if (rule.address && !validateRuleAddress(null, rule.address))
			throw new Error(_('Rule %s has an invalid address.').format(rule['.name']));
		if (ports.some(function(port) { return !tomatoQos.validPortList(port); }))
			throw new Error(_('Rule %s has an invalid port or port range.').format(rule['.name']));
		if (ports.length && [ 'tcp', 'udp', 'tcpudp' ].indexOf(protocol) < 0)
			throw new Error(_('Rule %s uses ports with a protocol that has no ports.').format(rule['.name']));
		if (rule.ipp2p && rule.layer7)
			throw new Error(_('Rule %s cannot combine IPP2P and Layer7 selectors.').format(rule['.name']));
		if (!tomatoQos.validDscp(rule.dscp || ''))
			throw new Error(_('Rule %s has an invalid DSCP selector.').format(rule['.name']));
		if ((min && !tomatoQos.integer(min, 0, 1048576)) || (max && !tomatoQos.integer(max, 0, 1048576)) ||
			(min !== '' && max !== '' && min != null && max != null && Number(min) > Number(max)))
			throw new Error(_('Rule %s has an invalid transferred-byte range.').format(rule['.name']));
	});
}

function runtimeNote(rule) {
	let notes = [];
	if (rule.address && tomatoQos.validAddress(rule.address, true) && !tomatoQos.validAddress(rule.address, false))
		notes.push(_('Hostname resolution occurs during rebuild.'));
	if (rule.ipp2p || rule.layer7)
		notes.push(_('DPI compatibility selectors classify IPv4 only.'));
	return notes.join(' ');
}

function mutuallyExclusive(peerName) {
	return function(ev, section_id, value) {
		let peer = this.section.getUIElement(section_id, peerName);
		if (!peer || !peer.node)
			return;

		if (value)
			peer.setValue('');
		peer.node.disabled = !!value;
		peer.node.setAttribute('aria-disabled', value ? 'true' : 'false');
	};
}

function rebuildRules() {
	ui.showModal(_('Re-resolve hostnames and rebuild'), [
		E('p', [ _('Tomato QoS resolves rule hostnames only during a rebuild. This regenerates the classifier and shaping state using current DNS answers.') ]),
		E('div', { class: 'right' }, [
			E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Cancel') ]),
			E('button', { class: 'btn cbi-button cbi-button-apply', click: function(ev) {
				ev.currentTarget.disabled = true;
				return tomatoQos.callRebuild(true).then(function(reply) {
					let error = tomatoQos.validationMessage(reply);
					if (error)
						throw new Error(error);
					ui.hideModal();
					ui.addNotification(null, E('p', [ _('Tomato QoS rebuilt its runtime state.') ]), 'info');
					window.location.reload();
				}).catch(function(error) {
					ev.currentTarget.disabled = false;
					tomatoQos.notifyError(_('Rebuild failed'), error);
				});
			} }, [ _('Rebuild now') ])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			L.resolveDefault(tomatoQos.callCapabilities(), {}),
			L.resolveDefault(tomatoQos.callStatus(), {})
		]);
	},

	render: function(data) {
		let capabilities = data[1] || {};
		let dpi = capabilities.dpi || capabilities;
		let m = new form.Map('tomato-qos', _('Tomato QoS - Classification'),
			_('Rules are evaluated top to bottom. Drag a row by its handle to preserve the exact UCI order used by the classifier.'));
		let s = m.section(form.GridSection, 'rule', _('Ordered classification rules'),
			_('Use the modal editor for all match criteria. Disabled entries retain their position but do not enter the generated ruleset.'));
		let o;

		s.anonymous = true;
		s.addremove = true;
		s.sortable = true;
		s.nodescriptions = true;
		s.addbtntitle = _('Add classification rule');

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';
		o.editable = true;
		o = s.option(form.Value, 'description', _('Description'));
		o.rmempty = false;
		o = s.option(form.ListValue, 'class', _('Class'));
		tomatoQos.classes(uci).forEach(function(section) { o.value(section['.name'], section.name || section['.name']); });
		o.rmempty = false;
		o = s.option(form.ListValue, 'address_type', _('Address match'));
		[ [ 'any', _('Any address') ], [ 'dest', _('Destination address') ], [ 'source', _('Source address') ], [ 'mac', _('Source MAC address') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'any';
		o.modalonly = true;
		o = s.option(form.Value, 'address', _('Address'));
		o.validate = validateRuleAddress;
		o.placeholder = _('Host, CIDR, hostname, or MAC');
		o.modalonly = true;
		o = s.option(form.ListValue, 'protocol', _('Protocol'));
		[ [ 'any', _('Any IP protocol') ], [ 'tcpudp', _('TCP or UDP') ], [ 'tcp', 'TCP' ], [ 'udp', 'UDP' ] ].concat(Array.from({ length: 256 }, function(value, index) { return [ String(index), _('IP protocol %d').format(index) ]; })).forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'tcpudp';
		o.modalonly = true;
		o = s.option(form.ListValue, 'port_direction', _('Port direction'));
		[ [ 'any', _('Any port') ], [ 'dest', _('Destination port') ], [ 'source', _('Source port') ], [ 'either', _('Source or destination port') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'dest';
		o.modalonly = true;
		o = s.option(form.DynamicList, 'port', _('Ports'));
		o.validate = validatePorts;
		o.modalonly = true;
		o = s.option(form.ListValue, 'ipp2p', _('IPP2P selector'));
		o.value('', _('Disabled'));
		tomatoQos.asArray(dpi.ipp2p || dpi.ipp2p_classifiers).forEach(function(item) {
			let value = typeof item == 'object' ? item.id || item.name : item;
			let label = typeof item == 'object' ? item.label || item.name || item.id : item;
			if (value) o.value(value, label);
		});
		o.description = _('DPI classification is IPv4-only. Selecting it excludes Layer7.');
		o.modalonly = true;
		o.onchange = mutuallyExclusive('layer7');
		o = s.option(form.ListValue, 'layer7', _('Layer7 selector'));
		o.value('', _('Disabled'));
		tomatoQos.asArray(dpi.layer7 || dpi.layer7_patterns).forEach(function(item) {
			let value = typeof item == 'object' ? item.id || item.name : item;
			let label = typeof item == 'object' ? item.label || item.name || item.id : item;
			if (value) o.value(value, label);
		});
		o.description = _('DPI classification is IPv4-only. Selecting it excludes IPP2P.');
		o.modalonly = true;
		o.onchange = mutuallyExclusive('ipp2p');
		o = s.option(form.Value, 'dscp', _('DSCP'));
		o.validate = function(section_id, value) { return tomatoQos.validDscp(value) ? true : _('Use a named DSCP value or 0-63.'); };
		o.placeholder = _('BE, EF, or 0-63');
		o.modalonly = true;
		o = s.option(form.Value, 'bytes_min_kib', _('Transferred bytes from (KiB)'));
		o.validate = validateBytes;
		o.modalonly = true;
		o = s.option(form.Value, 'bytes_max_kib', _('Transferred bytes to (KiB)'));
		o.validate = validateBytes;
		o.modalonly = true;
		o = s.option(form.DummyValue, '_runtime', _('Runtime resolution and compatibility'));
		o.cfgvalue = function(section_id) { return runtimeNote(uci.get('tomato-qos', section_id) || {}); };
		o.modalonly = true;

		return m.render().then(function(node) {
			return E('div', { class: 'tomato-qos-shell' }, [
				tomatoQos.statusBanner(data[2]),
				E('div', { class: 'tomato-qos-actions' }, [ E('button', { class: 'btn cbi-button cbi-button-action', click: rebuildRules }, [ _('Re-resolve hostnames and rebuild') ]) ]),
				node
			]);
		});
	},

	handleSaveApply: function(ev, mode) {
		return tomatoQos.applyConfiguration(L.bind(function() {
			return this.handleSave(ev).then(validateRules);
		}, this), mode, 'restart');
	}
});
