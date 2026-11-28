export type AIUsage = {
  inputTokens?: number;
  outputTokens?: number;
  model?: string;
  estimatedCost?: number;
};

export type AIRunResult = {
  runId: string;
  status: string;
  result?: string;
  error?: string;
  usage?: AIUsage;
};

export interface AIProvider {
  createRun(input: {
    prompt: string;
    instructions?: string | null;
    model?: string | null;
    sessionKey?: string;
    title?: string;
  }): Promise<AIRunResult>;
  getRun(runId: string): Promise<AIRunResult>;
  stopRun(runId: string): Promise<void>;
}
