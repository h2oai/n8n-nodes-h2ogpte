import type { INodeTypeBaseDescription, IVersionedNodeType } from 'n8n-workflow';
import { VersionedNodeType } from 'n8n-workflow';

import { H2oGpTeV1 } from './v1/H2oGpTeV1.node';
import { H2oGpTeV2 } from './v2/H2oGpTeV2.node';

export class H2oGpTe extends VersionedNodeType {
	constructor() {
		const baseDescription: INodeTypeBaseDescription = {
			displayName: 'h2oGPTe',
			name: 'h2oGpTe',
			// n8n resolves the icon paths of every version relative to this file. Lint checks
			// them relative to each version's file, so v1/ and v2/ hold copies of the icon.
			icon: { light: 'file:h2ogpte.svg', dark: 'file:h2ogpte.dark.svg' },
			group: ['transform'],
			description:
				'h2oGPTe is an AI-powered search assistant for your internal teams to answer questions gleaned from large volumes of documents, websites and workplace content.',
			// Temporary while v2 is incomplete: new nodes are added as version 1. It switches to 2
			// in release/0.2.0-beta.1, together with each version's defaultVersion
			// (test/versioning.test.ts fails until then).
			defaultVersion: 1,
		};

		const nodeVersions: IVersionedNodeType['nodeVersions'] = {
			1: new H2oGpTeV1(),
			2: new H2oGpTeV2(),
		};

		super(nodeVersions, baseDescription);
	}
}
