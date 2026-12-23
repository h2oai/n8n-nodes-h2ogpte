import type {
	IBinaryData,
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

/** What the mocked httpRequestWithAuthentication answers, in order. */
export type FakeResponse =
	| { statusCode: number; body?: unknown }
	| { throw: Error };

export interface FakeContextOptions {
	parameters?: Record<string, unknown> | Array<Record<string, unknown>>;
	items?: INodeExecutionData[];
	responses?: FakeResponse[];
	continueOnFail?: boolean;
	credentialsUrl?: string;
	/** For load options: the node's current parameter values, as the editor has them. */
	currentParameters?: Record<string, unknown>;
}

export const node: INode = {
	id: 'node-1',
	name: 'h2oGPTe',
	type: 'n8n-nodes-h2ogpte.h2oGpTe',
	typeVersion: 2,
	position: [0, 0],
	parameters: {},
};

export function textItem(text: string, fileName = 'hello.txt', mimeType = 'text/plain'): INodeExecutionData {
	const binary: IBinaryData = {
		data: Buffer.from(text).toString('base64'),
		mimeType,
		fileName,
		fileSize: String(Buffer.byteLength(text)),
	};
	return { json: {}, binary: { data: binary } };
}

/**
 * A hand-made IExecuteFunctions: parameters per item, binary data from the items,
 * and a queue of HTTP responses. Records every request it receives.
 */
export function fakeContext(options: FakeContextOptions = {}) {
	const items: INodeExecutionData[] = options.items ?? [{ json: {} }];
	const responses = [...(options.responses ?? [])];
	const requests: Array<{ credentialType: string; options: IHttpRequestOptions }> = [];
	const controller = new AbortController();

	const parametersFor = (itemIndex: number): Record<string, unknown> =>
		Array.isArray(options.parameters) ? options.parameters[itemIndex] ?? {} : options.parameters ?? {};

	const context = {
		getNode: () => node,
		getInputData: () => items,
		continueOnFail: () => options.continueOnFail ?? false,
		getExecutionCancelSignal: () => controller.signal,
		getCredentials: async () => ({
			url: options.credentialsUrl ?? 'https://h2ogpte.example.com/',
			token: DUMMY_API_KEY,
		}),
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			const value = name
				.split('.')
				.reduce<unknown>((current, key) => (current as IDataObject | undefined)?.[key], parametersFor(itemIndex));
			if (value === undefined) {
				if (fallback !== undefined) return fallback;
				throw new Error(`No value for parameter '${name}' in the test`);
			}
			return value;
		},
		getCurrentNodeParameter: (name: string, readOptions?: { extractValue?: boolean }) => {
			const value = options.currentParameters?.[name];
			if (readOptions?.extractValue && value !== null && typeof value === 'object' && 'value' in value) {
				return (value as { value: unknown }).value;
			}
			return value;
		},
		helpers: {
			httpRequestWithAuthentication: async (credentialType: string, requestOptions: IHttpRequestOptions) => {
				requests.push({ credentialType, options: requestOptions });
				const next = responses.shift();
				if (!next) throw new Error(`No fake response left for ${requestOptions.method} ${requestOptions.url}`);
				if ('throw' in next) throw next.throw;
				return { statusCode: next.statusCode, headers: {}, body: next.body };
			},
			assertBinaryData: (itemIndex: number, propertyName: string) => {
				const binary = items[itemIndex]?.binary?.[propertyName];
				if (!binary) {
					throw new NodeOperationError(node, `This operation expects the node's input data to contain a binary file '${propertyName}', but none was found [item ${itemIndex}]`);
				}
				return binary;
			},
			getBinaryDataBuffer: async (itemIndex: number, propertyName: string) =>
				Buffer.from(items[itemIndex].binary![propertyName].data, 'base64'),
		},
	};

	return {
		context: context as unknown as IExecuteFunctions,
		loadOptionsContext: context as unknown as ILoadOptionsFunctions,
		requests,
		cancel: () => controller.abort(),
		remainingResponses: () => responses.length,
	};
}

/** A clock for the polling helper: sleeping only moves fake time forward. */
export function fakeClock(onSleep?: (ms: number) => void) {
	let time = 1_000_000;
	const sleeps: number[] = [];
	return {
		sleeps,
		now: () => time,
		sleep: async (ms: number) => {
			sleeps.push(ms);
			time += ms;
			onSleep?.(ms);
		},
	};
}

/** A made-up API key. Tests check it never appears in a message, description or error. */
export const DUMMY_API_KEY = 'dummy-api-key-0000-not-real';

/**
 * Everything an n8n error carries that could be shown or logged: its message,
 * description, stack and every own property (enumerable or not), as JSON.
 */
export function everythingIn(error: unknown): string {
	const seen = new WeakSet<object>();
	const walk = (value: unknown, depth: number): unknown => {
		if (value === null || typeof value !== 'object') return value;
		if (seen.has(value) || depth > 6) return '[seen]';
		seen.add(value);
		const out: Record<string, unknown> = {};
		for (const key of Object.getOwnPropertyNames(value)) {
			out[key] = walk((value as Record<string, unknown>)[key], depth + 1);
		}
		return out;
	};
	return JSON.stringify(walk(error, 0));
}

/** Words the UX guidelines keep out of messages shown to users. */
export const BANNED_WORDS = /\b(error|errors|problem|problems|failure|failures|mistake|mistakes)\b/i;
