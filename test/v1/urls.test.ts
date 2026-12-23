import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { H2oGpTeV1 as H2oGpTe } from '../../nodes/h2oGPTe/v1/H2oGpTeV1.node';

const { properties } = new H2oGpTe().description;

const operations = properties
	.filter((property) => property.name === 'operation')
	.flatMap((property) =>
		(property.options as INodePropertyOptions[]).map((option) => ({
			resource: String(property.displayOptions?.show?.resource?.[0]),
			operation: String(option.value),
			url: String(option.routing?.request?.url),
		})),
	);

const isRequiredFieldFor = (
	field: INodeProperties,
	name: string,
	resource: string,
	operation: string,
) =>
	field.name === name &&
	field.required === true &&
	field.displayOptions?.show?.resource?.includes(resource) === true &&
	field.displayOptions?.show?.operation?.includes(operation) === true;

describe('operation URLs', () => {
	it('covers all 225 operations', () => {
		expect(operations).toHaveLength(225);
	});

	it.each(operations)(
		'$resource: $operation fills in every path parameter',
		({ resource, operation, url }) => {
			const withoutExpressions = url.replace(/\{\{.*?\}\}/g, '');
			expect(withoutExpressions).not.toMatch(/[{}]/);

			// n8n only evaluates {{ }} in values that start with "="
			expect(url.includes('{{') && !url.startsWith('=')).toBe(false);

			const parameters = [...url.matchAll(/\$parameter\["(\w+)"\]/g)].map((match) => match[1]);
			const withoutField = parameters.filter(
				(name) => !properties.some((field) => isRequiredFieldFor(field, name, resource, operation)),
			);
			expect(withoutField).toEqual([]);
		},
	);
});
