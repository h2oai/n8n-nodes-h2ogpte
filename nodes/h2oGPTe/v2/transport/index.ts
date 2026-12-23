import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
} from 'n8n-workflow';

import type { ErrorContext } from './errors';
import { connectionError, httpStatusError } from './errors';

export const CREDENTIAL_TYPE = 'h2oGPTeApi';

export interface RequestOptions extends ErrorContext {
	body?: IDataObject | FormData;
	qs?: IDataObject;
	headers?: IDataObject;
}

type Context = IExecuteFunctions | ILoadOptionsFunctions;

/** The credential's URL without trailing slashes, as the credential test does. */
export async function serverUrl(this: Context): Promise<string> {
	const credentials = await this.getCredentials<{ url: string }>(CREDENTIAL_TYPE);
	return String(credentials.url).replace(/\/+$/, '');
}

/**
 * Calls the h2oGPTe REST API (/api/v1) through n8n's httpRequestWithAuthentication.
 * HTTP statuses are checked here rather than by the helper, so every n8n version
 * gives the same messages.
 */
export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	endpoint: string,
	{ body, qs, headers, ...errorContext }: RequestOptions = {},
): Promise<unknown> {
	const server = await serverUrl.call(this);
	const isMultipart = body instanceof FormData;
	const options: IHttpRequestOptions = {
		method,
		baseURL: `${server}/api/v1`,
		url: endpoint,
		qs,
		headers,
		body,
		// FormData sets its own multipart Content-Type with the boundary.
		json: isMultipart ? undefined : true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};

	let response: IN8nHttpFullResponse;
	try {
		response = (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL_TYPE,
			options,
		)) as IN8nHttpFullResponse;
	} catch (caught) {
		// Always a new error with only the message and network code: whatever the
		// helper threw may hold the request and its Authorization header.
		throw connectionError(this.getNode(), caught as Error, server, errorContext);
	}

	if (response.statusCode >= 400) {
		throw httpStatusError(this.getNode(), response.statusCode, response.body, errorContext);
	}
	return response.body;
}
