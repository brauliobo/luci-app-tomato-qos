'use strict';
'require form';
'require uci';
'require ui';
'require view';
'require tomato-qos.common as tomatoQos';
/* global ui tomatoQos */

tomatoQos.addStylesheet();

function validateKbit(section_id, value) {
	return value == null || value === '' || tomatoQos.integer(value, 1, 999999)
		? true
		: _('Use a rate between 1 and 999999 kbit/s, or leave it empty.');
}

function validateLimit(section_id, value) {
	return tomatoQos.integer(value || '0', 0, 1000000)
		? true
		: _('Use a whole number from 0 to 1000000.');
}

function validateLimiterAddress(section_id, value) {
	return tomatoQos.validAddress(value) || tomatoQos.validRange(value) || tomatoQos.validMac(value)
		? true
		: _('Use an IP address, CIDR, IP range, or MAC address.');
}

function validateRatePair(section, prefix) {
	let rate = section[prefix + '_rate_kbit'];
	let ceil = section[prefix + '_ceil_kbit'];
	if (rate && !tomatoQos.integer(rate, 1, 999999))
		return false;
	if (ceil && !tomatoQos.integer(ceil, 1, 999999))
		return false;
	return !(rate && ceil && Number(ceil) < Number(rate));
}

function validateLimiters() {
	let bridges = uci.sections('tomato-qos', 'limiter_bridge');
	let rules = uci.sections('tomato-qos', 'limiter_rule');
	let seen = {};

	if (bridges.length > 4)
		throw new Error(_('A maximum of four bridge default limiters is allowed.'));

	bridges.concat(rules).forEach(function(section) {
		if (!validateRatePair(section, 'download') || !validateRatePair(section, 'upload'))
			throw new Error(_('Every limiter ceiling must be greater than or equal to its rate.'));
		if (!tomatoQos.integer(section.priority || '3', 1, 7) || !tomatoQos.integer(section.tcp_limit || '0', 0, 65535) || !tomatoQos.integer(section.udp_limit_pps || '0', 0, 1000000))
			throw new Error(_('Limiter priority and connection limits are outside their allowed range.'));
	});

	rules.forEach(function(rule) {
		let address = String(rule.address || '').trim().toLowerCase();
		let type = rule.address_type || 'ip';
		let valid = type == 'mac' ? tomatoQos.validMac(address) : type == 'range' ? tomatoQos.validRange(address) : tomatoQos.validAddress(address);
		if (!valid)
			throw new Error(_('Limiter rule %s has an invalid %s address.').format(rule['.name'], type));
		if (seen[address])
			throw new Error(_('Duplicate limiter address: %s.').format(rule.address));
		seen[address] = true;
	});
}

function switchToLimiter() {
	ui.showModal(_('Switch to bandwidth limiter'), [
		E('p', [ _('The bandwidth limiter owns a competing HTB root qdisc. Switching stops main Tomato QoS shaping before limiter shaping starts.') ]),
		E('p', { class: 'tomato-qos-switch-warning' }, [ _('Save and apply limiter settings first. This action is explicit so the two data-plane modes are never represented as concurrent.') ]),
		E('div', { class: 'right' }, [
			E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Cancel') ]),
			E('button', { class: 'btn cbi-button cbi-button-apply', click: function(ev) {
				ev.currentTarget.disabled = true;
				return tomatoQos.callControl('switch_limiter').then(function(reply) {
					let error = tomatoQos.validationMessage(reply);
					if (error)
						throw new Error(error);
					ui.hideModal();
					ui.addNotification(null, E('p', [ _('Bandwidth limiter is now the exclusive shaping owner.') ]), 'info');
					window.location.reload();
				}).catch(function(error) {
					ev.currentTarget.disabled = false;
					tomatoQos.notifyError(_('Mode switch failed'), error);
				});
			} }, [ _('Switch to limiter') ])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			uci.load('dhcp'),
			L.resolveDefault(tomatoQos.callStatus(), {})
		]);
	},

	render: function(data) {
		let status = data[2] || {};
		let m = new form.Map('tomato-qos', _('Tomato QoS - Bandwidth Limiter'),
			_('The limiter is an exclusive shaping mode. It cannot safely share WAN root qdiscs with main QoS.'));
		let main = m.section(form.NamedSection, 'limiter', 'limiter', _('Limiter mode'));
		let bridges = m.section(form.GridSection, 'limiter_bridge', _('Bridge defaults'),
			_('Default limits apply to hosts not matched by a host rule. Configure up to four LAN bridge devices.'));
		let rules = m.section(form.GridSection, 'limiter_rule', _('Ordered host rules'),
			_('Rules support one host, a range, or a MAC address. UDP rates are enforced with an explicit drop for excess packets.'));
		let o;

		main.anonymous = false;
		bridges.anonymous = true;
		bridges.addremove = true;
		bridges.nodescriptions = true;
		rules.anonymous = true;
		rules.addremove = true;
		rules.sortable = true;
		rules.nodescriptions = true;
		rules.addbtntitle = _('Add host limiter rule');

		o = main.option(form.Flag, 'enabled', _('Enable bandwidth limiter'));
		o.default = '0';
		o = main.option(form.ListValue, 'mode', _('Shaping mode'));
		o.value('exclusive', _('Exclusive limiter ownership'));
		o.default = 'exclusive';
		o.rmempty = false;
		o.description = _('Main QoS and the limiter must never own the same qdisc topology.');

		o = bridges.option(form.Value, 'device', _('Bridge device'));
		o.placeholder = 'br-lan';
		o.rmempty = false;
		o = bridges.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';
		o.editable = true;

		o = rules.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';
		o.editable = true;
		o = rules.option(form.ListValue, 'address_type', _('Address type'));
		[ [ 'ip', _('IP host or CIDR') ], [ 'range', _('IP range') ], [ 'mac', _('MAC address') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'ip';
		o.modalonly = true;
		o = rules.option(form.Value, 'address', _('Address'));
		o.validate = validateLimiterAddress;
		o.placeholder = _('192.168.1.10, 192.168.1.10-192.168.1.20, or MAC');
		o.rmempty = false;
		o = rules.option(form.ListValue, '_lease', _('DHCP reservation prefill'));
		o.value('', _('Manual address'));
		uci.sections('dhcp', 'host').map(function(host) {
			return host.ip ? [ host.ip, [ host.name, host.ip, host.mac ].filter(Boolean).join(' - ') ] : null;
		}).filter(Boolean).forEach(function(entry) { o.value(entry[0], entry[1]); });
		o.modalonly = true;
		o.onchange = function(ev, section_id, value) {
			let address = this.section.getUIElement(section_id, 'address');
			if (value && address) {
				address.setValue(value);
				address.triggerValidation();
			}
		};

		[ bridges, rules ].forEach(function(section) {
			[ [ 'download_rate_kbit', _('Download rate (kbit/s)') ], [ 'download_ceil_kbit', _('Download ceiling (kbit/s)') ], [ 'upload_rate_kbit', _('Upload rate (kbit/s)') ], [ 'upload_ceil_kbit', _('Upload ceiling (kbit/s)') ] ].forEach(function(spec) {
				o = section.option(form.Value, spec[0], spec[1]);
				o.validate = validateKbit;
				o.modalonly = section == rules;
			});
			o = section.option(form.ListValue, 'priority', _('Priority'));
			[ [ '1', _('Highest') ], [ '2', _('Higher') ], [ '3', _('High') ], [ '4', _('Normal') ], [ '5', _('Low') ], [ '6', _('Lower') ], [ '7', _('Lowest') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
			o.default = '3';
			o.modalonly = section == rules;
			o = section.option(form.Value, 'tcp_limit', _('TCP concurrent connections'));
			o.validate = validateLimit;
			o.default = '0';
			o.modalonly = section == rules;
			o = section.option(form.Value, 'udp_limit_pps', _('UDP packets per second'));
			o.validate = validateLimit;
			o.default = '0';
			o.modalonly = section == rules;
		});

		return m.render().then(function(node) {
			let owner = status.service_mode || _('unknown');
			return E('div', { class: 'tomato-qos-shell' }, [
				tomatoQos.statusBanner(status),
				E('div', { class: 'tomato-qos-switch-warning' }, [
					E('strong', [ _('Current shaping owner: %s').format(owner) ]),
					E('p', [ _('Changing modes stops the current owner first. It does not imply that main QoS and the limiter can run together.') ]),
					E('button', { class: 'btn cbi-button cbi-button-action', disabled: owner == 'limiter' ? 'disabled' : null, click: switchToLimiter }, [ _('Switch to bandwidth limiter') ])
				]),
				node
			]);
		});
	},

	handleSaveApply: function(ev, mode) {
		return tomatoQos.applyConfiguration(L.bind(function() {
			return this.handleSave(ev).then(validateLimiters);
		}, this), mode, 'restart');
	}
});
