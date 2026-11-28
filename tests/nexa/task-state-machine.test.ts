import {
  assertValidTransition,
  canTransition,
  isTerminalTaskState,
} from '@/lib/ai-workforce/task-state-machine';

describe('Nexa task state machine', () => {
  test.each([
    ['PENDING', 'STARTING'],
    ['STARTING', 'RUNNING'],
    ['STARTING', 'WAITING_APPROVAL'],
    ['RUNNING', 'COMPLETED'],
    ['RUNNING', 'FAILED'],
    ['RUNNING', 'PENDING'],
    ['WAITING_APPROVAL', 'COMPLETED'],
    ['WAITING_APPROVAL', 'NEEDS_ATTENTION'],
    ['FAILED', 'PENDING'],
    ['NEEDS_ATTENTION', 'PENDING'],
    ['NEEDS_ATTENTION', 'CANCELLED'],
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from as never, to as never)).toBe(true);
    expect(() =>
      assertValidTransition(from as never, to as never)
    ).not.toThrow();
  });

  test('rejects transitions from terminal states and skipped lifecycle states', () => {
    expect(() => assertValidTransition('COMPLETED', 'RUNNING')).toThrow(
      'Invalid task state transition'
    );
    expect(() => assertValidTransition('PENDING', 'COMPLETED')).toThrow(
      'Invalid task state transition'
    );
  });

  test('identifies only terminal task states as terminal', () => {
    expect(isTerminalTaskState('COMPLETED')).toBe(true);
    expect(isTerminalTaskState('FAILED')).toBe(true);
    expect(isTerminalTaskState('CANCELLED')).toBe(true);
    expect(isTerminalTaskState('NEEDS_ATTENTION')).toBe(false);
  });
});
