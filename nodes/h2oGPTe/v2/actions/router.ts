import type { IDataObject, IExecuteFunctions, INodeExecutionData, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import * as chat from './chat/Chat.resource';
import * as collection from './collection/Collection.resource';
import * as document from './document/Document.resource';
import type { H2oGpTeResource } from './node.type';

/** One operation, run for one item. It returns that item's output. */
export type Operation = (this: IExecuteFunctions, itemIndex: number) => Promise<IDataObject>;

const operations: Record<H2oGpTeResource, Record<string, Operation>> = {
	chat: chat.operations,
	collection: collection.operations,
	document: document.operations,
};

/** Runs the chosen operation for each item, one after another. */
export async function router(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	const items = this.getInputData();
	const returnData: INodeExecutionData[] = [];

	for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
		try {
			const resource = this.getNodeParameter('resource', itemIndex) as H2oGpTeResource;
			const operation = this.getNodeParameter('operation', itemIndex, '') as string;
			const run = operations[resource]?.[operation];
			if (!run) {
				throw new NodeOperationError(
					this.getNode(),
					operation
						? `The operation '${operation}' isn't available for '${resource}' in this version [item ${itemIndex}]`
						: `This version of the node has no operations for '${resource}' yet [item ${itemIndex}]`,
					{ description: 'Choose another operation, or use version 1 of this node', itemIndex },
				);
			}
			const json = await run.call(this, itemIndex);
			returnData.push({ json, pairedItem: { item: itemIndex } });
		} catch (caught) {
			if (this.continueOnFail()) {
				returnData.push({ json: { error: (caught as Error).message }, pairedItem: { item: itemIndex } });
				continue;
			}
			// Both constructors hand back an error that is already of their own type.
			if (caught instanceof NodeApiError) throw new NodeApiError(this.getNode(), caught as unknown as JsonObject);
			throw new NodeOperationError(this.getNode(), caught as Error, { itemIndex });
		}
	}

	return [returnData];
}
