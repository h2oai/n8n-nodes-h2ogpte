import type { INode, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

/** ` [item X]` when the item is known, as n8n's UX guidelines ask. */
export const itemSuffix = (itemIndex?: number): string =>
	itemIndex === undefined ? '' : ` [item ${itemIndex}]`;

/** h2oGPTe's error bodies are `{ message }` (from h2ogpte REST models: EndpointError). */
export function serverMessage(body: unknown): string | undefined {
	if (body !== null && typeof body === 'object') {
		const message = (body as { message?: unknown }).message;
		if (typeof message === 'string' && message.trim() !== '') return message.trim();
	}
	if (typeof body === 'string' && body.trim() !== '') return body.trim().slice(0, 300);
	return undefined;
}

export interface ErrorContext {
	itemIndex?: number;
	/** What a 404 means for this call, e.g. "the collection". */
	notFound?: string;
	/** The display name of the parameter whose value h2oGPTe checks, for 400 and 422. */
	parameter?: string;
}

/** Turns an HTTP status of 400 or more into a NodeApiError: what happened, and how to fix it. */
export function httpStatusError(
	node: INode,
	statusCode: number,
	body: unknown,
	{ itemIndex, notFound, parameter }: ErrorContext = {},
): NodeApiError {
	const detail = serverMessage(body);
	const withDetail = (text: string) => (detail ? `${text}: ${detail}` : text);

	let message: string;
	let description: string;
	if ((statusCode === 400 || statusCode === 422) && parameter) {
		message = withDetail(`h2oGPTe didn't accept the value of '${parameter}'`);
		description = `Change '${parameter}' and run the node again. h2oGPTe's message says what it expects.`;
	} else if (statusCode === 401) {
		message = "h2oGPTe didn't accept the API key";
		description = 'Check the Bearer Token in the h2oGPTe API credential, or create a new API key in h2oGPTe';
	} else if (statusCode === 403) {
		message = withDetail("h2oGPTe doesn't allow this for the API key's user");
		description = 'Ask an h2oGPTe admin for permission, or use an API key of a user who has access';
	} else if (statusCode === 404) {
		message = withDetail(`h2oGPTe couldn't find ${notFound ?? 'what was asked for'}`);
		description = 'Check the ID, or pick the item from the list';
	} else if (statusCode === 409) {
		message = withDetail("h2oGPTe couldn't do this because it conflicts with what's already there");
		description =
			'Check in h2oGPTe whether it already exists or is still being processed, then run the node again';
	} else if (statusCode === 413) {
		message = 'The file is too large for h2oGPTe';
		description = 'Use a smaller file, or ask an h2oGPTe admin to raise the upload limit';
	} else if (statusCode === 429) {
		message = 'h2oGPTe received too many requests';
		description = 'Wait a moment and run the node again, or process fewer items at once';
	} else if (statusCode >= 500) {
		message = withDetail(`h2oGPTe couldn't complete the request (HTTP ${statusCode})`);
		description =
			"Run the node again later. If it keeps happening, ask your h2oGPTe admin about the server's status";
	} else {
		message = withDetail('h2oGPTe rejected the request');
		description = "Check the node's parameters: h2oGPTe's message says which value it couldn't use";
	}

	// Only the response body goes into the error: never the request, which carries the API key.
	const response: JsonObject =
		body !== null && typeof body === 'object' ? (body as JsonObject) : { body: String(body ?? '') };
	return new NodeApiError(node, response, {
		message: `${message}${itemSuffix(itemIndex)}`,
		description,
		httpCode: String(statusCode),
		itemIndex,
	});
}

/**
 * For requests that never got an HTTP response: refused, DNS, TLS, time-outs.
 * Keeps only the cause's message and network code: the HTTP client's error also
 * holds the request, Authorization header included.
 */
export function connectionError(
	node: INode,
	cause: Error,
	serverUrl: string,
	{ itemIndex }: ErrorContext = {},
): NodeApiError {
	const networkCode = (cause as { code?: unknown }).code;
	return new NodeApiError(
		node,
		// Not under `code`: NodeApiError swaps the message for its own text when it
		// sees a common network code such as ECONNREFUSED.
		{
			message: String(cause.message ?? ''),
			...(typeof networkCode === 'string' ? { networkCode } : {}),
		},
		{
			message: `Couldn't reach h2oGPTe at ${serverUrl}${itemSuffix(itemIndex)}`,
			description:
				"Check the 'h2oGPTe URL' in the h2oGPTe API credential, and that n8n can reach that address",
			itemIndex,
		},
	);
}
