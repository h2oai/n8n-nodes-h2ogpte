# n8n-nodes-h2ogpte

This is an n8n community node that integrates n8n with h2oGPTe.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/verified-install/) in the n8n community nodes documentation.

## Configuration

Before using this node, you need to configure your h2oGPTe credentials:

### Step 1: Create API Key

1. Log in to <https://h2ogpte.genai.h2o.ai>
2. Navigate to Settings > API Keys and create or get the API key.

### Step 2: Create h2oGPTe Credentials on your n8n instance

1. In n8n, go to Settings → Credentials
2. Add a new credential for "h2oGPTe API"
3. Enter your h2oGPTe instance URL (e.g., <https://h2ogpte.genai.h2o.ai>) and API token (e.g., sk-...)

## Supported Resources

This node provides full coverage of the h2oGPTe API. Additional documentation about the h2oGPTe API can be found in the official [h2oGPTe documentation](https://h2oai.github.io/h2ogpte/index.html).

## Publishing

`.github/workflows/npm-publish.yaml` publishes the package to npm when a GitHub release is published or a `v*` tag is pushed. The tag must match the `version` in `package.json` (`v0.1.3` for `0.1.3`). Versions with a prerelease suffix (`0.2.0-beta.1`) go out under the `next` dist-tag.

The workflow authenticates with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers) through GitHub Actions OIDC, so no npm token is needed and every version carries a provenance attestation. If a token is ever needed as a fallback, it goes in the `NPM_TOKEN` repository secret, never in the code. Nothing sensitive is committed to this public repository. The job runs in the `npm` environment, which only accepts deployments from `main` and `v*` tags.

To release:

1. Bump `version` in `package.json` in a pull request and merge it.
2. Create a release on GitHub with a new tag `v<version>` on `main`.

## License

[MIT](https://github.com/n8n-io/n8n-nodes-starter/blob/master/LICENSE.md)
