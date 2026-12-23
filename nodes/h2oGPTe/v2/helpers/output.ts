import type { IDataObject, INodeProperties, INodePropertyOptions } from 'n8n-workflow';

import { simplify } from './simplify';

export type OutputMode = 'simplified' | 'raw' | 'selected';

/**
 * The Output parameter for operations made for the AI Agent (n8n's UX guidelines,
 * "AI tool nodes"), and its Fields list, shown for Selected Fields.
 * `fieldOptions` are the fields the operation offers, by dotted path.
 */
export function outputParameters(fieldOptions: INodePropertyOptions[]): INodeProperties[] {
	return [
		{
			displayName: 'Output',
			name: 'output',
			type: 'options',
			default: 'simplified',
			options: [
				{
					name: 'Simplified',
					value: 'simplified',
					description: 'Return at most 10 of the most useful fields',
				},
				{
					name: 'Raw',
					value: 'raw',
					description: 'Return every field h2oGPTe sends',
				},
				{
					name: 'Selected Fields',
					value: 'selected',
					description: 'Return only the fields you choose. The ID is always included.',
				},
			],
		},
		{
			displayName: 'Fields',
			name: 'fields',
			type: 'multiOptions',
			default: [],
			options: fieldOptions,
			description: 'The fields to return, as well as the ID',
			displayOptions: { show: { output: ['selected'] } },
		},
	];
}

export interface OutputOptions {
	/** The operation's Simplify fields. */
	simplifiedFields: string[];
	/** The paths chosen in Fields. */
	selected: string[];
	/** The path of the ID, always returned with Selected Fields. */
	idField: string;
}

/** Shapes one response for the chosen Output. Raw is the API body as it came. */
export function applyOutput(
	mode: OutputMode,
	data: IDataObject,
	{ simplifiedFields, selected, idField }: OutputOptions,
): IDataObject {
	if (mode === 'raw') return data;
	if (mode === 'simplified') return simplify(data, simplifiedFields);
	return simplify(data, [idField, ...selected.filter((path) => path !== idField)]);
}
