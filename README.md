# mcp-policy-test v0.1.0

A local-first TypeScript test kit that checks which tools each role can see and call on a synthetic MCP server you own. It uses the official MCP SDK client and server over `InMemoryTransport.createLinkedPair()`. No ports, credentials, remote service, or auth implementation are used at runtime or in tests.

## Local quickstart

Clone or copy this source directory locally, then run from its root with Node.js 24 LTS:

```sh
npm ci
npm test
npx tsc --noEmit
```

Install dependencies from this checkout. The package is not published to npm.

## API and fixture contract

`definePolicy(config)` validates `roles`. Each role declares `canList`, `canCall`, and `denied` tool names, plus optional `sampleArgs` keyed by tool. Listed tools must be callable. Every tool named anywhere in the matrix must be classified as callable or denied for each role. Duplicate names, empty roles, and overlap fail validation. `verifyPolicy({ createServer, policy, defaultArgs })` compares exact discovery lists, flags newly discovered names outside the policy union, calls every allowed and denied tool, and returns `{ passed, violations }`.

`createServer({ role })` must create a **fresh** SDK `Server` and return `{ server, snapshot }`. The runner creates a fresh server and linked transport for each discovery or execution case. `snapshot()` must return JSON-serializable synthetic state; the runner compares it before and after denied calls. Use stable mock data. Supply valid synthetic arguments through role `sampleArgs` or `defaultArgs`. Never put credentials or private payloads in those fixtures.

For a denied call, the fixture must return an MCP tool result with `isError: true` and `structuredContent: { code: 'POLICY_DENIED' }`. A bad-input result, missing tool, transport failure, or internal failure is reported separately and does not count as an access denial. The check verifies the fixture contract and observed SDK behavior; it is not an audit or proof of an external authorization system.

Example adapter for a synthetic server owned by your project:

```ts
import { verifyPolicy, formatCi } from './src/index.js';
import { createSampleServer } from './examples/sample-server.js';
import { policy } from './examples/access.policy.js';

const result = await verifyPolicy({ createServer: createSampleServer, policy });
console.log(formatCi(result));
if (!result.passed) process.exitCode = 1;
```

The full issue tracker matrix is in `examples/access.policy.ts`: viewer can list and get issues; maintainer also closes; admin also deletes. The synthetic store starts with issues 101, 102, and 103. See `tests/policy.spec.ts` for the runnable verification entry point.

The reporter emits role, surface, tool, expected and actual summaries. It does not include argument values, returned tool content, or snapshots. A mocked failed verification is tested to show red CI formatting without making the sample server vulnerable.

## Optional CI

`.github/workflows/test.yml` runs install, tests, and typecheck on Node.js 24. The workflow is manually triggered from the Actions tab.

## License

[MIT](LICENSE).

## Service offer

**Custom MCP Policy Test Setup: $499 fixed price.** Scope is agreed before invoicing. It covers one TypeScript MCP server, an agreed role matrix, synthetic test fixtures, a GitHub Actions check, and a PR for customer review (or a patch if repository access is unavailable). It does not promise a passing result or a merge. Production credentials are not needed. To discuss setup, email [kayne@innerpathsanctuary.com](mailto:kayne@innerpathsanctuary.com?subject=MCP%20Policy%20Test%20Setup).
