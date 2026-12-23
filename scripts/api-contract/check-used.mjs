#!/usr/bin/env node
// Checks that every h2oGPTe endpoint the v2 code calls is listed in endpoints.txt,
// so the API contract check covers it. It reads every `apiRequest.call(this, 'METHOD', path`
// in nodes/h2oGPTe/v2. Path parameters are compared by position only: `${encodeURIComponent(id)}`
// in the code matches `{collection_id}` in the list.
//
// Usage: node scripts/api-contract/check-used.mjs [--source <folder>] [--endpoints <file>]
// Exit code: 0 if every call is listed, 1 if one isn't or a call can't be read, 2 for bad arguments.
// Node built-ins only. Reads files; makes no network calls.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

const options = { source: join(root, 'nodes', 'h2oGPTe', 'v2'), endpoints: join(here, 'endpoints.txt') };
const argv = process.argv.slice(2);
for (let index = 0; index < argv.length; index++) {
	if (argv[index] === '--source') options.source = argv[++index];
	else if (argv[index] === '--endpoints') options.endpoints = argv[++index];
	else {
		console.error(`Unknown option ${argv[index]}`);
		process.exit(2);
	}
}

/** `METHOD /a/{}/b`: every path parameter becomes `{}`. */
const normalise = (method, path) => `${method} ${path.replace(/\$\{[^}]*\}|\{[^}]*\}/g, '{}')}`;

const listed = new Set(
	readFileSync(options.endpoints, 'utf8')
		.split('\n')
		.map((line) => line.replace(/#.*$/, '').trim())
		.filter(Boolean)
		.map((line) => {
			const [method, path] = line.split(/\s+/);
			return normalise(method, path);
		}),
);

function tsFiles(folder) {
	return readdirSync(folder).flatMap((name) => {
		const path = join(folder, name);
		if (statSync(path).isDirectory()) return tsFiles(path);
		return name.endsWith('.ts') ? [path] : [];
	});
}

// A call: apiRequest.call(this, 'GET', '/path' | `/path/${…}` …
const CALL = /apiRequest\.call\(\s*this\s*,\s*'([A-Z]+)'\s*,\s*(?:'([^']*)'|`([^`]*)`)/g;

const unread = [];
const missing = [];
let calls = 0;
for (const file of tsFiles(options.source)) {
	const source = readFileSync(file, 'utf8');
	const where = relative(root, file);
	const total = source.match(/apiRequest\.call\(/g)?.length ?? 0;
	let read = 0;
	for (const match of source.matchAll(CALL)) {
		read++;
		const used = normalise(match[1], match[2] ?? match[3]);
		if (!listed.has(used)) missing.push(`${used}   (${where})`);
	}
	calls += read;
	if (read !== total) unread.push(`${where}: ${total - read} apiRequest call(s) without a literal method and path`);
}

if (unread.length > 0) {
	console.error(`Couldn't read every call. Write the method and path as literals:\n${unread.map((l) => `  ${l}`).join('\n')}`);
}
if (missing.length > 0) {
	console.error(
		`Used in nodes/h2oGPTe/v2 but missing from scripts/api-contract/endpoints.txt:\n${missing.map((l) => `  ${l}`).join('\n')}`,
	);
}
if (unread.length > 0 || missing.length > 0) process.exit(1);
console.log(`All ${calls} apiRequest calls in nodes/h2oGPTe/v2 use endpoints listed in endpoints.txt`);
