import type { INodeType } from 'n8n-workflow';
import { NodeHelpers, VersionedNodeType } from 'n8n-workflow';

import packageJson from '../package.json';
import codex from '../nodes/h2oGPTe/H2oGpTe.node.json';
import { H2oGpTe } from '../nodes/h2oGPTe/H2oGpTe.node';
import { H2oGpTeV1 } from '../nodes/h2oGPTe/v1/H2oGpTeV1.node';
import { H2oGpTeV2 } from '../nodes/h2oGPTe/v2/H2oGpTeV2.node';

const node = new H2oGpTe();
const versionOf = (version?: number): INodeType => NodeHelpers.getVersionedNodeType(node, version);

/**
 * v2 is hidden behind defaultVersion 1 until it's complete. From 0.2.0-beta.1 on,
 * new nodes must get v2. A version bump to 0.2.0 or later makes this fail until
 * every defaultVersion is switched to 2.
 */
function expectedDefaultVersion(packageVersion: string): 1 | 2 {
	const [major, minor] = packageVersion.split(/[.-]/).map(Number);
	return major > 0 || minor >= 2 ? 2 : 1;
}

describe('expectedDefaultVersion', () => {
	it.each([
		['0.1.3', 1],
		['0.1.99', 1],
		['0.2.0-beta.1', 2],
		['0.2.0', 2],
		['0.3.1', 2],
		['1.0.0', 2],
	])('gives %s → %i', (version, expected) => {
		expect(expectedDefaultVersion(version)).toBe(expected);
	});
});

describe('h2oGPTe as a versioned node', () => {
	const expected = expectedDefaultVersion(packageJson.version);

	it(`defaults to version ${expected} for package version ${packageJson.version}, in every description`, () => {
		// The editor reads defaultVersion from the highest version's description,
		// not from the base description, so every version must carry it.
		expect(node.description.defaultVersion).toBe(expected);
		expect(node.currentVersion).toBe(expected);
		expect(versionOf(1).description.defaultVersion).toBe(expected);
		expect(versionOf(2).description.defaultVersion).toBe(expected);
	});

	it('is a VersionedNodeType that keeps the node name, with versions 1 and 2', () => {
		expect(node).toBeInstanceOf(VersionedNodeType);
		expect(node.description.name).toBe('h2oGpTe');
		expect(Object.keys(node.nodeVersions)).toEqual(['1', '2']);
	});

	it('gives v1 for version 1, and v2 for version 2', () => {
		expect(versionOf(1)).toBeInstanceOf(H2oGpTeV1);
		expect(versionOf(2)).toBeInstanceOf(H2oGpTeV2);
	});

	it('gives the default version when no version is given', () => {
		expect(versionOf(undefined)).toBeInstanceOf(expected === 1 ? H2oGpTeV1 : H2oGpTeV2);
	});

	it('keeps v1 declarative and makes v2 programmatic', () => {
		const v1 = versionOf(1);
		const v2 = versionOf(2);
		expect(v1.execute).toBeUndefined();
		expect(v1.description.requestDefaults).toBeDefined();
		expect(typeof v2.execute).toBe('function');
		expect(v2.description.requestDefaults).toBeUndefined();
	});

	it('gives each version its own version number, the same name and the same credential', () => {
		for (const [version, nodeType] of [
			[1, versionOf(1)],
			[2, versionOf(2)],
		] as const) {
			expect(nodeType.description.version).toBe(version);
			expect(nodeType.description.name).toBe('h2oGpTe');
			expect(nodeType.description.credentials).toEqual([{ name: 'h2oGPTeApi', required: true }]);
			expect(nodeType.description.usableAsTool).toBe(true);
		}
	});

	it("offers v2's three resources", () => {
		const resource = versionOf(2).description.properties.find((property) => property.name === 'resource');
		expect(resource?.options?.map((option) => ('value' in option ? option.value : undefined))).toEqual([
			'chat',
			'collection',
			'document',
		]);
	});
});

describe('codex file', () => {
	it(`has nodeVersion matching the default version for package version ${packageJson.version}`, () => {
		// valid-codex-file: nodeVersion must match the node's default version.
		expect(codex.nodeVersion).toBe(`${expectedDefaultVersion(packageJson.version)}.0`);
	});

	it('lists "Root Nodes" under AI, or the editor hides the node from its regular search', () => {
		// n8n's node creator drops nodes in the AI category unless subcategories.AI includes
		// "Root Nodes" (filterOutAiNodes in the editor's useViewStacks.ts, n8n 2.0.0 and 3.6.8).
		// Lint's valid-node-categories rule doesn't check the codex of a VersionedNodeType.
		expect(codex.categories).toContain('AI');
		expect(codex.subcategories.AI).toContain('Root Nodes');
	});

	it('names the node, its category and its documentation', () => {
		expect(codex).toEqual({
			node: 'n8n-nodes-h2ogpte.h2oGpTe',
			nodeVersion: codex.nodeVersion,
			codexVersion: '1.0',
			categories: ['AI'],
			subcategories: { AI: ['Miscellaneous', 'Root Nodes'] },
			resources: {
				credentialDocumentation: [{ url: 'https://docs.h2o.ai/enterprise-h2ogpte/guide/apis' }],
				primaryDocumentation: [{ url: 'https://github.com/h2oai/n8n-nodes-h2ogpte#readme' }],
			},
		});
	});
});
