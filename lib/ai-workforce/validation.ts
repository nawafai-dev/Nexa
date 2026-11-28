import { z } from 'zod';

export const employeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(120),
  goal: z.string().trim().min(1).max(10_000),
  systemInstructions: z.string().max(30_000).nullable().optional(),
  model: z.string().trim().max(120).nullable().optional(),
  tools: z
    .array(
      z.union([
        z.string().trim().min(1).max(120),
        z.object({
          toolName: z.string().trim().min(1).max(120),
          enabled: z.boolean().optional(),
          configuration: z.record(z.unknown()).optional(),
        }),
      ])
    )
    .max(50)
    .optional(),
  permissions: z.array(z.string().trim().min(1).max(160)).max(100).optional(),
  configuration: z.record(z.unknown()).optional(),
  templateId: z.string().uuid().nullable().optional(),
});

export const taskSchema = z.object({
  employeeId: z.string().uuid(),
  title: z.string().trim().min(1).max(240),
  input: z.string().trim().min(1).max(50_000),
  executionProvider: z.enum(['HERMES', 'MANUS']).default('HERMES'),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
  reason: z.string().trim().max(5_000).optional(),
});

export const memorySchema = z.object({
  key: z.string().trim().min(1).max(160),
  value: z.string().min(1).max(20_000),
  metadata: z.record(z.unknown()).optional(),
});

export const knowledgeTextSchema = z.object({
  name: z.string().trim().min(1).max(240),
  content: z.string().min(1).max(2_000_000),
  sourceType: z
    .enum(['TXT', 'CSV', 'PDF_TEXT', 'DOCX_TEXT', 'WEB'])
    .default('TXT'),
  sourceUrl: z.string().url().max(2_048).optional(),
});
