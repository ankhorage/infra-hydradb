import type { InfraExecutionContext } from '@ankhorage/contracts/infra';
import { INFRA_ADAPTER_CATALOG, isInfraAdapterDescriptor } from '@ankhorage/contracts/infra';
import { describe, expect, test } from 'bun:test';

import { createInfraAdapter, infraAdapterDescriptor } from './index.js';

describe('HydraDB infrastructure adapter', () => {
  test('exports its Contracts catalog descriptor and canonical factory', testDescriptorExport);
  test(
    'preserves the pinned internal workload, health endpoint, storage and authentication reference',
    testPersistentWorkload,
  );
  test(
    'reports unknown instead of ready from a previous ledger or configured endpoint',
    testUnknownStatus,
  );
  test(
    'rejects an unselected provider and mismatched destruction confirmation',
    testInvalidSelectionAndDestroy,
  );
});

function testDescriptorExport(): void {
  expect(infraAdapterDescriptor).toEqual(INFRA_ADAPTER_CATALOG.hydradb);
  expect(infraAdapterDescriptor.package).toBe('@ankhorage/infra-hydradb');
  expect(isInfraAdapterDescriptor(infraAdapterDescriptor)).toBe(true);
  expect(createInfraAdapter().descriptor).toBe(infraAdapterDescriptor);
}
async function testPersistentWorkload(): Promise<void> {
  const context = createContext();
  const { graphDatabase } = context.desired;
  if (graphDatabase?.provider !== 'hydradb') throw new Error('Expected HydraDB fixture.');
  const workloads = await createInfraAdapter().desiredWorkloadsAsync(context);
  expect(workloads.ok).toBe(true);
  if (!workloads.ok) return;
  const [workload] = workloads.value;
  expect(workload?.id).toBe('hydradb');
  expect(workload?.artifact).toEqual({
    kind: 'image',
    image:
      'ghcr.io/hydra-db/hydradb@sha256:6edb164cfe06015443bbc67003c68ee5e04e42b2d4f088779867ff1654b9bc0b',
  });
  expect(workload?.ports).toEqual({ http: { port: 8443 } });
  expect(workload?.health).toEqual({ kind: 'http', port: 8443, path: '/healthz' });
  expect(workload?.exposure).toBe('internal');
  expect(workload?.files).toEqual({
    '/var/run/secrets/slatedb-graph/auth-token': {
      kind: 'secret',
      reference: graphDatabase.credentials,
    },
  });
}
async function testUnknownStatus(): Promise<void> {
  const adapter = createInfraAdapter();
  const reconciled = await adapter.reconcileAsync(createContext(), []);
  if (!reconciled.ok) throw new Error('Expected reconciliation to succeed.');
  const status = await adapter.statusAsync({
    ...createContext(),
    previous: {
      schemaVersion: 1,
      projectId: 'sample',
      environment: 'local',
      targets: [],
      resources: reconciled.value.resources,
      outputs: reconciled.value.outputs,
      artifacts: [],
    },
  });
  expect(status).toEqual({
    ok: true,
    value: [expect.objectContaining({ state: 'unknown' })],
    diagnostics: [],
  });
}
async function testInvalidSelectionAndDestroy(): Promise<void> {
  const adapter = createInfraAdapter();
  const invalid = await adapter.validateAsync({
    ...createContext(),
    desired: { deployment: createContext().desired.deployment },
  });
  const rejected = await adapter.destroyAsync(createContext(), {
    projectId: 'sample',
    environment: 'local',
    confirmation: { projectId: 'other', environment: 'local' },
    persistence: { policy: 'retain' },
  });
  expect(invalid.ok).toBe(false);
  expect(rejected.ok).toBe(false);
}

/*** Create a valid portable HydraDB execution context without resolved secrets. */
function createContext(): InfraExecutionContext {
  return {
    projectId: 'sample',
    environment: 'local',
    desired: {
      deployment: { compute: { provider: 'local' }, runtime: { provider: 'docker-compose' } },
      graphDatabase: {
        provider: 'hydradb',
        endpoint: 'http://127.0.0.1:8443',
        credentials: {
          source: 'secret-store',
          projectId: 'sample',
          environment: 'local',
          ref: 'graph/hydradb',
          key: 'token',
        },
        cypherEngine: 'datafusion',
        mutationAtomicity: 'statement',
      },
    },
    credentials: {
      findAsync: () => Promise.resolve({ ok: true, value: null, diagnostics: [] }),
      resolveAsync: () => Promise.resolve({ ok: true, value: {}, diagnostics: [] }),
      persistAsync: () => Promise.resolve({ ok: true, value: null, diagnostics: [] }),
    },
    secrets: { resolveAsync: () => Promise.resolve({ ok: true, value: 'token', diagnostics: [] }) },
  };
}
