import { NodeApiError } from 'n8n-workflow';

import { apiRequest } from '../../nodes/h2oGPTe/v2/transport';
import { connectionError, httpStatusError } from '../../nodes/h2oGPTe/v2/transport/errors';
import { BANNED_WORDS, DUMMY_API_KEY, everythingIn, fakeContext, node } from './context';

async function thrownBy(promise: Promise<unknown>): Promise<NodeApiError> {
	try {
		await promise;
	} catch (caught) {
		return caught as NodeApiError;
	}
	throw new Error('Expected the call to throw');
}

describe('apiRequest', () => {
	it('sends through httpRequestWithAuthentication with the h2oGPTe credential and returns the body', async () => {
		const { context, requests } = fakeContext({ responses: [{ statusCode: 200, body: [{ id: 'c1' }] }] });

		const body = await apiRequest.call(context, 'GET', '/collections', { qs: { limit: 10 } });

		expect(body).toEqual([{ id: 'c1' }]);
		expect(requests).toHaveLength(1);
		expect(requests[0].credentialType).toBe('h2oGPTeApi');
		expect(requests[0].options).toMatchObject({
			method: 'GET',
			baseURL: 'https://h2ogpte.example.com/api/v1',
			url: '/collections',
			qs: { limit: 10 },
			json: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		});
	});

	it('passes a JSON body through', async () => {
		const { context, requests } = fakeContext({ responses: [{ statusCode: 200, body: { id: 'c2' } }] });
		await apiRequest.call(context, 'POST', '/collections', { body: { name: 'Test' } });
		expect(requests[0].options).toMatchObject({ method: 'POST', body: { name: 'Test' }, json: true });
	});

	it.each([
		['https://h2ogpte.example.com', 'https://h2ogpte.example.com/api/v1'],
		['https://h2ogpte.example.com///', 'https://h2ogpte.example.com/api/v1'],
		['http://127.0.0.1:8099/', 'http://127.0.0.1:8099/api/v1'],
	])('builds the base URL from the credential URL %s', async (credentialsUrl, baseURL) => {
		const { context, requests } = fakeContext({ credentialsUrl, responses: [{ statusCode: 200, body: {} }] });
		await apiRequest.call(context, 'GET', '/models');
		expect(requests[0].options.baseURL).toBe(baseURL);
	});

	it('sends a FormData body as multipart, without json and without a Content-Type of its own', async () => {
		const { context, requests } = fakeContext({
			responses: [{ statusCode: 200, body: { id: 'u1', filename: 'a.txt' } }],
		});
		const form = new FormData();
		form.append('file', new Blob(['x']), 'a.txt');

		await apiRequest.call(context, 'PUT', '/uploads', { body: form });

		expect(requests[0].options.body).toBe(form);
		expect(requests[0].options.json).toBeUndefined();
		expect(requests[0].options.headers?.['Content-Type']).toBeUndefined();
	});

	it.each([
		[400, { message: 'name must not be empty' }, undefined, /^h2oGPTe rejected the request: name must not be empty \[item 3\]$/, /Check the node's parameters/],
		[422, { message: 'limit must be at most 100' }, 'Limit', /^h2oGPTe didn't accept the value of 'Limit': limit must be at most 100 \[item 3\]$/, /Change 'Limit'/],
		[401, { message: 'Unauthorized' }, undefined, /^h2oGPTe didn't accept the API key \[item 3\]$/, /Bearer Token/],
		[403, { message: 'Forbidden' }, undefined, /doesn't allow this.*: Forbidden \[item 3\]$/, /permission/],
		[404, { message: 'Collection not found' }, undefined, /couldn't find the collection: Collection not found \[item 3\]$/, /Check the ID/],
		[409, { message: 'Collection already exists' }, undefined, /conflicts with .*: Collection already exists \[item 3\]$/, /already exists/],
		[413, undefined, undefined, /too large for h2oGPTe \[item 3\]$/, /smaller file/],
		[429, undefined, undefined, /too many requests \[item 3\]$/, /Wait/],
		[503, { message: 'Service Unavailable' }, undefined, /couldn't complete the request \(HTTP 503\): Service Unavailable \[item 3\]$/, /again later/],
	])('turns HTTP %s into a NodeApiError in n8n style', async (statusCode, body, parameter, message, description) => {
		const { context } = fakeContext({ responses: [{ statusCode, body }] });

		const thrown = await thrownBy(
			apiRequest.call(context, 'GET', '/collections/c1', { itemIndex: 3, notFound: 'the collection', parameter }),
		);

		expect(thrown).toBeInstanceOf(NodeApiError);
		expect(thrown.message).toMatch(message);
		expect(thrown.description).toMatch(description);
		expect(thrown.httpCode).toBe(String(statusCode));
	});

	it('names the h2oGPTe URL field when the server can’t be reached', async () => {
		const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8099'), { code: 'ECONNREFUSED' });
		const { context } = fakeContext({ credentialsUrl: 'http://127.0.0.1:8099/', responses: [{ throw: refused }] });

		const thrown = await thrownBy(apiRequest.call(context, 'GET', '/collections', { itemIndex: 0 }));

		expect(thrown).toBeInstanceOf(NodeApiError);
		expect(thrown.message).toBe("Couldn't reach h2oGPTe at http://127.0.0.1:8099 [item 0]");
		expect(thrown.description).toMatch(/'h2oGPTe URL'/);
	});

	it.each([
		['refused', Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8099'), { code: 'ECONNREFUSED' })],
		['DNS', Object.assign(new Error('getaddrinfo ENOTFOUND h2ogpte.invalid'), { code: 'ENOTFOUND' })],
		['time-out', Object.assign(new Error('timeout of 300000ms exceeded'), { code: 'ECONNABORTED' })],
	])('gives the URL message for a %s connection', async (_kind, cause) => {
		const { context } = fakeContext({ responses: [{ throw: cause }] });
		const thrown = await thrownBy(apiRequest.call(context, 'GET', '/collections'));
		expect(thrown.message).toBe("Couldn't reach h2oGPTe at https://h2ogpte.example.com");
	});
});

describe('the API key never shows up', () => {
	// What an HTTP client's error can carry: the request, with its Authorization header.
	const leakyError = () =>
		Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8099'), {
			code: 'ECONNREFUSED',
			config: { headers: { Authorization: `Bearer ${DUMMY_API_KEY}` } },
			request: { _header: `GET /api/v1/collections HTTP/1.1\r\nAuthorization: Bearer ${DUMMY_API_KEY}\r\n` },
		});

	it('when the request never gets an answer', async () => {
		const { context } = fakeContext({ responses: [{ throw: leakyError() }] });
		const thrown = await thrownBy(apiRequest.call(context, 'GET', '/collections', { itemIndex: 0 }));
		expect(everythingIn(thrown)).not.toContain(DUMMY_API_KEY);
	});

	it('when the HTTP helper itself throws a NodeApiError that carries the request', async () => {
		const fromHelper = new NodeApiError(node, leakyError() as never);
		const { context } = fakeContext({ responses: [{ throw: fromHelper }] });
		const thrown = await thrownBy(apiRequest.call(context, 'GET', '/collections'));
		expect(everythingIn(thrown)).not.toContain(DUMMY_API_KEY);
	});

	it.each([400, 401, 403, 404, 409, 413, 422, 429, 500])('in the NodeApiError for HTTP %s', async (statusCode) => {
		const { context } = fakeContext({ responses: [{ statusCode, body: { message: 'Not allowed' } }] });
		const thrown = await thrownBy(apiRequest.call(context, 'GET', '/collections'));
		expect(everythingIn(thrown)).not.toContain(DUMMY_API_KEY);
	});
});

describe('message copy', () => {
	const statuses = [400, 401, 402, 403, 404, 409, 413, 418, 422, 429, 500, 502, 503];
	const contexts = [{}, { itemIndex: 2, notFound: 'the document', parameter: 'Collection' }];
	const errors = [
		...statuses.flatMap((status) =>
			contexts.flatMap((context) => [
				httpStatusError(node, status, { message: 'detail' }, context),
				httpStatusError(node, status, undefined, context),
			]),
		),
		connectionError(node, new Error('connect ECONNREFUSED'), 'https://h2ogpte.example.com', {}),
	];

	it.each(errors.map((error) => [error.message, error]))('%s: says what to do, with none of the banned words', (_m, error) => {
		expect(error.message).not.toMatch(BANNED_WORDS);
		expect(error.description).toBeTruthy();
		expect(error.description).not.toMatch(BANNED_WORDS);
	});
});
