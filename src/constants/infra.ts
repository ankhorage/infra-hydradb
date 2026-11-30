import type { InfraAdapterDescriptor } from '@ankhorage/contracts/infra';
import { INFRA_ADAPTER_CATALOG } from '@ankhorage/contracts/infra';

/*** Canonical Contracts-backed identity used for HydraDB adapter discovery and conformance. */
export const infraAdapterDescriptor =
  INFRA_ADAPTER_CATALOG.hydradb satisfies InfraAdapterDescriptor<'hydradb'>;
