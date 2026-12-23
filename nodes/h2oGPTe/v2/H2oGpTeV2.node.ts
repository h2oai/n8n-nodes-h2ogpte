import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { router } from './actions/router';
import { versionProperties } from './actions/versionDescription';
import { listSearch } from './methods';

export class H2oGpTeV2 implements INodeType {
	// A class-property literal, so that the lint rules that check descriptions can see it.
	description: INodeTypeDescription = {
		displayName: 'h2oGPTe',
		name: 'h2oGpTe',
		// n8n loads this relative to ../H2oGpTe.node.ts; lint checks it relative to this
		// file, so a copy of the icon sits in this folder too.
		icon: { light: 'file:h2ogpte.svg', dark: 'file:h2ogpte.dark.svg' },
		group: ['transform'],
		version: 2,
		// Temporary while v2 is incomplete: switches to 2 in release/0.2.0-beta.1 (test/versioning.test.ts).
		defaultVersion: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Add documents to h2oGPTe collections and ask questions about them',
		defaults: { name: 'h2oGPTe' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'h2oGPTeApi', required: true }],
		properties: versionProperties,
	};

	methods = { listSearch };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		return await router.call(this);
	}
}
