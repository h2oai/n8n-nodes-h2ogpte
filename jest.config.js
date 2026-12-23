const { mkdtempSync } = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');

// The workflow tests run n8n-core, which writes an instance config (with a generated
// encryption key) into N8N_USER_FOLDER, by default ~/.n8n. Keep it in a temp folder.
process.env.N8N_USER_FOLDER = mkdtempSync(join(tmpdir(), 'n8n-nodes-h2ogpte-jest-'));

module.exports = {
	preset: 'ts-jest',
	testEnvironment: 'node',
	roots: ['<rootDir>/test'],
};
