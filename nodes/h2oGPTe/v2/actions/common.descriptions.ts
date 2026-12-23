import type { INodeProperties } from 'n8n-workflow';

/** The Collection parameter's name. searchDocuments reads it to list that collection's documents. */
export const COLLECTION_PARAMETER = 'collectionId';

const UUID_REGEX = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

interface LocatorOptions {
	displayName: string;
	name: string;
	searchListMethod: string;
	listPlaceholder: string;
	idPlaceholder: string;
	/** For IDs that are UUIDs: the message shown when the value isn't one. */
	uuidMessage?: string;
	description?: string;
	hint?: string;
}

/** What an operation may change: its own name, display name, description or hint. */
export type LocatorOverrides = Partial<Pick<INodeProperties, 'name' | 'displayName' | 'description' | 'hint'>>;

/** A resource locator that defaults to a searchable list (From List), with By ID as the alternative. */
function resourceLocator(options: LocatorOptions, overrides: LocatorOverrides = {}): INodeProperties {
	return {
		displayName: options.displayName,
		name: options.name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		...(options.description ? { description: options.description } : {}),
		...(options.hint ? { hint: options.hint } : {}),
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: options.listPlaceholder,
				typeOptions: { searchListMethod: options.searchListMethod, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: options.idPlaceholder,
				...(options.uuidMessage
					? {
							validation: [
								{
									type: 'regex' as const,
									properties: { regex: UUID_REGEX, errorMessage: options.uuidMessage },
								},
							],
						}
					: {}),
			},
		],
		...overrides,
	};
}

export const collectionLocator = (overrides?: LocatorOverrides): INodeProperties =>
	resourceLocator(
		{
			displayName: 'Collection',
			name: COLLECTION_PARAMETER,
			searchListMethod: 'searchCollections',
			listPlaceholder: 'Select a collection...',
			idPlaceholder: 'e.g. 1b4e28ba-2fa1-11d2-883f-0016d3cca427',
			uuidMessage: 'Enter a collection ID, such as 1b4e28ba-2fa1-11d2-883f-0016d3cca427',
		},
		overrides,
	);

export const documentLocator = (overrides?: LocatorOverrides): INodeProperties =>
	resourceLocator(
		{
			displayName: 'Document',
			name: 'documentId',
			searchListMethod: 'searchDocuments',
			listPlaceholder: 'Select a document...',
			idPlaceholder: 'e.g. 6fa459ea-ee8a-3ca4-894e-db77e160355e',
			uuidMessage: 'Enter a document ID, such as 6fa459ea-ee8a-3ca4-894e-db77e160355e',
			hint: 'The list shows the documents of the collection chosen above',
		},
		overrides,
	);

export const chatSessionLocator = (overrides?: LocatorOverrides): INodeProperties =>
	resourceLocator(
		{
			displayName: 'Chat Session',
			name: 'chatSessionId',
			searchListMethod: 'searchChatSessions',
			listPlaceholder: 'Select a chat session...',
			idPlaceholder: 'e.g. 9a7b3c1d-4e5f-4a6b-8c7d-0e1f2a3b4c5d',
			uuidMessage: 'Enter a chat session ID, such as 9a7b3c1d-4e5f-4a6b-8c7d-0e1f2a3b4c5d',
		},
		overrides,
	);

export const llmLocator = (overrides?: LocatorOverrides): INodeProperties =>
	resourceLocator(
		{
			displayName: 'LLM',
			name: 'llm',
			searchListMethod: 'searchLlms',
			listPlaceholder: 'Select an LLM...',
			idPlaceholder: 'e.g. meta-llama/Llama-3.3-70B-Instruct',
		},
		overrides,
	);

export const embeddingModelLocator = (overrides?: LocatorOverrides): INodeProperties =>
	resourceLocator(
		{
			displayName: 'Embedding Model',
			name: 'embeddingModel',
			searchListMethod: 'searchEmbeddingModels',
			listPlaceholder: 'Select an embedding model...',
			idPlaceholder: 'e.g. BAAI/bge-large-en-v1.5',
		},
		overrides,
	);
