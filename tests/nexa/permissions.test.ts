jest.mock('../../lib/session', () => ({ getSession: jest.fn() }));

import type { Action, Resource } from '../../lib/permissions';
import { throwIfNotAllowed } from '../../models/user';

const resources: Resource[] = [
  'team',
  'team_member',
  'team_invitation',
  'team_sso',
  'team_dsync',
  'team_audit_log',
  'team_webhook',
  'team_payments',
  'team_api_key',
  'digital_employee',
  'task',
  'knowledge',
  'employee_template',
  'memory',
  'approval',
  'usage',
  'audit',
  'notification',
  'crm',
  'automation',
];

const actions: Action[] = ['create', 'update', 'read', 'delete', 'leave'];

const memberAllowed: Partial<Record<Resource, Action[]>> = {
  team: ['read', 'leave'],
  digital_employee: ['read'],
  task: ['read', 'create', 'update'],
  knowledge: ['read'],
  employee_template: ['read'],
  memory: ['read'],
  approval: ['read'],
  usage: ['read'],
  audit: ['read'],
  notification: ['read', 'update'],
  crm: ['read', 'create', 'update'],
  automation: ['read'],
};

describe('Nexa role authorization matrix', () => {
  test('allows OWNER every Nexa action on every defined resource', () => {
    const owner = { role: 'OWNER' as const };
    for (const resource of resources) {
      for (const action of actions) {
        expect(() => throwIfNotAllowed(owner, resource, action)).not.toThrow();
      }
    }
  });

  test('allows ADMIN all Nexa operations except team payments', () => {
    const admin = { role: 'ADMIN' as const };
    for (const resource of resources) {
      for (const action of actions) {
        const operation = () => throwIfNotAllowed(admin, resource, action);
        if (resource === 'team_payments') {
          expect(operation).toThrow(/not allowed/);
        } else {
          expect(operation).not.toThrow();
        }
      }
    }
  });

  test('restricts MEMBER to its documented per-resource actions', () => {
    const member = { role: 'MEMBER' as const };
    for (const resource of resources) {
      for (const action of actions) {
        const operation = () => throwIfNotAllowed(member, resource, action);
        if (memberAllowed[resource]?.includes(action)) {
          expect(operation).not.toThrow();
        } else {
          expect(operation).toThrow(/not allowed/);
        }
      }
    }
  });
});
