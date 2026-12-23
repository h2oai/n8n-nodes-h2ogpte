import type { INodeType } from 'n8n-workflow';

import {
	searchChatSessions,
	searchCollections,
	searchDocuments,
	searchEmbeddingModels,
	searchLlms,
} from './listSearch';

/** Search methods for v2's resource locators. */
export const listSearch: NonNullable<INodeType['methods']>['listSearch'] = {
	searchChatSessions,
	searchCollections,
	searchDocuments,
	searchEmbeddingModels,
	searchLlms,
};
