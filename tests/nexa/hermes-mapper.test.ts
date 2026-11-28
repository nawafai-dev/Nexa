import { buildEmployeeInstructions } from '@/lib/ai-workforce/hermes-mapper';

const employee = {
  id: 'employee-1',
  teamId: 'team-1',
  name: 'Nexa Web Researcher',
  role: 'Web Research Analyst',
  goal: 'Research public web sources.',
  systemInstructions: null,
} as any;

describe('Hermes employee instruction policy', () => {
  it('keeps web search blocked when the employee lacks an enabled tool or matching permission', () => {
    const instructions = buildEmployeeInstructions(
      employee,
      ['web_search'],
      []
    );

    expect(instructions).toContain('Web search is not permitted');
    expect(instructions).toContain(
      'Do not invoke terminals, files, browser automation'
    );
  });

  it('allows only web_search when the tool and matching permission are granted', () => {
    const instructions = buildEmployeeInstructions(
      employee,
      ['web_search'],
      ['web_search']
    );

    expect(instructions).toContain('You may use the web_search tool only');
    expect(instructions).toContain('include the source title and URL');
    expect(instructions).toContain('Do not use browser automation');
    expect(instructions).not.toContain('Web search is not permitted');
  });

  it('accepts the legacy WEB.SEARCH permission during transition', () => {
    const instructions = buildEmployeeInstructions(
      employee,
      ['web_search'],
      ['WEB.SEARCH']
    );

    expect(instructions).toContain('You may use the web_search tool only');
  });
});
