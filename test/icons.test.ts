import { NodeHelpers } from 'n8n-workflow';

import { h2oGPTeApi } from '../credentials/h2oGPTeApi.credentials';
import { H2oGpTe } from '../nodes/h2oGPTe/H2oGpTe.node';

const THEMED = { light: 'file:h2ogpte.svg', dark: 'file:h2ogpte.dark.svg' };
const node = new H2oGpTe();

describe('icons', () => {
	it('the base description, v1 and v2 use the light and dark icon files', () => {
		expect(node.description.icon).toEqual(THEMED);
		expect(NodeHelpers.getVersionedNodeType(node, 2).description.icon).toEqual(THEMED);
		expect(NodeHelpers.getVersionedNodeType(node, 1).description.icon).toEqual(THEMED);
	});

	it('the credential uses the light and dark icon files', () => {
		expect(new h2oGPTeApi().icon).toEqual(THEMED);
	});
});
