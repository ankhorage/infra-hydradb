import type {
  InfraDestroyRequest,
  InfraExecutionContext,
  InfraServiceAdapter,
} from '@ankhorage/contracts/infra';

import { infraAdapterDescriptor } from '../../../constants/infra.js';
import { createHydraDbWorkload } from '../application/createHydraDbWorkload.js';

/*** Create the runtime-neutral persistent HydraDB infrastructure service adapter. */
export function createInfraAdapter(): InfraServiceAdapter {
  return {
    descriptor: infraAdapterDescriptor,
    validateAsync: (context) => Promise.resolve(validateHydraDb(context)),
    planAsync: (context) => Promise.resolve(planHydraDb(context)),
    desiredWorkloadsAsync: (context) => Promise.resolve(createHydraDbDesiredWorkloads(context)),
    reconcileAsync: (context) => Promise.resolve(reconcileHydraDb(context)),
    statusAsync: (context) => Promise.resolve(getHydraDbStatus(context)),
    destroyAsync: (context, request) => Promise.resolve(destroyHydraDb(context, request)),
  };
}
/*** Verify that the selected graph service is the canonical HydraDB provider. */
function validateHydraDb(context: InfraExecutionContext) {
  return context.desired.graphDatabase?.provider === 'hydradb'
    ? { ok: true as const, value: null, diagnostics: [] }
    : createHydraDbSelectionError();
}
/*** Describe an invalid or missing HydraDB graph service selection. */
function createHydraDbSelectionError() {
  return {
    ok: false as const,
    diagnostics: [
      {
        severity: 'error' as const,
        code: 'hydradb-selection-invalid',
        message: 'HydraDB requires the canonical HydraDB graph database selection.',
      },
    ],
  };
}
/*** Return the HydraDB workload only after provider selection has been validated. */
function createHydraDbDesiredWorkloads(context: InfraExecutionContext) {
  const validation = validateHydraDb(context);
  return validation.ok
    ? { ok: true as const, value: [createHydraDbWorkload(context)], diagnostics: [] }
    : validation;
}
/*** Describe creation only when this exact HydraDB service is absent from the prior ledger. */
function planHydraDb(context: InfraExecutionContext) {
  const validation = validateHydraDb(context);
  if (!validation.ok) return validation;
  const owner = createHydraDbOwner(context);
  const exists = hasPreviousOwner(context);
  return {
    ok: true as const,
    value: [
      {
        owner: owner.identity,
        operation: exists ? ('noop' as const) : ('create' as const),
        impact: 'none' as const,
        detail: `HydraDB graph service: ${exists ? 'noop' : 'create'}.`,
        dependsOn: owner.dependsOn,
      },
    ],
    diagnostics: [],
  };
}
/*** Record the service ownership and configured graph endpoint after runtime reconciliation. */
function reconcileHydraDb(context: InfraExecutionContext) {
  const { graphDatabase } = context.desired;
  if (graphDatabase?.provider !== 'hydradb') return createHydraDbSelectionError();
  const owner = createHydraDbOwner(context);
  return {
    ok: true as const,
    value: {
      resources: [owner],
      outputs: [
        {
          owner: owner.identity,
          name: 'endpoint',
          visibility: 'public' as const,
          value: graphDatabase.endpoint,
          environmentVariable: 'HYDRADB_ENDPOINT',
        },
      ],
    },
    diagnostics: [],
  };
}
/*** Report absence from the ledger or unknown current state without an owned runtime probe. */
function getHydraDbStatus(context: InfraExecutionContext) {
  const validation = validateHydraDb(context);
  if (!validation.ok) return validation;
  const owner = createHydraDbOwner(context);
  const hasPrevious = hasPreviousOwner(context);
  return {
    ok: true as const,
    value: [
      {
        owner: owner.identity,
        state: hasPrevious ? ('unknown' as const) : ('absent' as const),
        ...(hasPrevious
          ? {
              detail:
                'HydraDB was previously reconciled, but the service adapter has no current runtime observation.',
            }
          : {}),
      },
    ],
    diagnostics: [],
  };
}
/*** Reject destruction unless both request and confirmation match the current service scope. */
function destroyHydraDb(context: InfraExecutionContext, request: InfraDestroyRequest) {
  if (!isConfirmed(context, request))
    return {
      ok: false as const,
      diagnostics: [
        {
          severity: 'error' as const,
          code: 'hydradb-destroy-unconfirmed',
          message: 'HydraDB destroy requires exact project and environment confirmation.',
        },
      ],
    };
  return { ok: true as const, value: { resources: [], outputs: [] }, diagnostics: [] };
}
/*** Create the persistent service owner and its selected runtime workload dependency. */
function createHydraDbOwner(context: InfraExecutionContext) {
  return {
    identity: {
      projectId: context.projectId,
      environment: context.environment,
      adapter: 'hydradb' as const,
      resourceId: 'service',
    },
    externalId: `${context.projectId}-${context.environment}-hydradb`,
    persistent: true,
    retention: 'retain' as const,
    dependsOn: [
      {
        projectId: context.projectId,
        environment: context.environment,
        adapter: context.desired.deployment.runtime.provider,
        resourceId: 'workload:hydradb',
      },
    ],
  };
}
/*** Match only the exact service owner in the current project and environment ledger. */
function hasPreviousOwner(context: InfraExecutionContext): boolean {
  return (
    context.previous?.resources.some(
      ({ identity }) =>
        identity.projectId === context.projectId &&
        identity.environment === context.environment &&
        identity.adapter === 'hydradb' &&
        identity.resourceId === 'service',
    ) ?? false
  );
}
/*** Verify that the caller confirmed the exact project and environment being destroyed. */
function isConfirmed(context: InfraExecutionContext, request: InfraDestroyRequest): boolean {
  return (
    request.projectId === context.projectId &&
    request.environment === context.environment &&
    request.confirmation.projectId === context.projectId &&
    request.confirmation.environment === context.environment
  );
}
