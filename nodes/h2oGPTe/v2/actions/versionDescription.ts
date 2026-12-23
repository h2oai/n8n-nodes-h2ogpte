import type { INodeProperties } from 'n8n-workflow';

import * as chat from './chat/Chat.resource';
import * as collection from './collection/Collection.resource';
import * as document from './document/Document.resource';

export const versionProperties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Chat', value: 'chat' },
			{ name: 'Collection', value: 'collection' },
			{ name: 'Document', value: 'document' },
		],
		default: 'document',
	},
	...chat.description,
	...collection.description,
	...document.description,
];
