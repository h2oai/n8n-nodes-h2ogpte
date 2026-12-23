import nock from 'nock';

import { DUMMY_API_KEY, DUMMY_SERVER, outputOf, runWorkflow, useNock } from '../../harness';
import workflow from './share_collection.workflow.json';

useNock();

describe('v1 Collection → Shares a Collection to a User, as a workflow', () => {
	it('sends the real collection and user in the URL (fixed in 0.1.3) and gives the output 0.1.3 gave', async () => {
		const api = nock(DUMMY_SERVER, { reqheaders: { authorization: `Bearer ${DUMMY_API_KEY}` } })
			.put('/api/v1/collections/my-collection/permissions/jane.doe')
			.reply(204);

		const run = await runWorkflow(workflow as never);

		expect(api.isDone()).toBe(true);
		expect(run.data.resultData.error).toBeUndefined();
		expect(outputOf(run)['Share Collection']).toEqual(workflow.pinData['Share Collection']);
		expect(JSON.stringify(run)).not.toContain(DUMMY_API_KEY);
	});
});
