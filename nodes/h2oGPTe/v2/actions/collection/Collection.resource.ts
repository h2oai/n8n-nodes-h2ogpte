import type { INodeProperties } from 'n8n-workflow';

import type { Operation } from '../router';

/** Collection operations, by value. Empty until a later branch adds the first one. */
export const operations: Record<string, Operation> = {};

/** The Collection resource's parameters: its Operation list and each operation's fields. */
export const description: INodeProperties[] = [];
