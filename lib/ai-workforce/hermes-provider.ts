import type { AIProvider, AIRunResult } from './provider';
import { createHermesRun, getHermesRun, stopHermesRun } from './hermes-client';

function map(run: any): AIRunResult {
  const status = String(run?.status || 'RUNNING').toUpperCase();
  return {
    runId: String(run?.run_id || run?.id || ''),
    status,
    result:
      typeof run?.result === 'string'
        ? run.result
        : typeof run?.output === 'string'
          ? run.output
          : undefined,
    error: run?.error ? String(run.error) : undefined,
    usage: run?.usage
      ? {
          inputTokens: Number(
            run.usage.input_tokens || run.usage.inputTokens || 0
          ),
          outputTokens: Number(
            run.usage.output_tokens || run.usage.outputTokens || 0
          ),
          model: run.usage.model ? String(run.usage.model) : undefined,
          estimatedCost: run.usage.estimated_cost
            ? Number(run.usage.estimated_cost)
            : undefined,
        }
      : undefined,
  };
}

export const hermesProvider: AIProvider = {
  async createRun(input) {
    return map(await createHermesRun(input));
  },
  async getRun(id) {
    return map(await getHermesRun(id));
  },
  async stopRun(id) {
    await stopHermesRun(id);
  },
};
