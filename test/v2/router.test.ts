import type { IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { router } from '../../nodes/h2oGPTe/v2/actions/router';

const BANNED_WORDS = /\b(error|problem|failure|mistake)s?\b/i;

/** A minimal IExecuteFunctions: one resource per item, no operation parameter yet. */
function fakeContext(resources: string[], continueOnFail = false): IExecuteFunctions {
	const items: INodeExecutionData[] = resources.map(() => ({ json: {} }));
	return {
		getInputData: () => items,
		getNode: () => ({ id: 'node', name: 'h2oGPTe', type: 'n8n-nodes-h2ogpte.h2oGpTe', typeVersion: 2, position: [0, 0], parameters: {} }),
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			if (name === 'resource') return resources[itemIndex];
			if (fallback !== undefined) return fallback;
			throw new Error(`Could not get parameter "${name}"`);
		},
		continueOnFail: () => continueOnFail,
	} as unknown as IExecuteFunctions;
}

describe('v2 router with no operations yet', () => {
	it('says the resource has no operations in this version, for the item', async () => {
		const run = router.call(fakeContext(['document']));
		await expect(run).rejects.toThrow(NodeOperationError);
		await expect(router.call(fakeContext(['document']))).rejects.toThrow(
			"This version of the node has no operations for 'document' yet [item 0]",
		);
	});

	it('names the item that has no operation', async () => {
		await expect(router.call(fakeContext(['chat', 'collection']))).rejects.toThrow('[item 0]');
	});

	it('with Continue On Fail, gives each item its message and pairedItem', async () => {
		const [output] = await router.call(fakeContext(['chat', 'collection'], true));
		expect(output).toEqual([
			{
				json: { error: "This version of the node has no operations for 'chat' yet [item 0]" },
				pairedItem: { item: 0 },
			},
			{
				json: { error: "This version of the node has no operations for 'collection' yet [item 1]" },
				pairedItem: { item: 1 },
			},
		]);
	});

	it('uses none of the banned words in its message and description', async () => {
		try {
			await router.call(fakeContext(['document']));
		} catch (caught) {
			const { message, description } = caught as NodeOperationError;
			expect(message).not.toMatch(BANNED_WORDS);
			expect(String(description)).not.toMatch(BANNED_WORDS);
			expect(description).toBeTruthy();
		}
		expect.assertions(3);
	});
});
