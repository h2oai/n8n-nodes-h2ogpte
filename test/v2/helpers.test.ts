import { applyOutput, outputParameters } from '../../nodes/h2oGPTe/v2/helpers/output';
import {
	defineSimplifiedFields,
	simplify,
	simplifyParameter,
} from '../../nodes/h2oGPTe/v2/helpers/simplify';
import { BANNED_WORDS } from './context';

const collection = {
	id: 'c1',
	name: 'Annual reports',
	description: 'Made-up test collection',
	document_count: 3,
	updated_at: '2026-12-18T00:00:00Z',
	username: 'jane.doe',
	metadata: { owner: { name: 'Jane' }, tags: ['a', 'b'] },
	unused: 'not picked',
};

describe('Simplify', () => {
	it('has the copy from the UX guidelines, on by default', () => {
		expect(simplifyParameter).toEqual({
			displayName: 'Simplify',
			name: 'simplify',
			type: 'boolean',
			default: true,
			description: 'Whether to return a simplified version of the response instead of the raw data',
		});
	});

	it('refuses more than 10 fields, so a wrong definition fails as soon as its module loads', () => {
		const eleven = Array.from({ length: 11 }, (_, index) => `field_${index}`);
		expect(() => defineSimplifiedFields(eleven)).toThrow(/at most 10/);
		expect(defineSimplifiedFields(eleven.slice(0, 10))).toHaveLength(10);
	});

	it('keeps the listed fields in the given order', () => {
		const fields = defineSimplifiedFields(['name', 'id', 'document_count']);
		expect(Object.keys(simplify(collection, fields))).toEqual(['name', 'id', 'document_count']);
	});

	it('flattens nested paths into top-level keys', () => {
		const fields = defineSimplifiedFields(['id', 'metadata.owner.name', 'metadata.tags']);
		expect(simplify(collection, fields)).toEqual({
			id: 'c1',
			metadata_owner_name: 'Jane',
			metadata_tags: ['a', 'b'],
		});
	});

	it('leaves out fields the response doesn’t have', () => {
		const fields = defineSimplifiedFields(['id', 'missing', 'metadata.nothing.here']);
		expect(simplify(collection, fields)).toEqual({ id: 'c1' });
	});

	it('keeps null values the response does have', () => {
		expect(simplify({ id: 'c1', description: null }, ['id', 'description'])).toEqual({
			id: 'c1',
			description: null,
		});
	});
});

describe('Output', () => {
	const parameters = outputParameters([
		{ name: 'Name', value: 'name' },
		{ name: 'Document Count', value: 'document_count' },
	]);
	const [output, fields] = parameters;

	it('offers Simplified, Raw and Selected Fields, default Simplified', () => {
		expect(output).toMatchObject({ displayName: 'Output', name: 'output', type: 'options', default: 'simplified' });
		expect(output.options?.map((option) => ('value' in option ? option.value : undefined))).toEqual([
			'simplified',
			'raw',
			'selected',
		]);
		expect(output.options?.map((option) => option.name)).toEqual(['Simplified', 'Raw', 'Selected Fields']);
	});

	it('shows Fields, a multi-option list, only for Selected Fields', () => {
		expect(fields).toMatchObject({
			displayName: 'Fields',
			name: 'fields',
			type: 'multiOptions',
			default: [],
			displayOptions: { show: { output: ['selected'] } },
		});
		expect(fields.options).toHaveLength(2);
	});

	it('Raw returns the API body unchanged', () => {
		expect(applyOutput('raw', collection, { simplifiedFields: ['id'], selected: [], idField: 'id' })).toBe(collection);
	});

	it('Simplified returns the simplified fields', () => {
		expect(
			applyOutput('simplified', collection, { simplifiedFields: ['id', 'name'], selected: [], idField: 'id' }),
		).toEqual({ id: 'c1', name: 'Annual reports' });
	});

	it('Selected Fields always includes the ID, first, and only once', () => {
		const options = { simplifiedFields: ['id'], idField: 'id' };
		expect(applyOutput('selected', collection, { ...options, selected: ['document_count'] })).toEqual({
			id: 'c1',
			document_count: 3,
		});
		expect(applyOutput('selected', collection, { ...options, selected: ['name', 'id'] })).toEqual({
			id: 'c1',
			name: 'Annual reports',
		});
		expect(applyOutput('selected', collection, { ...options, selected: [] })).toEqual({ id: 'c1' });
	});

	it('Selected Fields flattens nested paths like Simplify', () => {
		expect(
			applyOutput('selected', collection, { simplifiedFields: [], selected: ['metadata.owner.name'], idField: 'id' }),
		).toEqual({ id: 'c1', metadata_owner_name: 'Jane' });
	});
});

describe('copy', () => {
	const texts = [simplifyParameter, ...outputParameters([{ name: 'Name', value: 'name' }])].flatMap((parameter) => [
		parameter.displayName,
		parameter.description ?? '',
		...(parameter.options ?? []).flatMap((option) => [option.name, 'description' in option ? option.description ?? '' : '']),
	]);

	it.each(texts.filter(Boolean))('“%s” has none of the banned words', (text) => {
		expect(text).not.toMatch(BANNED_WORDS);
	});

	it('the Simplify description starts with "Whether"', () => {
		expect(simplifyParameter.description).toMatch(/^Whether /);
	});
});
