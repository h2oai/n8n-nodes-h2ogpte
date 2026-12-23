import type { INodeProperties } from 'n8n-workflow';

import {
	chatSessionLocator,
	collectionLocator,
	documentLocator,
	embeddingModelLocator,
	llmLocator,
} from '../../nodes/h2oGPTe/v2/actions/common.descriptions';
import { outputParameters } from '../../nodes/h2oGPTe/v2/helpers/output';
import { simplifyParameter } from '../../nodes/h2oGPTe/v2/helpers/simplify';
import { H2oGpTeV2 } from '../../nodes/h2oGPTe/v2/H2oGpTeV2.node';
import { timeoutOption } from '../../nodes/h2oGPTe/v2/transport/polling';
import { BANNED_WORDS } from './context';

const COPY_KEYS = new Set(['displayName', 'name', 'description', 'hint', 'placeholder', 'action', 'errorMessage', 'subtitle']);

/** Every user-facing string in a description: labels, descriptions, hints, placeholders, actions, validation messages. */
function copyIn(value: unknown, path = '$'): Array<[string, string]> {
	if (Array.isArray(value)) return value.flatMap((entry, index) => copyIn(entry, `${path}[${index}]`));
	if (value === null || typeof value !== 'object') return [];
	return Object.entries(value).flatMap(([key, entry]) =>
		typeof entry === 'string' && COPY_KEYS.has(key)
			? [[`${path}.${key}`, entry] as [string, string]]
			: copyIn(entry, `${path}.${key}`),
	);
}

const sources: Record<string, unknown> = {
	'v2 description': new H2oGpTeV2().description,
	'resource locators': [collectionLocator(), documentLocator(), chatSessionLocator(), llmLocator(), embeddingModelLocator()],
	'Simplify, Output and Timeout': [simplifyParameter, ...outputParameters([{ name: 'Name', value: 'name' }]), timeoutOption],
};

describe.each(Object.entries(sources))('copy in %s', (_source, description) => {
	const copy = copyIn(description);

	it('has some copy to check', () => {
		expect(copy.length).toBeGreaterThan(0);
	});

	it.each(copy)('%s: “%s” has none of the banned words', (_path, text) => {
		expect(text).not.toMatch(BANNED_WORDS);
	});

	it('every boolean description starts with "Whether"', () => {
		const booleans: INodeProperties[] = [];
		const collect = (value: unknown) => {
			if (Array.isArray(value)) value.forEach(collect);
			else if (value && typeof value === 'object') {
				if ((value as INodeProperties).type === 'boolean') booleans.push(value as INodeProperties);
				Object.values(value).forEach(collect);
			}
		};
		collect(description);
		for (const parameter of booleans) expect(parameter.description ?? '').toMatch(/^Whether /);
	});
});
