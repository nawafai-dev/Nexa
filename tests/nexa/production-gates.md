# Production gate scenarios

- Two simultaneous POSTs for the same task must yield exactly one successful claim.
- Two simultaneous approval decisions must yield exactly one tool execution.
- Tenant A must not read/write Tenant B's Employee, Task, Execution, Knowledge, Memory, CRM, Usage, Audit, Approval, Notification, or Automation rows.
- Official Employee Templates are readable by all tenants but cannot be modified/deleted by tenant users.
- A URL that resolves to loopback/private/link-local/reserved space must be rejected, including redirect targets.
