#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const resource = path.join(root, 'htdocs/luci-static/resources');

function read(relative) {
	return fs.readFileSync(path.join(resource, relative), 'utf8');
}

const common = read('tomato-qos/common.js');
const basic = read('view/tomato-qos/basic.js');
const classification = read('view/tomato-qos/classification.js');
const graphs = read('view/tomato-qos/graphs.js');
const details = read('view/tomato-qos/details.js');
const rates = read('view/tomato-qos/rates.js');
const limiter = read('view/tomato-qos/limiter.js');
const stylesheet = read('view/tomato-qos/tomato-qos.css');
const monitor = read('tomato-qos/monitor.js');
const translationShadow = /(?:\bfunction\s*(?:[A-Za-z_$][\w$]*\s*)?\([^)]*\b_\b|\b(?:const|let|var)\s+_\b|(?:\(\s*[^)]*\b_\b[^)]*\)|\b_\b)\s*=>)/;

[ common, basic, classification, graphs, details, rates, limiter, monitor ].forEach(function(source) {
	assert.doesNotMatch(source, translationShadow, 'LuCI translation function _() must not be shadowed');
});

[ 'status', 'capabilities', 'graphs', 'queue_stats', 'connections', 'rates', 'reverse_lookup', 'diagnostics', 'sqm_preview', 'validate', 'control', 'rebuild', 'sqm_import' ].forEach(function(method) {
	assert.match(common, new RegExp("method: '" + method + "'"), `missing ${method} RPC declaration`);
});
assert.match(common, /params:\s*\[ 'class', 'include_ip', 'exclude_ip', 'limit' \]/,
	'connections must use the core class/include_ip/exclude_ip/limit API');
assert.match(common, /params:\s*\[ 'class', 'include_ip', 'exclude_ip', 'inactive_seconds', 'limit' \]/,
	'rates must use the core inactive_seconds API');
assert.match(common, /method: 'control', params: \[ 'action', 'confirm' \]/,
	'control must use the core action/confirm signature');
assert.match(common, /method: 'reverse_lookup', params: \[ 'addresses' \]/,
	'reverse lookup must receive an address array');
assert.match(common, /method: 'sqm_import', params: \[ 'confirm' \]/,
	'SQM import must require the core confirmation parameter');
assert.match(common, /method: 'queue_stats', params: \[ 'network', 'direction' \]/,
	'queue stats RPC must declare backend filters');
assert.match(common, /callQueueStats:\s+callQueueStats/);
assert.match(common, /callSqmPreview:\s+callSqmPreview/);
assert.match(common, /callSqmImport:\s+callSqmImport/);
assert.match(common, /service_mode/);
assert.match(common, /tupleAddresses/);
assert.doesNotMatch(common, /inactive_kbit|elapsed_seconds|source_address|active_mode/,
	'legacy RPC field names must not remain in the shared adapter');

assert.match(basic, /exactly ten class sections/);
assert.match(basic, /Configure between one and four WAN interfaces/);
assert.match(basic, /ceiling must be greater than or equal to its rate/);
assert.match(basic, /status\.service_mode/);
assert.match(limiter, /form\.NamedSection, 'limiter', 'limiter'/,
	'limiter view must target the unique limiter section name');
assert.match(basic, /status\.vegas/);
assert.match(basic, /callControl\('switch_qos'\)/);
assert.match(basic, /callControl\('disable_flow_offload', true\)/);
assert.match(basic, /const CAKE_PROFILES = \[ 'cake_layered', 'cake_besteffort' \]/);
assert.match(basic, /const LEAF_PROFILES = \[ 'tomato_htb', 'htb_diffserv3', 'htb_single', 'tbf_single' \]/);
assert.match(basic, /CAKE ingress autorate cannot be combined with CAKE-MQ/);
assert.match(basic, /Use 0 to disable this direction/);
assert.match(basic, /section\.enabled !== '0'.*section\.upload_kbit.*section\.download_kbit/,
	'only enabled WANs must require a nonzero shaping direction');
assert.match(basic, /An enabled WAN must have a nonzero upload or download rate/);
[ 'enabled', 'profile', 'upload_kbit', 'download_kbit', 'leaf_qdisc', 'classification_mode', 'use_mq', 'ifb',
  'ingress_cake_autorate', 'ingress_cake_ingress_mode', 'linklayer', 'overhead', 'mpu',
  'adaptation', 'tc_mtu', 'tc_tsize', 'ingress_burst_us', 'ingress_quantum_us', 'egress_burst_us',
  'egress_quantum_us', 'cake_tin_3', 'cake_tin_4', 'cake_tin_8' ].forEach(function(option) {
	assert.match(basic, new RegExp("'" + option + "'"), `missing Smart Queue option ${option}`);
});
[ 'ecn', 'limit', 'target', 'cake_priority', 'cake_isolation', 'cake_nat', 'cake_wash', 'cake_ack_filter',
  'cake_split_gso', 'cake_rtt', 'cake_memlimit', 'cake_fwmark' ].forEach(function(suffix) {
	assert.match(basic, new RegExp("prefix \\+ '" + suffix + "'"), `missing directional Smart Queue option ${suffix}`);
});
assert.match(basic, /addDirectionOptions\('ingress', 'ingress'/);
assert.match(basic, /addDirectionOptions\('egress', 'egress'/);
assert.match(basic, /'classification_mode'[\s\S]*?o\.default = 'dscp'/,
	'classification mode must default to DSCP parity');
assert.doesNotMatch(basic, /o\.default = 'hybrid'/,
	'hybrid classification must remain opt-in');
assert.match(basic, /prefix \+ 'cake_nat'[\s\S]*?o\.default = '1'/,
	'CAKE NAT lookup must default on');
assert.match(basic, /prefix \+ 'cake_wash'[\s\S]*?o\.default = direction == 'ingress' \? '1' : '0'/,
	'CAKE wash must default on only for ingress');
assert.match(basic, /'ingress_cake_ingress_mode'[\s\S]*?o\.default = '0'[\s\S]*?legacy SQM parity/,
	'CAKE ingress mode must remain an explicit non-parity opt-in');
assert.match(basic, /prefix \+ 'cake_ack_filter'[\s\S]*?o\.value\('none', _\('Disabled'\)\)[\s\S]*?o\.value\('normal', _\('Enabled'\)\)[\s\S]*?o\.value\('aggressive', _\('Aggressive'\)\)/,
	'ACK filtering must use backend enum values');
assert.doesNotMatch(basic, /no-ack-filter|ack-filter-aggressive|o\.value\('ack-filter'/,
	'CAKE command tokens must not be written as ACK filter UCI enums');
assert.match(basic, /function validateTcSize[\s\S]*?\[kmgt\][\s\S]*?32MB or 32MiB/,
	'CAKE memory limits must accept validated tc byte sizes');
assert.match(basic, /prefix \+ 'cake_memlimit'[\s\S]*?o\.validate = validateTcSize/);
assert.doesNotMatch(basic, /cake_memlimit'[\s\S]{0,150}datatype = 'uinteger'/,
	'CAKE memory limits must not be restricted to bare integers');
assert.match(basic, /'tc_mtu'[\s\S]*?range\(64,65535\)/);
assert.match(basic, /'tc_tsize'[\s\S]*?range\(16,65535\)/);
assert.match(basic, /Effective overhead \(bytes\)/);
assert.doesNotMatch(basic, /Additional overhead \(bytes\)|applied in addition to the preset/);
assert.doesNotMatch(basic, /'overhead'[\s\S]{0,150}o\.default = '0'/,
	'effective overhead must remain empty to inherit the selected preset');
assert.doesNotMatch(basic, /'mpu'[\s\S]{0,150}o\.default = '0'/,
	'MPU must remain empty to inherit the selected preset');
assert.match(basic, /validated nonzero external firewall-mark mask/);
assert.match(basic, /this is not Tomato QoS\\'s own class mask/);
assert.match(basic, /CAKE ingress mode/);
assert.match(basic, /adjust CAKE AQM for ingress shaping.*legacy SQM parity/);
assert.match(basic, /'cake_tin_3': \[ '3', '3', '3', '2', '2', '2', '1', '1', '1', '2' \]/);
assert.match(basic, /'cake_tin_4': \[ '4', '4', '3', '3', '2', '2', '1', '1', '1', '2' \]/);
assert.match(basic, /'cake_tin_8': \[ '8', '7', '7', '6', '5', '4', '3', '2', '1', '5' \]/);
assert.match(basic, /return configured \|\| CLASS_TIN_DEFAULTS\[spec\[0\]\]\[index\]/,
	'unset class mappings must display corrected low-to-high defaults');
assert.match(basic, /tin 1 is Bulk, tin 2 is Best Effort, and the highest tin is Voice/);
assert.match(basic, /o\.onclick = showSqmPreview/,
	'SQM preview must be initiated only by the migration action');
assert.equal((basic.match(/callSqmPreview\(\)/g) || []).length, 1,
	'SQM preview must not run during load or save');
assert.match(basic, /callSqmImport\(true\)/,
	'SQM import must send explicit confirmation');
assert.match(basic, /type: 'checkbox'/,
	'SQM import must require an explicit user confirmation control');
assert.match(basic, /importButton\.disabled = !confirm\.checked/);
assert.match(basic, /does not stop, disable, remove, or otherwise modify SQM/);
assert.match(basic, /Tomato QoS settings with Tomato QoS disabled/);
assert.match(basic, /\(preview \|\| \{\}\)\.mappings/);
assert.match(basic, /\(preview \|\| \{\}\)\.warnings/);
assert.match(basic, /\(preview \|\| \{\}\)\.errors/);
assert.match(basic, /\(preview \|\| \{\}\)\.safe !== true/,
	'SQM migration confirmation must remain disabled for unsafe previews');
assert.doesNotMatch(basic, /load:[\s\S]{0,400}callSqmPreview|handleSaveApply:[\s\S]{0,400}callSqmImport/,
	'SQM migration RPCs must not participate in page load or save/apply');
assert.match(graphs, /let root = direction\.root \|\| \{\}/,
	'queue telemetry must consume the backend root qdisc schema');
[ 'tomato_htb', 'cake_layered', 'cake_besteffort', 'htb_diffserv3', 'htb_single', 'tbf_single',
  'fq_codel', 'codel', 'pie', 'sfq', 'pfifo', 'dscp', 'tomato', 'hybrid', 'raw', 'conservative',
  'ethernet', 'ether-vlan', 'docsis', 'atm', 'ptm', 'pppoa-vcmux', 'pppoa-llc', 'pppoe-vcmux',
  'pppoe-llcsnap', 'pppoe-ptm', 'bridged-vcmux', 'bridged-llcsnap', 'bridged-ptm',
  'ipoa-vcmux', 'ipoa-llcsnap', 'default', 'cake', 'tc_stab', 'htb_private' ].forEach(function(value) {
	assert.match(basic, new RegExp("'" + value + "'"), `missing structured Smart Queue value ${value}`);
});
assert.match(basic, /dependsOnProfiles\(o, CAKE_PROFILES\)/);
assert.match(basic, /dependsOnProfiles\(o, LEAF_PROFILES\)/);
assert.match(basic, /DSCP only is the CAKE\/SQM parity default/);
assert.match(basic, /fairness and tin priority are enforced independently per queue/);
assert.match(basic, /clears untrusted inbound DSCP while retaining ECN bits/);
assert.match(basic, /resolves pre-NAT hosts before host isolation/i);
assert.doesNotMatch(basic, /qdisc_opts|Qdisc options|option string/,
	'Smart Queue configuration must not expose arbitrary qdisc option strings');
assert.match(classification, /s\.sortable = true/);
assert.match(classification, /maximum of 80 classification rules/);
assert.match(classification, /mutuallyExclusive/);
assert.match(classification, /callRebuild/);
assert.match(classification, /Number\(min\) > Number\(max\)/,
	'equal byte boundaries are accepted by the core compiler');
assert.doesNotMatch(classification, /optional DPI package|tomato-qos-dpi/,
	'the core package ships its DPI worker');
assert.match(graphs, /pieChart/);
assert.match(graphs, /poll\.add/);
assert.match(graphs, /\(reply \|\| \{\}\)\.classes/);
assert.match(graphs, /entry\.id/);
assert.match(graphs, /row\.section/);
assert.match(graphs, /callQueueStats\(\)/);
assert.match(graphs, /\(reply \|\| \{\}\)\.interfaces/);
[ 'network', 'profile', 'active_rate_bps', 'qdisc_kind', 'bytes', 'packets', 'drops', 'ecn_marks',
  'overlimits', 'delay', 'memory_bytes', 'active_flows', 'tins' ].forEach(function(field) {
	assert.match(graphs, new RegExp("'" + field + "'|\\." + field), `queue status must consume ${field}`);
});
assert.match(graphs, /\[ \[ 'upload', _\('Upload'\) \], \[ 'download', _\('Download'\) \] \]/);
assert.match(graphs, /No queue statistics are available/);
assert.match(graphs, /Missing kernel counters are reported as unavailable rather than zero/);
assert.match(graphs, /value == null \|\| value === '' \? _\('Unavailable'\)/,
	'queue metrics must preserve missing values instead of coercing them to zero');
assert.match(graphs, /Raw queue fallback/);
assert.match(graphs, /without inventing counters/);
assert.match(graphs, /CAKE tins/);
assert.match(graphs, /state\.queueReply = replies\[1\]/,
	'queue status must refresh with traffic graphs');
assert.match(graphs, /section\.enabled !== '0'/,
	'capacity status must exclude disabled WANs');
assert.match(stylesheet, /\.tomato-qos-queue-table/);
assert.match(stylesheet, /@media \(max-width: 700px\)[\s\S]*?\.tomato-qos-queue-table/,
	'queue status must have an explicit mobile table layout');
assert.match(details, /callConnections/);
assert.match(details, /class_section/);
assert.match(details, /rule_id/);
assert.match(rates, /callRates/);
assert.match(rates, /elapsed_ms/);
assert.match(rates, /inactive_seconds/);
assert.match(limiter, /Switch to bandwidth limiter/);
assert.match(limiter, /callControl\('switch_limiter'\)/);
assert.match(limiter, /Duplicate limiter address/);
assert.match(limiter, /priority \|\| '3', 1, 7/);
assert.match(limiter, /udp_limit_pps \|\| '0', 0, 1000000/);
assert.match(monitor, /addresses\.length < 20/);
assert.match(common, /row\.source, row\.destination, row\.reply_source, row\.reply_destination/);
assert.match(monitor, /reply\.ok !== true/);
assert.match(monitor, /reply\.names/);
assert.match(monitor, /gateway_addresses/);
assert.match(common, /localStorage/);

console.log('Tomato QoS view contract passed');
