const { test, expect } = require('@playwright/test');

const baseURL = process.env.LUCI_URL;
const user = process.env.LUCI_USER || 'root';
const pass = process.env.LUCI_PASS;
const routerTest = baseURL && pass !== undefined ? test : test.skip;

const pages = [
	[ 'basic', 'Tomato QoS - Basic Settings' ],
	[ 'classification', 'Tomato QoS - Classification' ],
	[ 'graphs', 'View Graphs' ],
	[ 'details', 'Classified connection details' ],
	[ 'rates', 'Per-connection transfer rates' ],
	[ 'limiter', 'Tomato QoS - Bandwidth Limiter' ]
];

async function login(page) {
	await page.goto(`${baseURL}/cgi-bin/luci/`, { waitUntil: 'domcontentloaded' });
	if (await page.locator('input[name="luci_username"]').count()) {
		await page.locator('input[name="luci_username"]').fill(user);
		await page.locator('input[name="luci_password"]').fill(pass);
		await Promise.all([
			page.waitForLoadState('networkidle').catch(() => {}),
			page.getByRole('button', { name: 'Log in' }).click()
		]);
	}
}

routerTest('all Tomato QoS tabs render without browser or RPC failures', async ({ page }) => {
	await login(page);

	const issues = [];
	page.on('pageerror', error => issues.push(error.message));
	page.on('console', message => {
		if (message.type() == 'error')
			issues.push(message.text());
	});

	for (const [ tab, title ] of pages) {
		await page.goto(`${baseURL}/cgi-bin/luci/admin/network/tomato-qos/${tab}`, { waitUntil: 'networkidle' });
		await expect(page.locator('body')).toContainText(title);
		await expect(page.locator('body')).not.toContainText(/Access denied|RPC call.*failed/i);
	}

	expect(issues).toEqual([]);
});
