import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  idParamSchema,
  optionalText,
  paginationShape,
  requiredText,
  toSkipTake,
} from './schemas.js';

describe('shared schemas', () => {
  it('applies pagination defaults and limits', () => {
    const schema = z.object(paginationShape);
    expect(schema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(schema.parse({ page: '3', pageSize: '10' })).toEqual({ page: 3, pageSize: 10 });
    expect(schema.safeParse({ pageSize: '500' }).success).toBe(false);
    expect(toSkipTake(3, 10)).toEqual({ skip: 20, take: 10 });
  });

  it('validates UUID params with an Arabic message', () => {
    const result = idParamSchema.safeParse({ id: 'not-a-uuid' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('المعرّف غير صالح.');
  });

  it('trims required text and reports Arabic messages', () => {
    const schema = requiredText('الاسم', 5);
    expect(schema.parse('  علي  ')).toBe('علي');
    expect(schema.safeParse('   ').error?.issues[0]?.message).toBe('الاسم مطلوب.');
    expect(schema.safeParse('أكثر من خمسة').success).toBe(false);
  });

  it('turns empty optional text into null', () => {
    const schema = optionalText('ملاحظة', 10);
    expect(schema.parse('')).toBeNull();
    expect(schema.parse(undefined)).toBeNull();
    expect(schema.parse(' نص ')).toBe('نص');
  });
});
