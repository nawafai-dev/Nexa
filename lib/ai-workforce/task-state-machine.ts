export const TASK_STATUSES = [
  'PENDING',
  'STARTING',
  'RUNNING',
  'WAITING_APPROVAL',
  'COMPLETED',
  'FAILED',
  'NEEDS_ATTENTION',
  'CANCELLED',
] as const;

export type TaskState = (typeof TASK_STATUSES)[number];

export const TERMINAL_TASK_STATUSES = [
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const satisfies readonly TaskState[];

export const TASK_STATE_RESPONSIBILITIES: Readonly<Record<TaskState, string>> =
  {
    PENDING: 'Task creation or permitted retry worker',
    STARTING: 'Task run route after atomic claim',
    RUNNING: 'Hermes provider after it accepts a run',
    WAITING_APPROVAL: 'Sensitive-tool approval gateway',
    COMPLETED: 'Result processor or successful approved-tool execution',
    FAILED: 'Result processor after a non-recoverable provider failure',
    NEEDS_ATTENTION: 'Error handler or rejected/failed approval',
    CANCELLED: 'Authorized cancellation route',
  };

const ALLOWED_TRANSITIONS: Readonly<Record<TaskState, readonly TaskState[]>> = {
  PENDING: ['STARTING', 'CANCELLED'],
  STARTING: [
    'RUNNING',
    'WAITING_APPROVAL',
    'FAILED',
    'NEEDS_ATTENTION',
    'CANCELLED',
  ],
  RUNNING: [
    'PENDING',
    'WAITING_APPROVAL',
    'COMPLETED',
    'FAILED',
    'NEEDS_ATTENTION',
    'CANCELLED',
  ],
  WAITING_APPROVAL: ['COMPLETED', 'NEEDS_ATTENTION', 'CANCELLED'],
  COMPLETED: [],
  FAILED: ['PENDING'],
  NEEDS_ATTENTION: ['PENDING', 'CANCELLED'],
  CANCELLED: [],
};

export class InvalidTaskStateTransitionError extends Error {
  readonly status = 409;

  constructor(from: string, to: string) {
    super(`Invalid task state transition: ${from} -> ${to}`);
    this.name = 'InvalidTaskStateTransitionError';
  }
}

export function isTaskState(status: string): status is TaskState {
  return (TASK_STATUSES as readonly string[]).includes(status);
}

export function isTerminalTaskState(status: string): boolean {
  return (TERMINAL_TASK_STATUSES as readonly string[]).includes(status);
}

export function canTransition(from: TaskState, to: TaskState): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertValidTransition(from: TaskState, to: TaskState): void {
  if (!canTransition(from, to)) {
    throw new InvalidTaskStateTransitionError(from, to);
  }
}
