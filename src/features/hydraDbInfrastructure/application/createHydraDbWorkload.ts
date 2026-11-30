import type { InfraExecutionContext, InfraWorkloadSpec } from '@ankhorage/contracts/infra';

/*** Project an explicit HydraDB selection into one persistent local-object-store workload. */
export function createHydraDbWorkload(context: InfraExecutionContext): InfraWorkloadSpec {
  const { graphDatabase } = context.desired;
  if (graphDatabase?.provider !== 'hydradb')
    throw new Error('HydraDB requires the canonical HydraDB graph database selection.');
  return {
    id: 'hydradb',
    artifact: {
      kind: 'image',
      image:
        'ghcr.io/hydra-db/hydradb@sha256:6edb164cfe06015443bbc67003c68ee5e04e42b2d4f088779867ff1654b9bc0b',
    },
    ports: { http: { port: 8443 } },
    environment: {
      CLOUD_PROVIDER: { kind: 'literal', value: 'local' },
      GRAPH_ALLOW_PLAINTEXT: { kind: 'literal', value: 'true' },
      GRAPH_AUTH_TOKEN_FILE: {
        kind: 'literal',
        value: '/var/run/secrets/slatedb-graph/auth-token',
      },
      GRAPH_CELL_ID: { kind: 'literal', value: 'cell-0' },
      GRAPH_CELLS: { kind: 'literal', value: 'cell-0' },
      GRAPH_CYPHER_ENGINE: { kind: 'literal', value: graphDatabase.cypherEngine },
      GRAPH_CYPHER_MUTATION_ATOMICITY: { kind: 'literal', value: graphDatabase.mutationAtomicity },
      GRAPH_DATA_CACHE_DIR: { kind: 'literal', value: '/var/lib/hydradb/cache' },
      GRAPH_DATA_PATH: { kind: 'literal', value: 'data' },
      GRAPH_HTTP_ADDR: { kind: 'literal', value: '0.0.0.0:8443' },
      GRAPH_ID: { kind: 'literal', value: 'default' },
      GRAPH_NAMESPACE: { kind: 'literal', value: 'default' },
      LOCAL_PATH: { kind: 'literal', value: '/var/lib/hydradb/store' },
    },
    files: {
      '/var/run/secrets/slatedb-graph/auth-token': {
        kind: 'secret',
        reference: graphDatabase.credentials,
      },
    },
    health: { kind: 'http', port: 8443, path: '/healthz' },
    persistence: {
      cache: { id: 'cache', mountPath: '/var/lib/hydradb/cache', sizeGiB: 2, retention: 'retain' },
      store: { id: 'store', mountPath: '/var/lib/hydradb/store', sizeGiB: 20, retention: 'retain' },
    },
    exposure: 'internal',
    replicas: 1,
  };
}
