import fs from 'node:fs';
import path from 'node:path';

describe('Nexa migration security', () => {
  test('RLS migration contains no unresolved placeholders', () => {
    const root = path.resolve(process.cwd(), 'prisma/migrations');
    const files: string[] = [];
    for (const dir of fs.readdirSync(root)) {
      const file = path.join(root, dir, 'migration.sql');
      if (fs.existsSync(file)) files.push(file);
    }
    const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(text).not.toMatch(/\{(?:parent|table|tenant|column)\}/);
  });
});
