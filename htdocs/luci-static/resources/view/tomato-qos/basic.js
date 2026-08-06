'use strict';
'require form';
'require uci';
'require ui';
'require view';
'require tomato-qos.common as tomatoQos';
/* global ui tomatoQos */

tomatoQos.addStylesheet();

const CAKE_PROFILES = [ 'cake_layered', 'cake_besteffort' ];
const LEAF_PROFILES = [ 'tomato_htb', 'htb_diffserv3', 'htb_single', 'tbf_single' ];
const CAKE_RTT_PRESETS = [ 'datacentre', 'lan', 'metro', 'regional', 'internet', 'oceanic', 'satellite', 'interplanetary' ];
const CLASS_TIN_DEFAULTS = {
	'cake_tin_3': [ '3', '3', '3', '2', '2', '2', '1', '1', '1', '2' ],
	'cake_tin_4': [ '4', '4', '3', '3', '2', '2', '1', '1', '1', '2' ],
	'cake_tin_8': [ '8', '7', '7', '6', '5', '4', '3', '2', '1', '5' ]
};

function dependsOnProfiles(option, profiles) {
	profiles.forEach(function(profile) { option.depends('profile', profile); });
}

function validateCapacity(section_id, value) {
	return tomatoQos.integer(value, 0, 999999)
		? true
		: _('Use 0 to disable this direction or a capacity up to 999999 kbit/s.');
}

function validatePercentRate(section_id, value) {
	return tomatoQos.integer(value, 1, 100)
		? true
		: _('Use a rate between 1 and 100 percent.');
}

function validatePercentCeil(section_id, value) {
	return tomatoQos.integer(value, 0, 100)
		? true
		: _('Use 0 for unlimited or a ceiling between 1 and 100 percent.');
}

function validateClassName(section_id, value) {
	return tomatoQos.validClassName(value)
		? true
		: _('Use one to ten ASCII non-space characters.');
}

function validateMarkMask(section_id, value) {
	return /^0x[0-9a-f]{1,8}$/i.test(value || '')
		? true
		: _('Use a one- to eight-digit hexadecimal mask such as 0x000000ff.');
}

function validateOptionalMarkMask(section_id, value) {
	let normalized = String(value == null ? '' : value).trim();
	return normalized === '' || (/^0x[0-9a-f]{1,8}$/i.test(normalized) && parseInt(normalized, 16) > 0)
		? true
		: _('Leave empty or use a nonzero one- to eight-digit hexadecimal mask such as 0x000000ff.');
}

function validateDuration(section_id, value) {
	return value === '' || value == null || value == 'default' || CAKE_RTT_PRESETS.indexOf(value) >= 0 ||
		/^(?:\d+(?:\.\d+)?)(?:us|ms|s)$/.test(value)
		? true
		: _('Use a duration such as 100us, 5ms, or 1s.');
}

function validateOptionalOverhead(section_id, value) {
	return value === '' || value == null || (/^-?\d+$/.test(String(value)) && Number(value) >= -64 && Number(value) <= 256)
		? true
		: _('Leave empty for the preset or use an effective overhead from -64 through 256 bytes.');
}

function validateTcSize(section_id, value) {
	let normalized = String(value == null ? '' : value).trim();
	return normalized === '' || /^\d+(?:[kmgt](?:i?b))?$/i.test(normalized)
		? true
		: _('Use bytes or a safe size such as 32MB or 32MiB.');
}

function validateBasicConfiguration() {
	let interfaces = uci.sections('tomato-qos', 'interface');
	let classes = tomatoQos.classes(uci);
	let names = {};

	if (interfaces.length < 1 || interfaces.length > 4)
		throw new Error(_('Configure between one and four WAN interfaces.'));
	if (classes.length != 10)
		throw new Error(_('Tomato QoS requires exactly ten class sections.'));

	interfaces.forEach(function(section) {
		if (!section.network)
			throw new Error(_('Every WAN entry needs a network interface.'));
		if (names[section.network])
			throw new Error(_('A network can be selected only once.'));
		names[section.network] = true;
		if (!tomatoQos.integer(section.upload_kbit, 0, 999999) || !tomatoQos.integer(section.download_kbit, 0, 999999))
			throw new Error(_('WAN upload and download limits must be 0 through 999999 kbit/s.'));
		if (section.enabled !== '0' && Number(section.upload_kbit) == 0 && Number(section.download_kbit) == 0)
			throw new Error(_('An enabled WAN must have a nonzero upload or download rate.'));
		if (CAKE_PROFILES.indexOf(section.profile || 'tomato_htb') >= 0 && section.use_mq == '1' && section.ingress_cake_autorate == '1')
			throw new Error(_('CAKE ingress autorate cannot be combined with CAKE-MQ.'));
	});
	[ 'qos_mark_mask', 'dpi_state_mask', 'rule_mark_mask' ].forEach(function(option) {
		if (validateMarkMask(null, uci.get('tomato-qos', 'main', option)) !== true)
			throw new Error(_('Firewall mark masks must be hexadecimal values no wider than 32 bits.'));
	});

	classes.forEach(function(section) {
		let ur = section.upload_rate_pct;
		let uc = section.upload_ceil_pct;
		let dr = section.download_rate_pct;
		let dc = section.download_ceil_pct;
		if (!tomatoQos.validClassName(section.name))
			throw new Error(_('All class names must be one to ten ASCII non-space characters.'));
		if (!tomatoQos.integer(ur, 1, 100) || !tomatoQos.integer(dr, 1, 100) ||
			!tomatoQos.integer(uc, 0, 100) || !tomatoQos.integer(dc, 0, 100))
			throw new Error(_('Class percentages must be in their allowed ranges.'));
		if ((Number(uc) && Number(uc) < Number(ur)) || (Number(dc) && Number(dc) < Number(dr)))
			throw new Error(_('A nonzero class ceiling must be greater than or equal to its rate.'));
	});
}

function migrationItems(preview) {
	let items = (preview || {}).mappings || (preview || {}).interfaces || (preview || {}).preview || [];
	if (Array.isArray(items))
		return items;
	if (items && typeof items == 'object')
		return Object.keys(items).map(function(key) { return { source: key, mapping: items[key] }; });
	return items == null || items === '' ? [] : [ items ];
}

function migrationValue(value) {
	if (value == null || value === '')
		return _('Unavailable');
	if (typeof value == 'object')
		return JSON.stringify(value);
	return String(value);
}

function migrationMessages(values, className) {
	let messages = tomatoQos.asArray(values);
	return messages.length ? E('ul', { class: className }, messages.map(function(value) {
		return E('li', [ tomatoQos.message(value) ]);
	})) : '';
}

function showSqmPreview() {
	ui.showModal(_('Preview SQM migration'), [ E('p', [ _('Reading SQM configuration...') ]) ]);
	return tomatoQos.callSqmPreview().then(function(preview) {
		let mappings = migrationItems(preview);
		let errors = tomatoQos.asArray((preview || {}).errors);
		let warnings = tomatoQos.asArray((preview || {}).warnings);
		let unsupported = tomatoQos.asArray((preview || {}).unsupported_options);
		if (((preview || {}).ok === false || (preview || {}).valid === false) && !errors.length)
			errors.push((preview || {}).error || _('SQM preview failed backend validation.'));
		let confirm = E('input', { type: 'checkbox', disabled: (preview || {}).safe !== true || errors.length || unsupported.length || !mappings.length ? 'disabled' : null });
		let importButton = E('button', { class: 'btn cbi-button cbi-button-apply', disabled: 'disabled' }, [ _('Import previewed settings') ]);

		confirm.addEventListener('change', function() { importButton.disabled = !confirm.checked; });
		importButton.addEventListener('click', function() {
			if (!confirm.checked)
				return;
			confirm.disabled = true;
			importButton.disabled = true;
			return tomatoQos.callSqmImport(true).then(function(reply) {
				let error = tomatoQos.validationMessage(reply);
				if (error)
					throw new Error(error);
				ui.hideModal();
				ui.addNotification(null, E('p', [ _('SQM settings were imported with Tomato QoS disabled. Reloading the configuration view.') ]), 'info');
				window.location.reload();
			}).catch(function(error) {
				confirm.disabled = false;
				importButton.disabled = !confirm.checked;
				tomatoQos.notifyError(_('SQM import failed'), error);
			});
		});

		ui.showModal(_('Preview SQM migration'), [
			E('div', { class: 'tomato-qos-switch-warning' }, [
				E('strong', [ _('Safe migration boundary') ]),
				E('p', [ _('The import writes Tomato QoS settings with Tomato QoS disabled. It does not stop, disable, remove, or otherwise modify SQM.') ])
			]),
			errors.length ? E('h4', [ _('Errors') ]) : '',
			migrationMessages(errors, 'tomato-qos-error'),
			warnings.length ? E('h4', [ _('Warnings') ]) : '',
			migrationMessages(warnings, 'tomato-qos-note'),
			unsupported.length ? E('h4', [ _('Unsupported options') ]) : '',
			migrationMessages(unsupported, 'tomato-qos-error'),
			E('h4', [ _('Proposed mappings') ]),
			mappings.length ? E('div', { class: 'tomato-qos-table-wrap' }, [
				E('table', { class: 'tomato-qos-table' }, [
					E('thead', [ E('tr', [ E('th', [ _('#') ]), E('th', [ _('SQM to Tomato QoS mapping') ]) ]) ]),
					E('tbody', mappings.map(function(mapping, index) {
						let values = mapping && typeof mapping == 'object'
							? Object.keys(mapping).map(function(key) { return E('div', [ E('strong', [ key + ': ' ]), migrationValue(mapping[key]) ]); })
							: [ migrationValue(mapping) ];
						return E('tr', [ E('td', { 'data-label': _('#') }, [ String(index + 1) ]), E('td', { 'data-label': _('Mapping') }, values) ]);
					}))
				])
			]) : E('p', { class: 'tomato-qos-note' }, [ _('No importable SQM mappings were found.') ]),
			E('label', { class: 'tomato-qos-confirm' }, [ confirm, E('span', [ _('I reviewed this preview and explicitly authorize writing the disabled Tomato QoS configuration.') ]) ]),
			E('div', { class: 'right' }, [
				E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Cancel') ]),
				importButton
			])
		]);
	}).catch(function(error) {
		ui.showModal(_('SQM preview failed'), [
			E('p', { class: 'tomato-qos-error' }, [ tomatoQos.message(error) ]),
			E('div', { class: 'right' }, [ E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Close') ]) ])
		]);
	});
}

function capacitySummary(section_id) {
	let section = uci.get('tomato-qos', section_id) || {};
	let interfaces = uci.sections('tomato-qos', 'interface').filter(function(wan) { return wan.enabled !== '0'; });
	let up = interfaces.reduce(function(total, wan) { return total + tomatoQos.number(wan.upload_kbit); }, 0);
	let down = interfaces.reduce(function(total, wan) { return total + tomatoQos.number(wan.download_kbit); }, 0);
	let uplimit = Number(section.upload_ceil_pct) ? Math.round(up * Number(section.upload_ceil_pct) / 100) : null;
	let downlimit = Number(section.download_ceil_pct) ? Math.round(down * Number(section.download_ceil_pct) / 100) : null;

	return _('Upload %s%s; download %s%s').format(
		Math.round(up * tomatoQos.number(section.upload_rate_pct) / 100), uplimit == null ? _(' kbit/s to unlimited') : _('-%s kbit/s').format(uplimit),
		Math.round(down * tomatoQos.number(section.download_rate_pct) / 100), downlimit == null ? _(' kbit/s to unlimited') : _('-%s kbit/s').format(downlimit));
}

function switchToQos() {
	ui.showModal(_('Switch to main QoS'), [
		E('p', [ _('Main QoS and the bandwidth limiter use incompatible root qdisc topologies. Switching stops limiter shaping before main QoS starts.') ]),
		E('div', { class: 'right' }, [
			E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Cancel') ]),
			E('button', { class: 'btn cbi-button cbi-button-apply', click: function(ev) {
				ev.currentTarget.disabled = true;
				return tomatoQos.callControl('switch_qos').then(function(reply) {
					let error = tomatoQos.validationMessage(reply);
					if (error)
						throw new Error(error);
					ui.hideModal();
					ui.addNotification(null, E('p', [ _('Main Tomato QoS is now the exclusive shaping owner.') ]), 'info');
					window.location.reload();
				}).catch(function(error) {
					ev.currentTarget.disabled = false;
					tomatoQos.notifyError(_('Mode switch failed'), error);
				});
			} }, [ _('Switch to main QoS') ])
		])
	]);
}

function disableFlowOffload() {
	ui.showModal(_('Disable flow offload'), [
		E('p', [ _('Software and hardware flow offload bypass classification and shaping. Disable both firewall settings before starting Tomato QoS.') ]),
		E('p', { class: 'tomato-qos-switch-warning' }, [ _('This changes the firewall defaults immediately and reloads fw4.') ]),
		E('div', { class: 'right' }, [
			E('button', { class: 'btn cbi-button cbi-button-neutral', click: ui.hideModal }, [ _('Cancel') ]),
			E('button', { class: 'btn cbi-button cbi-button-apply', click: function(ev) {
				ev.currentTarget.disabled = true;
				return tomatoQos.callControl('disable_flow_offload', true).then(function(reply) {
					let error = tomatoQos.validationMessage(reply);
					if (error)
						throw new Error(error);
					ui.hideModal();
					ui.addNotification(null, E('p', [ _('Firewall flow offload is disabled.') ]), 'info');
					window.location.reload();
				}).catch(function(error) {
					ev.currentTarget.disabled = false;
					tomatoQos.notifyError(_('Unable to disable flow offload'), error);
				});
			} }, [ _('Disable flow offload') ])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('tomato-qos'),
			uci.load('network'),
			L.resolveDefault(tomatoQos.callStatus(), {})
		]);
	},

	render: function(data) {
		let m = new form.Map('tomato-qos', _('Tomato QoS - Basic Settings'),
			_('Traffic classes are shaped on every selected WAN. Save and apply validates the complete configuration before Tomato QoS is restarted.'));
		let main = m.section(form.NamedSection, 'main', 'global', _('QoS service'));
		let wan = m.section(form.GridSection, 'interface', _('Selected WANs'),
			_('Select one to four unique OpenWrt WAN interfaces. Capacity values are the usable shaped rates, not line-rate estimates.'));
		let classes = m.section(form.GridSection, 'class', _('Ten traffic classes'),
			_('Class names and rates remain visible in the table. Open a class to map it into CAKE priority tins. A ceiling of 0 means unlimited.'));
		let o;

		main.anonymous = false;
		wan.anonymous = true;
		wan.addremove = true;
		wan.sortable = false;
		wan.nodescriptions = true;
		classes.anonymous = true;
		classes.addremove = false;
		classes.nodescriptions = true;
		wan.tab('general', _('Queue profile'));
		wan.tab('ingress', _('Ingress'));
		wan.tab('egress', _('Egress'));
		wan.tab('linklayer', _('Link layer'));
		wan.tab('htb', _('HTB tuning'));
		classes.tab('rates', _('Class rates'));
		classes.tab('cake', _('CAKE tin mapping'));
		classes.sectiontitle = function(section_id) {
			return uci.get('tomato-qos', section_id, 'name') || section_id;
		};

		o = main.option(form.Flag, 'enabled', _('Enable QoS'));
		o.default = '0';
		o = main.option(form.ListValue, 'default_class', _('Default class'));
		tomatoQos.classes(uci).forEach(function(section) { o.value(section['.name'], section.name || section['.name']); });
		o.rmempty = false;
		o = main.option(form.Flag, 'reset_connections', _('Reset classified flows after a change'));
		o.default = '1';
		o = main.option(form.Button, '_sqm_migration', _('Migrate from SQM'));
		o.inputtitle = _('Preview SQM migration');
		o.inputstyle = 'action';
		o.onclick = showSqmPreview;
		o.description = _('Preview every mapping and warning before explicitly importing. Import never starts Tomato QoS and never stops or removes SQM.');

		[ [ 'prioritize_ack', _('Prioritize TCP ACK packets'), '0' ],
		  [ 'prioritize_syn', _('Prioritize TCP SYN packets'), '1' ],
		  [ 'prioritize_fin', _('Prioritize TCP FIN packets'), '1' ],
		  [ 'prioritize_rst', _('Prioritize TCP RST packets'), '1' ],
		  [ 'prioritize_icmp', _('Prioritize ICMP packets'), '1' ],
		  [ 'bypass_udp_ingress', _('Bypass ingress QoS for UDP'), '0' ] ].forEach(function(spec) {
			o = main.option(form.Flag, spec[0], spec[1]);
			o.default = spec[2];
		});

		o = main.option(form.Flag, 'vegas_enabled', _('Enable TCP Vegas settings'));
		o.default = '0';
		[ [ 'vegas_alpha', _('Vegas alpha'), '2' ], [ 'vegas_beta', _('Vegas beta'), '6' ], [ 'vegas_gamma', _('Vegas gamma'), '2' ] ].forEach(function(spec) {
			o = main.option(form.Value, spec[0], spec[1]);
			o.datatype = 'range(0,65535)';
			o.default = spec[2];
			o.depends('vegas_enabled', '1');
		});
		[ [ 'qos_mark_mask', _('QoS class mark mask'), '0x000000ff' ],
		  [ 'dpi_state_mask', _('DPI state mark mask'), '0x0000c000' ],
		  [ 'rule_mark_mask', _('Rule number mark mask'), '0xff000000' ] ].forEach(function(spec) {
			o = main.option(form.Value, spec[0], spec[1]);
			o.default = spec[2];
			o.validate = validateMarkMask;
			o.rmempty = false;
			o.description = _('Must not overlap marks owned by mwan4 or PBR; backend validation checks the effective allocation.');
		});

		o = wan.taboption('general', form.Flag, 'enabled', _('Enabled'));
		o.default = '1';
		o.editable = true;
		o = wan.taboption('general', form.ListValue, 'network', _('Network interface'));
		uci.sections('network', 'interface').forEach(function(section) { o.value(section['.name']); });
		o.rmempty = false;
		o = wan.taboption('general', form.ListValue, 'profile', _('Queue profile'));
		o.value('tomato_htb', _('Tomato HTB (ten classes)'));
		o.value('cake_layered', _('Layered CAKE'));
		o.value('cake_besteffort', _('CAKE best effort'));
		o.value('htb_diffserv3', _('HTB Diffserv 3'));
		o.value('htb_single', _('HTB single class'));
		o.value('tbf_single', _('TBF single queue'));
		o.default = 'tomato_htb';
		o.rmempty = false;
		o.description = _('CAKE profiles derive their queue behavior per direction. By default CAKE performs NAT-aware fairness, washes inbound DSCP only, and leaves CAKE ingress mode disabled for exact legacy SQM parity.');
		o = wan.taboption('general', form.Value, 'upload_kbit', _('Upload rate (kbit/s)'));
		o.validate = validateCapacity;
		o.rmempty = false;
		o.description = _('Set 0 to disable egress shaping while retaining this WAN configuration.');
		o = wan.taboption('general', form.Value, 'download_kbit', _('Download rate (kbit/s)'));
		o.validate = validateCapacity;
		o.rmempty = false;
		o.description = _('Set 0 to disable ingress shaping while retaining this WAN configuration.');
		o = wan.taboption('general', form.ListValue, 'classification_mode', _('Classification source'));
		o.value('dscp', _('DSCP only'));
		o.value('tomato', _('Tomato override'));
		o.value('hybrid', _('Hybrid'));
		o.default = 'dscp';
		o.rmempty = false;
		o.modalonly = true;
		o.description = _('DSCP only is the CAKE/SQM parity default and trusts packet DSCP. Tomato override uses Tomato class rules instead of DSCP. Hybrid applies an explicit Tomato class when present and otherwise falls back to DSCP.');
		o = wan.taboption('general', form.ListValue, 'leaf_qdisc', _('Leaf AQM'));
		[ [ 'fq_codel', _('FQ-CoDel') ], [ 'codel', _('CoDel') ], [ 'pie', _('PIE') ], [ 'sfq', _('SFQ') ], [ 'pfifo', _('PFIFO') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'fq_codel';
		o.rmempty = false;
		o.modalonly = true;
		dependsOnProfiles(o, LEAF_PROFILES);
		o = wan.taboption('general', form.Flag, 'use_mq', _('Use CAKE-MQ'));
		o.default = '0';
		o.modalonly = true;
		o.description = _('CAKE-MQ scales across hardware transmit queues and CPUs, but fairness and tin priority are enforced independently per queue rather than globally. Use regular CAKE when exact flow and host fairness matters.');
		dependsOnProfiles(o, CAKE_PROFILES);
		o = wan.taboption('general', form.ListValue, 'ifb', _('Ingress IFB device'));
		o.value('', _('Automatic'));
		[ 0, 1, 2, 3 ].forEach(function(index) { o.value('ifb-tomatoqos' + index); });
		o.modalonly = true;
		o.description = _('Automatic allocation is recommended. Select a fixed Tomato QoS IFB only when coordinating multiple WAN entries.');

		function addDirectionOptions(direction, tab, title) {
			let prefix = direction + '_';

			o = wan.taboption(tab, form.ListValue, prefix + 'ecn', _('%s ECN').format(title));
			o.value('', _('Queue default'));
			o.value('ecn', _('Enable ECN'));
			o.value('noecn', _('Disable ECN'));
			o.modalonly = true;
			dependsOnProfiles(o, LEAF_PROFILES);
			o = wan.taboption(tab, form.Value, prefix + 'limit', _('%s queue limit (packets)').format(title));
			o.datatype = 'uinteger';
			o.placeholder = _('Queue default');
			o.modalonly = true;
			dependsOnProfiles(o, LEAF_PROFILES);
			o = wan.taboption(tab, form.Value, prefix + 'target', _('%s latency target').format(title));
			o.validate = validateDuration;
			o.placeholder = '5ms';
			o.modalonly = true;
			dependsOnProfiles(o, LEAF_PROFILES);

			o = wan.taboption(tab, form.ListValue, prefix + 'cake_priority', _('%s CAKE priority tins').format(title));
			o.value('', _('Profile default'));
			o.value('besteffort', _('Best effort (one tin)'));
			o.value('diffserv3', _('Diffserv 3'));
			o.value('diffserv4', _('Diffserv 4'));
			o.value('diffserv8', _('Diffserv 8'));
			o.value('precedence', _('Legacy precedence'));
			o.modalonly = true;
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.ListValue, prefix + 'cake_isolation', _('%s CAKE fairness').format(title));
			o.value('', _('Profile default'));
			[ 'triple-isolate', 'dual-srchost', 'dual-dsthost', 'flowblind', 'srchost', 'dsthost', 'hosts', 'flows' ].forEach(function(value) { o.value(value); });
			o.modalonly = true;
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Flag, prefix + 'cake_nat', _('%s NAT lookup').format(title));
			o.default = '1';
			o.rmempty = false;
			o.modalonly = true;
			o.description = _('CAKE profiles enable NAT lookup by default. It resolves pre-NAT hosts before host isolation to improve fairness behind this router, but has no practical effect for flow-only isolation or NAT performed elsewhere.');
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Flag, prefix + 'cake_wash', _('%s DSCP wash').format(title));
			o.default = direction == 'ingress' ? '1' : '0';
			o.rmempty = false;
			o.modalonly = true;
			o.description = direction == 'ingress'
				? _('CAKE profiles enable ingress wash by default. After tin selection it clears untrusted inbound DSCP while retaining ECN bits, preventing external markings from propagating into the LAN.')
				: _('CAKE profiles leave egress wash disabled by default. Enabling it clears DSCP after tin selection while retaining ECN bits before traffic leaves this QoS domain.');
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.ListValue, prefix + 'cake_ack_filter', _('%s ACK filtering').format(title));
			o.value('none', _('Disabled'));
			o.value('normal', _('Enabled'));
			o.value('aggressive', _('Aggressive'));
			o.default = 'none';
			o.rmempty = false;
			o.modalonly = true;
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Flag, prefix + 'cake_split_gso', _('%s split GSO packets').format(title));
			o.default = '1';
			o.modalonly = true;
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Value, prefix + 'cake_rtt', _('%s CAKE RTT').format(title));
			CAKE_RTT_PRESETS.forEach(function(value) { o.value(value); });
			o.validate = validateDuration;
			o.placeholder = _('Profile default');
			o.modalonly = true;
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Value, prefix + 'cake_memlimit', _('%s CAKE memory limit').format(title));
			o.validate = validateTcSize;
			o.placeholder = _('Automatic');
			o.modalonly = true;
			o.description = _('Enter bytes or use a kB, KiB, MB, MiB, GB, or GiB suffix.');
			dependsOnProfiles(o, CAKE_PROFILES);
			o = wan.taboption(tab, form.Value, prefix + 'cake_fwmark', _('%s CAKE fwmark mask').format(title));
			o.validate = validateOptionalMarkMask;
			o.placeholder = _('Disabled');
			o.modalonly = true;
			o.description = _('Enter a validated nonzero external firewall-mark mask to override CAKE tin selection. It must be disjoint from Tomato QoS, PBR, and mwan4 masks; this is not Tomato QoS\'s own class mask.');
			dependsOnProfiles(o, CAKE_PROFILES);
		}

		addDirectionOptions('ingress', 'ingress', _('Ingress'));
		o = wan.taboption('ingress', form.Flag, 'ingress_cake_autorate', _('CAKE ingress autorate'));
		o.default = '0';
		o.modalonly = true;
		o.description = _('Estimate a variable ingress capacity, typically for cellular links. Autorate cannot be combined with CAKE-MQ; the configured download rate is used as the initial estimate when nonzero.');
		dependsOnProfiles(o, CAKE_PROFILES);
		o = wan.taboption('ingress', form.Flag, 'ingress_cake_ingress_mode', _('CAKE ingress mode'));
		o.default = '0';
		o.rmempty = false;
		o.modalonly = true;
		o.description = _('Count dropped ingress packets as already-transferred traffic and adjust CAKE AQM for ingress shaping. Leave disabled for legacy SQM parity.');
		dependsOnProfiles(o, CAKE_PROFILES);
		addDirectionOptions('egress', 'egress', _('Egress'));

		o = wan.taboption('linklayer', form.ListValue, 'linklayer', _('Link-layer preset'));
		[ [ 'raw', _('Raw (no compensation)') ], [ 'conservative', _('Conservative ATM failsafe') ],
		  [ 'ethernet', _('Ethernet') ], [ 'ether-vlan', _('Ethernet with VLAN') ], [ 'docsis', _('DOCSIS') ],
		  [ 'atm', _('ATM framing') ], [ 'ptm', _('PTM framing') ], [ 'pppoa-vcmux', _('PPPoA VC-MUX') ],
		  [ 'pppoa-llc', _('PPPoA LLC') ], [ 'pppoe-vcmux', _('PPPoE VC-MUX') ], [ 'pppoe-llcsnap', _('PPPoE LLC/SNAP') ],
		  [ 'pppoe-ptm', _('PPPoE over PTM') ], [ 'bridged-vcmux', _('Bridged VC-MUX') ],
		  [ 'bridged-llcsnap', _('Bridged LLC/SNAP') ], [ 'bridged-ptm', _('Bridged over PTM') ],
		  [ 'ipoa-vcmux', _('IPoA VC-MUX') ], [ 'ipoa-llcsnap', _('IPoA LLC/SNAP') ] ].forEach(function(spec) { o.value(spec[0], spec[1]); });
		o.default = 'raw';
		o.rmempty = false;
		o.modalonly = true;
		o.description = _('Choose the encapsulation seen at the bottleneck. Leave effective overhead and minimum packet size empty to use this preset\'s values.');
		o = wan.taboption('linklayer', form.Value, 'overhead', _('Effective overhead (bytes)'));
		o.validate = validateOptionalOverhead;
		o.placeholder = _('Preset value');
		o.modalonly = true;
		o = wan.taboption('linklayer', form.Value, 'mpu', _('Minimum packet unit (bytes)'));
		o.datatype = 'range(0,256)';
		o.placeholder = _('Preset value');
		o.modalonly = true;
		o = wan.taboption('linklayer', form.ListValue, 'adaptation', _('Adaptation mechanism'));
		o.value('default', _('Profile default'));
		o.value('cake', _('CAKE native compensation'));
		o.value('tc_stab', _('tc size table'));
		o.value('htb_private', _('HTB private compensation'));
		o.default = 'default';
		o.rmempty = false;
		o.modalonly = true;
		o = wan.taboption('linklayer', form.Value, 'tc_mtu', _('tc size-table MTU'));
		o.datatype = 'range(64,65535)';
		o.placeholder = '2047';
		o.modalonly = true;
		o.depends('adaptation', 'tc_stab');
		o.depends('adaptation', 'htb_private');
		o = wan.taboption('linklayer', form.Value, 'tc_tsize', _('tc size-table entries'));
		o.datatype = 'range(16,65535)';
		o.placeholder = '128';
		o.modalonly = true;
		o.depends('adaptation', 'tc_stab');
		o.depends('adaptation', 'htb_private');

		[ [ 'ingress_burst_us', _('Ingress burst window (us)') ], [ 'ingress_quantum_us', _('Ingress quantum window (us)') ],
		  [ 'egress_burst_us', _('Egress burst window (us)') ], [ 'egress_quantum_us', _('Egress quantum window (us)') ] ].forEach(function(spec) {
			o = wan.taboption('htb', form.Value, spec[0], spec[1]);
			o.datatype = 'range(0,1000000)';
			o.placeholder = _('Profile default');
			o.modalonly = true;
			dependsOnProfiles(o, LEAF_PROFILES);
		});

		o = classes.taboption('rates', form.Value, 'name', _('Class name'));
		o.validate = validateClassName;
		o.rmempty = false;
		o = classes.taboption('rates', form.Value, 'upload_rate_pct', _('Upload rate %'));
		o.validate = validatePercentRate;
		o.rmempty = false;
		o = classes.taboption('rates', form.Value, 'upload_ceil_pct', _('Upload ceiling %'));
		o.validate = validatePercentCeil;
		o.rmempty = false;
		o = classes.taboption('rates', form.Value, 'download_rate_pct', _('Download rate %'));
		o.validate = validatePercentRate;
		o.rmempty = false;
		o = classes.taboption('rates', form.Value, 'download_ceil_pct', _('Download ceiling %'));
		o.validate = validatePercentCeil;
		o.rmempty = false;
		o = classes.option(form.DummyValue, '_computed', _('Computed capacity'));
		o.cfgvalue = capacitySummary;
		[ [ 'cake_tin_3', _('Diffserv 3 tin'), [ _('Bulk (lowest)'), _('Best Effort'), _('Voice (highest)') ] ],
		  [ 'cake_tin_4', _('Diffserv 4 tin'), [ _('Bulk (lowest)'), _('Best Effort'), _('Video'), _('Voice (highest)') ] ],
		  [ 'cake_tin_8', _('Diffserv 8 tin'), [ _('Bulk (lowest)'), _('Best Effort'), _('Priority 3'), _('Priority 4'), _('Priority 5'), _('Priority 6'), _('Priority 7'), _('Voice (highest)') ] ] ].forEach(function(spec) {
			o = classes.taboption('cake', form.ListValue, spec[0], spec[1]);
			for (let index = 1; index <= Number(spec[0].slice(-1)); index++)
				o.value(String(index), _('Tin %s: %s').format(index, spec[2][index - 1]));
			o.cfgvalue = function(section_id) {
				let configured = uci.get('tomato-qos', section_id, spec[0]);
				let index = tomatoQos.classes(uci).findIndex(function(section) { return section['.name'] == section_id; });
				return configured || CLASS_TIN_DEFAULTS[spec[0]][index];
			};
			o.rmempty = false;
			o.modalonly = true;
			o.description = _('Select the CAKE tin used when this class overrides DSCP classification. CAKE numbers tins from low to high: tin 1 is Bulk, tin 2 is Best Effort, and the highest tin is Voice.');
		});

		return m.render().then(function(node) {
			let status = data[2] || {};
			let owner = status.service_mode;
			let vegas = status.vegas || {};
			return E('div', { class: 'tomato-qos-shell' }, [
				tomatoQos.statusBanner(status),
				owner && owner != 'qos' ? E('div', { class: 'tomato-qos-switch-warning' }, [
					E('strong', [ _('Current shaping owner: %s').format(owner) ]),
					E('p', [ _('Switching is explicit because main QoS cannot run alongside the bandwidth limiter.') ]),
					E('button', { class: 'btn cbi-button cbi-button-action', click: switchToQos }, [ _('Switch to main QoS') ])
				]) : '',
				status.offload_enabled ? E('div', { class: 'tomato-qos-switch-warning' }, [
					E('strong', [ _('Flow offload is enabled') ]),
					E('p', [ _('QoS cannot classify accelerated flows. Disable software and hardware flow offload before enabling a shaping mode.') ]),
					E('button', { class: 'btn cbi-button cbi-button-action', click: disableFlowOffload }, [ _('Disable flow offload') ])
				]) : '',
				vegas.configured && !vegas.available ? E('p', { class: 'tomato-qos-note' }, [ _('TCP Vegas is configured but unavailable in the current kernel.') ]) : '',
				node
			]);
		});
	},

	handleSaveApply: function(ev, mode) {
		return tomatoQos.applyConfiguration(L.bind(function() {
			return this.handleSave(ev).then(validateBasicConfiguration);
		}, this), mode, 'restart');
	}
});
