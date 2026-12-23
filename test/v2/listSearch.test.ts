import type { INodeProperties } from 'n8n-workflow';

type RegexValidation = { properties?: { regex?: string; errorMessage?: string } };

import {
	chatSessionLocator,
	COLLECTION_PARAMETER,
	collectionLocator,
	documentLocator,
	embeddingModelLocator,
	llmLocator,
} from '../../nodes/h2oGPTe/v2/actions/common.descriptions';
import { H2oGpTeV2 } from '../../nodes/h2oGPTe/v2/H2oGpTeV2.node';
import {
	PAGE_SIZE,
	searchChatSessions,
	searchCollections,
	searchDocuments,
	searchEmbeddingModels,
	searchLlms,
} from '../../nodes/h2oGPTe/v2/methods/listSearch';
import { BANNED_WORDS, fakeContext } from './context';

const page = (count: number, make: (index: number) => object) => Array.from({ length: count }, (_, i) => make(i));

describe('searchCollections', () => {
	it('asks h2oGPTe for one page, filtered by name, and maps name and ID', async () => {
		const { loadOptionsContext, requests } = fakeContext({
			responses: [
				{
					statusCode: 200,
					body: [{ id: 'c1', name: 'Annual reports', description: 'Made-up', document_count: 3 }],
				},
			],
		});

		const result = await searchCollections.call(loadOptionsContext, 'annual');

		expect(requests[0].options).toMatchObject({
			method: 'GET',
			url: '/collections',
			qs: { offset: 0, limit: PAGE_SIZE, name_filter: 'annual' },
		});
		expect(result).toEqual({
			results: [{ name: 'Annual reports', value: 'c1', description: 'Made-up' }],
			paginationToken: undefined,
		});
	});

	it('sends no name filter when the search box is empty', async () => {
		const { loadOptionsContext, requests } = fakeContext({ responses: [{ statusCode: 200, body: [] }] });
		await searchCollections.call(loadOptionsContext);
		expect(requests[0].options.qs).toEqual({ offset: 0, limit: PAGE_SIZE });
	});

	it('gives the next offset as the pagination token when the page is full, and uses it', async () => {
		const full = page(PAGE_SIZE, (i) => ({ id: `c${i}`, name: `Collection ${i}` }));
		const { loadOptionsContext, requests } = fakeContext({
			responses: [
				{ statusCode: 200, body: full },
				{ statusCode: 200, body: [{ id: 'last', name: 'Last' }] },
			],
		});

		const first = await searchCollections.call(loadOptionsContext);
		expect(first.paginationToken).toBe(String(PAGE_SIZE));

		const second = await searchCollections.call(loadOptionsContext, undefined, first.paginationToken);
		expect(requests[1].options.qs).toMatchObject({ offset: PAGE_SIZE, limit: PAGE_SIZE });
		expect(second).toEqual({ results: [{ name: 'Last', value: 'last' }], paginationToken: undefined });
	});
});

describe('searchDocuments', () => {
	it("lists the documents of the node's current collection, filtered by name on this side", async () => {
		const { loadOptionsContext, requests } = fakeContext({
			currentParameters: { [COLLECTION_PARAMETER]: { __rl: true, mode: 'list', value: 'c1' } },
			responses: [
				{
					statusCode: 200,
					body: [
						{ id: 'd1', name: 'Report 2025.pdf', type: 'pdf', status: 'completed' },
						{ id: 'd2', name: 'Notes.txt', type: 'txt', status: 'completed' },
					],
				},
			],
		});

		const result = await searchDocuments.call(loadOptionsContext, 'REPORT');

		expect(requests[0].options).toMatchObject({
			method: 'GET',
			url: '/collections/c1/documents',
			qs: { offset: 0, limit: PAGE_SIZE },
		});
		expect(result).toEqual({ results: [{ name: 'Report 2025.pdf', value: 'd1' }], paginationToken: undefined });
	});

	it('pages with offset and limit', async () => {
		const full = page(PAGE_SIZE, (i) => ({ id: `d${i}`, name: `Doc ${i}` }));
		const { loadOptionsContext } = fakeContext({
			currentParameters: { [COLLECTION_PARAMETER]: 'c1' },
			responses: [{ statusCode: 200, body: full }],
		});
		const result = await searchDocuments.call(loadOptionsContext);
		expect(result.results).toHaveLength(PAGE_SIZE);
		expect(result.paginationToken).toBe(String(PAGE_SIZE));
	});

	it('returns an empty list, without asking h2oGPTe, when no collection is chosen yet', async () => {
		const { loadOptionsContext, requests } = fakeContext({ currentParameters: {} });
		await expect(searchDocuments.call(loadOptionsContext)).resolves.toEqual({ results: [] });
		expect(requests).toHaveLength(0);
	});

	it('encodes the collection ID in the path', async () => {
		const { loadOptionsContext, requests } = fakeContext({
			currentParameters: { [COLLECTION_PARAMETER]: 'a/b' },
			responses: [{ statusCode: 200, body: [] }],
		});
		await searchDocuments.call(loadOptionsContext);
		expect(requests[0].options.url).toBe('/collections/a%2Fb/documents');
	});
});

describe('searchChatSessions', () => {
	it('lists chat sessions by name, with the collection as description, filtered on this side', async () => {
		const { loadOptionsContext, requests } = fakeContext({
			responses: [
				{
					statusCode: 200,
					body: [
						{ id: 's1', name: 'Quarterly review', collection_name: 'Annual reports', updated_at: '2026-12-18T00:00:00Z' },
						{ id: 's2', name: null, latest_message_content: 'What changed in Q3?', collection_name: 'Annual reports' },
						{ id: 's3', name: 'Other', collection_name: 'Elsewhere' },
					],
				},
			],
		});

		const result = await searchChatSessions.call(loadOptionsContext, 'annual');

		expect(requests[0].options).toMatchObject({ method: 'GET', url: '/chats', qs: { offset: 0, limit: PAGE_SIZE } });
		expect(result.results).toEqual([
			{ name: 'Quarterly review', value: 's1', description: 'Annual reports' },
			{ name: 'What changed in Q3?', value: 's2', description: 'Annual reports' },
		]);
	});

	it('falls back to the ID when a session has no name and no message yet', async () => {
		const { loadOptionsContext } = fakeContext({ responses: [{ statusCode: 200, body: [{ id: 's9' }] }] });
		const result = await searchChatSessions.call(loadOptionsContext);
		expect(result.results).toEqual([{ name: 's9', value: 's9' }]);
	});
});

describe('searchLlms and searchEmbeddingModels', () => {
	it('lists LLMs by display name, filtered on this side, without paging', async () => {
		const { loadOptionsContext, requests } = fakeContext({
			responses: [
				{
					statusCode: 200,
					body: [
						{ id: 'model-a', display_name: 'Model A', additional_properties: {} },
						{ id: 'model-b', display_name: 'Model B', additional_properties: {} },
					],
				},
			],
		});

		const result = await searchLlms.call(loadOptionsContext, 'b');

		expect(requests[0].options).toMatchObject({ method: 'GET', url: '/models' });
		expect(requests[0].options.qs).toBeUndefined();
		expect(result).toEqual({ results: [{ name: 'Model B', value: 'model-b' }] });
	});

	it('lists embedding models with their description', async () => {
		const { loadOptionsContext, requests } = fakeContext({
			responses: [
				{
					statusCode: 200,
					body: [{ id: 'embed-1', display_name: 'Embed One', description: 'Multilingual', languages: ['en'] }],
				},
			],
		});

		const result = await searchEmbeddingModels.call(loadOptionsContext);

		expect(requests[0].options).toMatchObject({ method: 'GET', url: '/embedding_models' });
		expect(result).toEqual({ results: [{ name: 'Embed One', value: 'embed-1', description: 'Multilingual' }] });
	});
});

describe('resource locators', () => {
	const locators: Array<[string, INodeProperties, string, boolean]> = [
		['collection', collectionLocator(), 'searchCollections', true],
		['document', documentLocator(), 'searchDocuments', true],
		['chat session', chatSessionLocator(), 'searchChatSessions', true],
		['LLM', llmLocator(), 'searchLlms', false],
		['embedding model', embeddingModelLocator(), 'searchEmbeddingModels', false],
	];

	it.each(locators)('%s defaults to From list, with a searchable list and By ID', (_label, locator, method, isUuid) => {
		expect(locator.type).toBe('resourceLocator');
		expect(locator.default).toEqual({ mode: 'list', value: '' });
		expect(locator.modes?.map((mode) => [mode.name, mode.displayName])).toEqual([
			['list', 'From List'],
			['id', 'By ID'],
		]);
		const [list, byId] = locator.modes!;
		expect(list.typeOptions).toEqual({ searchListMethod: method, searchable: true });
		expect(byId.placeholder).toMatch(/^e\.g\. /);
		const regex = (byId.validation?.[0] as RegexValidation | undefined)?.properties?.regex;
		expect(Boolean(regex)).toBe(isUuid);
		if (regex) {
			expect(new RegExp(regex).test('1b4e28ba-2fa1-11d2-883f-0016d3cca427')).toBe(true);
			expect(new RegExp(regex).test('not-an-id')).toBe(false);
		}
	});

	it('take a different name and display name where an operation needs one', () => {
		expect(collectionLocator({ name: 'targetCollection', displayName: 'Target Collection' })).toMatchObject({
			name: 'targetCollection',
			displayName: 'Target Collection',
		});
		expect(collectionLocator().name).toBe(COLLECTION_PARAMETER);
	});

	it.each(locators)('%s copy has none of the banned words', (_label, locator) => {
		const texts = [
			locator.displayName,
			locator.description ?? '',
			locator.hint ?? '',
			...(locator.modes ?? []).flatMap((mode) => [
				mode.displayName,
				mode.placeholder ?? '',
				...((mode.validation ?? []) as RegexValidation[]).map((v) => v.properties?.errorMessage ?? ''),
			]),
		];
		for (const text of texts) expect(text).not.toMatch(BANNED_WORDS);
	});
});

describe('V2 registers the search methods', () => {
	it('under methods.listSearch', () => {
		const v2 = new H2oGpTeV2();
		expect(Object.keys(v2.methods.listSearch ?? {}).sort()).toEqual([
			'searchChatSessions',
			'searchCollections',
			'searchDocuments',
			'searchEmbeddingModels',
			'searchLlms',
		]);
	});
});
