import { DigitalEmployee } from '@prisma/client';

const WEB_SEARCH_TOOL = 'web_search';

function normalizeCapability(value: string): string {
  return value.trim().toLowerCase().replace(/\./g, '_');
}

function allowsTool(tools: string[], permissions: string[], toolName: string) {
  const normalizedTool = normalizeCapability(toolName);
  const toolEnabled = tools.some(
    (tool) => normalizeCapability(tool) === normalizedTool
  );
  const permitted = permissions.some((permission) => {
    const normalizedPermission = normalizeCapability(permission);
    return (
      normalizedPermission === '*' ||
      normalizedPermission === normalizedTool ||
      normalizedPermission === `tool:${normalizedTool}`
    );
  });
  return toolEnabled && permitted;
}

export function buildEmployeeInstructions(
  employee: DigitalEmployee,
  tools: string[],
  permissions: string[]
) {
  const webSearchAllowed = allowsTool(tools, permissions, WEB_SEARCH_TOOL);
  const webSearchPolicy = webSearchAllowed
    ? [
        'You may use the web_search tool only to research public information needed for the task.',
        'Prefer authoritative sources, distinguish facts from inference, and include the source title and URL for each material claim.',
        'Do not use browser automation, submit forms, log in, make purchases, send messages, download files, or access private or local-network resources.',
      ].join(' ')
    : 'Web search is not permitted for this employee. Do not invoke web_search or any other network tool.';

  return [
    `You are the digital employee named ${employee.name}.`,
    `Role: ${employee.role}.`,
    `Goal: ${employee.goal}.`,
    employee.systemInstructions
      ? `Additional instructions:\n${employee.systemInstructions}`
      : '',
    tools.length
      ? `Enabled tools: ${tools.join(', ')}.`
      : 'Enabled tools: none.',
    permissions.length
      ? `Permissions granted: ${permissions.join(', ')}.`
      : 'Permissions granted: none.',
    'Never claim to have performed an action that was not actually performed.',
    'Respect the permissions and tools provided by the platform.',
    'Execution policy: return a direct plain-text answer using only the task input, instructions, context supplied by Nexa, and explicitly permitted tools.',
    webSearchPolicy,
    'Do not invoke terminals, files, browser automation, memory, skills, subagents, plugins, or any Hermes tool other than web_search when it is explicitly permitted.',
    'If the task needs a private, authenticated, transactional, or sensitive external action, state that an approved Nexa integration is required instead of attempting it.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
