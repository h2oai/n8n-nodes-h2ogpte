#!/usr/bin/env node
// API contract check: are all the h2oGPTe REST endpoints the node uses still in
// an h2ogpte SDK release? It reads the SDK's generated REST client from PyPI. It
// never contacts an h2oGPTe server and needs no API key.
//
// Usage: node scripts/api-contract/check.mjs [<version>|latest] [--endpoints <file>]
//   --expect-sha256 <hex>  check the wheel against this hash instead of PyPI's
//                          (only to test that a hash mismatch fails)
//
// Exit code: 0 if every listed endpoint is found, 1 if any is missing or the
// download can't be verified, 2 for bad arguments.
// Node built-ins only, plus the `unzip` command.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function parseArguments(argv) {
	const options = { version: 'latest', endpoints: join(here, 'endpoints.txt'), expectSha256: undefined };
	for (let index = 0; index < argv.length; index++) {
		const argument = argv[index];
		if (argument === '--endpoints') options.endpoints = argv[++index];
		else if (argument === '--expect-sha256') options.expectSha256 = argv[++index];
		else if (argument.startsWith('--')) {
			console.error(`Unknown option ${argument}`);
			process.exit(2);
		} else options.version = argument;
	}
	if (!/^(latest|\d+(\.\d+)*([a-z0-9.+-]*)?)$/i.test(options.version)) {
		console.error(`Not a version: ${options.version}`);
		process.exit(2);
	}
	return options;
}

/** `METHOD /path` lines; `#` starts a comment. */
function readEndpoints(file) {
	return readFileSync(file, 'utf8')
		.split('\n')
		.map((line) => line.replace(/#.*$/, '').trim().replace(/\s+/g, ' '))
		.filter(Boolean);
}

async function fetchOk(url) {
	const response = await fetch(url, { headers: { 'user-agent': 'api-contract-check' } });
	if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
	return response;
}

/** The release's wheel: URL and sha256, from PyPI's JSON API. */
async function findWheel(version) {
	const url =
		version === 'latest' ? 'https://pypi.org/pypi/h2ogpte/json' : `https://pypi.org/pypi/h2ogpte/${version}/json`;
	const release = await (await fetchOk(url)).json();
	const wheel = (release.urls ?? []).find((file) => file.packagetype === 'bdist_wheel');
	if (!wheel) throw new Error(`h2ogpte ${release.info?.version ?? version} has no wheel on PyPI`);
	const { protocol, hostname } = new URL(wheel.url);
	if (protocol !== 'https:' || hostname !== 'files.pythonhosted.org') {
		throw new Error(`Unexpected wheel location: ${wheel.url}`);
	}
	return { version: release.info.version, url: wheel.url, sha256: wheel.digests.sha256, filename: wheel.filename };
}

/** Every `method='…', resource_path='…'` pair in the generated REST client. */
function collectEndpoints(apiFolder) {
	const found = new Set();
	for (const file of readdirSync(apiFolder).filter((name) => name.endsWith('_api.py'))) {
		const source = readFileSync(join(apiFolder, file), 'utf8');
		for (const match of source.matchAll(/method='([A-Z]+)',\s*resource_path='([^']+)'/g)) {
			found.add(`${match[1]} ${match[2]}`);
		}
	}
	return found;
}

async function main() {
	const options = parseArguments(process.argv.slice(2));
	const wanted = readEndpoints(options.endpoints);
	const wheel = await findWheel(options.version);

	const folder = mkdtempSync(join(tmpdir(), 'h2ogpte-contract-'));
	try {
		const bytes = Buffer.from(await (await fetchOk(wheel.url)).arrayBuffer());
		const expected = (options.expectSha256 ?? wheel.sha256).toLowerCase();
		const actual = createHash('sha256').update(bytes).digest('hex');
		if (actual !== expected) {
			console.error(`The wheel's sha256 doesn't match: expected ${expected}, got ${actual}`);
			return 1;
		}
		const wheelFile = join(folder, wheel.filename);
		writeFileSync(wheelFile, bytes);
		execFileSync('unzip', ['-q', '-o', wheelFile, 'h2ogpte/rest_sync/api/*_api.py', '-d', folder], {
			stdio: ['ignore', 'ignore', 'inherit'],
		});

		const found = collectEndpoints(join(folder, 'h2ogpte', 'rest_sync', 'api'));
		const missing = wanted.filter((endpoint) => !found.has(endpoint));

		console.log(`h2ogpte ${wheel.version} (${wheel.filename}, sha256 verified)`);
		console.log(`${wanted.length - missing.length}/${wanted.length} found, ${found.size} endpoints in the SDK`);
		if (missing.length > 0) {
			console.error(`Missing from h2ogpte ${wheel.version}:\n${missing.map((line) => `  ${line}`).join('\n')}`);
			return 1;
		}
		return 0;
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

main().then(
	(code) => process.exit(code),
	(caught) => {
		console.error(caught instanceof Error ? caught.message : String(caught));
		process.exit(1);
	},
);
