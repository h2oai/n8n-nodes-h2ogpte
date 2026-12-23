import nock from 'nock';

import { DUMMY_API_KEY, DUMMY_SERVER, outputOf, runWorkflow, useNock } from '../../harness';
import workflow from './list_collections.workflow.json';

useNock();

describe('v1 Collection → List Collections, as a workflow', () => {
	it('sends the request 0.1.3 sent and gives the output 0.1.3 gave', async () => {
		const expected = workflow.pinData['List Collections'];
		const api = nock(DUMMY_SERVER, { reqheaders: { authorization: `Bearer ${DUMMY_API_KEY}` } })
			.get('/api/v1/collections')
			.reply(200, [expected[0].json]);

		const run = await runWorkflow(workflow as never);

		expect(api.isDone()).toBe(true);
		expect(run.data.resultData.error).toBeUndefined();
		expect(outputOf(run)['List Collections']).toEqual(expected);
		expect(JSON.stringify(run)).not.toContain(DUMMY_API_KEY);
	});
});
