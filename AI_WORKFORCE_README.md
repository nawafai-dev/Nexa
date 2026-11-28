# Nexa AI Employees

Nexa provides AI digital employees for business work. Employees can use approved tools, company knowledge, memory, and tasks while remaining scoped to the company workspace.

## Product layer

- Digital Employees
- Employee tools and permissions
- Tasks and executions
- Knowledge and retrieval
- Memory
- Approvals
- Usage and audit

## Internal runtime

The product uses adapter interfaces so an internal agent runtime or vector store can be replaced without rebuilding Nexa business logic. The current implementation includes internal runtime services, but they are not exposed as product branding.

## End-to-end flow

`User -> Company -> AI Employee -> Task -> AIProvider -> Tools/Knowledge/Memory -> Result -> Audit`
