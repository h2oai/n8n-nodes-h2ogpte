import type { IDataObject, ILoadOptionsFunctions, INodeListSearchItems, INodeListSearchResult } from 'n8n-workflow';

import { COLLECTION_PARAMETER } from '../actions/common.descriptions';
import { apiRequest } from '../transport';

/** How many entries one request asks for, where h2oGPTe pages with offset and limit. */
export const PAGE_SIZE = 100;

const matches = (filter: string | undefined, ...texts: Array<unknown>): boolean =>
	!filter || texts.some((text) => typeof text === 'string' && text.toLowerCase().includes(filter.toLowerCase()));

const offsetFrom = (paginationToken?: string): number => {
	const offset = Number(paginationToken);
	return Number.isInteger(offset) && offset > 0 ? offset : 0;
};

/** The next page's token when this page was full. */
const nextToken = (offset: number, received: number): string | undefined =>
	received === PAGE_SIZE ? String(offset + PAGE_SIZE) : undefined;

const withDescription = (item: INodeListSearchItems, description: unknown): INodeListSearchItems =>
	typeof description === 'string' && description !== '' ? { ...item, description } : item;

/** GET /collections, filtered by h2oGPTe (`name_filter`). Fields from h2ogpte REST models: Collection. */
export async function searchCollections(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const offset = offsetFrom(paginationToken);
	const qs: IDataObject = { offset, limit: PAGE_SIZE };
	if (filter) qs.name_filter = filter;
	const collections = (await apiRequest.call(this, 'GET', '/collections', { qs })) as IDataObject[];
	return {
		results: collections.map((collection) =>
			withDescription({ name: String(collection.name), value: String(collection.id) }, collection.description),
		),
		paginationToken: nextToken(offset, collections.length),
	};
}

/**
 * GET /collections/{collection_id}/documents for the collection chosen in the node,
 * filtered by name here. Fields from h2ogpte REST models: Document.
 */
export async function searchDocuments(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const collectionId = this.getCurrentNodeParameter(COLLECTION_PARAMETER, { extractValue: true });
	if (typeof collectionId !== 'string' || collectionId === '') return { results: [] };

	const offset = offsetFrom(paginationToken);
	const documents = (await apiRequest.call(
		this,
		'GET',
		`/collections/${encodeURIComponent(collectionId)}/documents`,
		{ qs: { offset, limit: PAGE_SIZE } },
	)) as IDataObject[];
	return {
		results: documents
			.filter((document) => matches(filter, document.name))
			.map((document) => ({ name: String(document.name), value: String(document.id) })),
		paginationToken: nextToken(offset, documents.length),
	};
}

/** GET /chats, filtered here. Fields from h2ogpte REST models: ChatSession. */
export async function searchChatSessions(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const offset = offsetFrom(paginationToken);
	const sessions = (await apiRequest.call(this, 'GET', '/chats', {
		qs: { offset, limit: PAGE_SIZE },
	})) as IDataObject[];
	return {
		results: sessions
			.filter((session) => matches(filter, session.name, session.latest_message_content, session.collection_name))
			.map((session) => {
				const label = [session.name, session.latest_message_content, session.id].find(
					(text) => typeof text === 'string' && text !== '',
				);
				return withDescription({ name: String(label), value: String(session.id) }, session.collection_name);
			}),
		paginationToken: nextToken(offset, sessions.length),
	};
}

/** GET /models, filtered here; not paged. Fields from h2ogpte REST models: Model. */
export async function searchLlms(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
	const models = (await apiRequest.call(this, 'GET', '/models')) as IDataObject[];
	return {
		results: models
			.filter((model) => matches(filter, model.display_name, model.id))
			.map((model) => ({ name: String(model.display_name ?? model.id), value: String(model.id) })),
	};
}

/** GET /embedding_models, filtered here; not paged. Fields from h2ogpte REST models: EmbeddingModel. */
export async function searchEmbeddingModels(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const models = (await apiRequest.call(this, 'GET', '/embedding_models')) as IDataObject[];
	return {
		results: models
			.filter((model) => matches(filter, model.display_name, model.id))
			.map((model) =>
				withDescription({ name: String(model.display_name ?? model.id), value: String(model.id) }, model.description),
			),
	};
}
