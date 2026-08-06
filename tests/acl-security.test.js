#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const menu = JSON.parse(fs.readFileSync(path.join(root, 'root/usr/share/luci/menu.d/luci-app-tomato-qos.json'), 'utf8'));
const acl = JSON.parse(fs.readFileSync(path.join(root, 'root/usr/share/rpcd/acl.d/luci-app-tomato-qos.json'), 'utf8'));
const config = acl['luci-app-tomato-qos'];
const children = [ 'basic', 'classification', 'graphs', 'details', 'rates', 'limiter' ];
const readMethods = [ 'status', 'capabilities', 'graphs', 'queue_stats', 'connections', 'rates', 'reverse_lookup', 'diagnostics', 'sqm_preview', 'validate' ];
const statusReadMethods = [ 'status', 'capabilities', 'graphs', 'queue_stats', 'connections', 'rates', 'reverse_lookup', 'diagnostics' ];

assert.deepEqual(Object.keys(acl).sort(), [ 'luci-app-tomato-qos', 'luci-app-tomato-qos-status' ]);
assert.deepEqual(config.read.ubus['tomato-qos'], readMethods);
assert.deepEqual(config.write.ubus['tomato-qos'], [ 'control', 'rebuild', 'sqm_import' ]);
assert.deepEqual(config.read.uci, [ 'tomato-qos', 'network', 'firewall', 'dhcp', 'pbr', 'mwan4' ]);
assert.deepEqual(config.write.uci, [ 'tomato-qos' ]);
assert.equal(menu['admin/network/tomato-qos'].depends, undefined, 'parent route must not rely on inherited ACLs');

children.forEach(function(child) {
	const route = 'admin/network/tomato-qos/' + child;
	assert.deepEqual(menu[route].depends?.acl, [ 'luci-app-tomato-qos' ], `${route} must declare the configuration ACL itself`);
	assert.equal(menu[route].action?.type, 'view');
});

assert.deepEqual(acl['luci-app-tomato-qos-status'].read.ubus['tomato-qos'], statusReadMethods);
assert.equal(statusReadMethods.includes('sqm_preview'), false, 'read-only status role must not inspect migration data');
assert.equal(statusReadMethods.includes('sqm_import'), false, 'read-only status role must not import migration data');
assert.equal(acl['luci-app-tomato-qos-status'].write, undefined, 'read-only role must not grant runtime controls');

console.log('Tomato QoS ACL and menu contract passed');
