import type { INode, INodePropertyOptions, INodeTypes } from 'n8n-workflow';
import { Workflow } from 'n8n-workflow';
import { H2oGpTeV1 as H2oGpTe } from '../../nodes/h2oGPTe/v1/H2oGpTeV1.node';

const nodeType = new H2oGpTe();

const url = nodeType.description.properties
	.filter((property) => property.name === 'operation')
	.flatMap((property) => property.options as INodePropertyOptions[])
	.find((option) => option.value === 'get_collection_chunks')?.routing?.request?.url as string;

/** Evaluates the operation's URL with n8n's expression engine, as n8n does when the node runs. */
const renderUrl = (chunkIds: string) => {
	const node: INode = {
		id: '1',
		name: 'h2oGPTe',
		type: 'h2oGpTe',
		typeVersion: 1,
		position: [0, 0],
		parameters: {
			resource: 'collection',
			operation: 'get_collection_chunks',
			collection_id: 'my-collection',
			chunk_ids: chunkIds,
		},
	};
	const nodeTypes: INodeTypes = {
		getByName: () => nodeType,
		getByNameAndVersion: () => nodeType,
		getKnownTypes: () => ({}),
	};
	const workflow = new Workflow({ nodes: [node], connections: {}, active: false, nodeTypes });
	return workflow.expression.getParameterValue(url, null, 0, 0, node.name, [], 'manual', {});
};

describe('chunk_ids in the Returns Specific Chunks URL', () => {
	it.each([
		['1,2', '1,2'],
		['[1,2]', '1,2'],
		['[1, 2]', '1,2'],
		['[ 1, 2 ]', '1,2'],
		['[\n  1,\n  2\n]', '1,2'],
	])('sends %j as %j', (input, expected) => {
		expect(renderUrl(input)).toBe(`/collections/my-collection/chunks/${expected}`);
	});

	it.each(['1-5', '1 2'])('leaves invalid input %j as typed', (input) => {
		expect(renderUrl(input)).toBe(`/collections/my-collection/chunks/${input}`);
	});
});
