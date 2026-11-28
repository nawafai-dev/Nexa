# Nexa AI Employee Integration Manifest

## Product layer

Nexa is the product and brand. AI Employee capabilities are implemented behind internal runtime and provider adapters.

## Internal components

- `services/hermes-agent` — internal agent runtime implementation.
- `services/chroma` — internal vector-store implementation.

These components are infrastructure and are not part of the Nexa product identity.

## Product code

- `lib/ai-workforce/provider.ts`
- `lib/ai-workforce/hermes-provider.ts`
- `lib/ai-workforce/hermes-client.ts`
- `lib/ai-workforce/knowledge-client.ts`
- Employee, Task, Knowledge, Memory, Approval, Usage, Audit, and Tool Gateway services/APIs.

## Runtime contract

Nexa calls the configured AI provider through `AIProvider`. The browser never calls an internal agent runtime or vector store directly.
