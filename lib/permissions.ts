import { Role } from '@prisma/client';

type RoleType = (typeof Role)[keyof typeof Role];
export type Action = 'create' | 'update' | 'read' | 'delete' | 'leave';
export type Resource =
  | 'team'
  | 'team_member'
  | 'team_invitation'
  | 'team_sso'
  | 'team_dsync'
  | 'team_audit_log'
  | 'team_webhook'
  | 'team_payments'
  | 'team_api_key'
  | 'digital_employee'
  | 'task'
  | 'knowledge'
  | 'employee_template'
  | 'memory'
  | 'approval'
  | 'usage'
  | 'audit'
  | 'notification'
  | 'crm'
  | 'automation';

type RolePermissions = { [role in RoleType]: Permission[] };
export type Permission = { resource: Resource; actions: Action[] | '*' };

export const availableRoles = [
  { id: Role.MEMBER, name: 'Member' },
  { id: Role.ADMIN, name: 'Admin' },
  { id: Role.OWNER, name: 'Owner' },
];

const employeeAdminPermissions: Permission[] = [
  { resource: 'digital_employee', actions: '*' },
  { resource: 'task', actions: '*' },
  { resource: 'knowledge', actions: '*' },
  { resource: 'employee_template', actions: '*' },
  { resource: 'memory', actions: '*' },
  { resource: 'approval', actions: '*' },
  { resource: 'usage', actions: '*' },
  { resource: 'audit', actions: '*' },
  { resource: 'notification', actions: '*' },
  { resource: 'crm', actions: '*' },
  { resource: 'automation', actions: '*' },
];

export const permissions: RolePermissions = {
  OWNER: [
    { resource: 'team', actions: '*' },
    { resource: 'team_member', actions: '*' },
    { resource: 'team_invitation', actions: '*' },
    { resource: 'team_sso', actions: '*' },
    { resource: 'team_dsync', actions: '*' },
    { resource: 'team_audit_log', actions: '*' },
    { resource: 'team_payments', actions: '*' },
    { resource: 'team_webhook', actions: '*' },
    { resource: 'team_api_key', actions: '*' },
    ...employeeAdminPermissions,
  ],
  ADMIN: [
    { resource: 'team', actions: '*' },
    { resource: 'team_member', actions: '*' },
    { resource: 'team_invitation', actions: '*' },
    { resource: 'team_sso', actions: '*' },
    { resource: 'team_dsync', actions: '*' },
    { resource: 'team_audit_log', actions: '*' },
    { resource: 'team_webhook', actions: '*' },
    { resource: 'team_api_key', actions: '*' },
    ...employeeAdminPermissions,
  ],
  MEMBER: [
    { resource: 'digital_employee', actions: ['read'] },
    { resource: 'task', actions: ['read', 'create', 'update'] },
    { resource: 'knowledge', actions: ['read'] },
    { resource: 'employee_template', actions: ['read'] },
    { resource: 'memory', actions: ['read'] },
    { resource: 'approval', actions: ['read'] },
    { resource: 'usage', actions: ['read'] },
    { resource: 'audit', actions: ['read'] },
    { resource: 'notification', actions: ['read', 'update'] },
    { resource: 'crm', actions: ['read', 'create', 'update'] },
    { resource: 'automation', actions: ['read'] },
    { resource: 'team', actions: ['read', 'leave'] },
  ],
};
