// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listDonations } from './service';

afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('food API mode',()=>{
 it('keeps real API failures as errors and never falls back to demo data',async()=>{
  vi.stubEnv('NEXT_PUBLIC_API_MODE','api');vi.stubEnv('NEXT_PUBLIC_API_BASE_URL','http://api.test');
  const request=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({error:{code:'NOT_FOUND',message:'المسار غير موجود'}}),{status:404,headers:{'Content-Type':'application/json'}}));vi.stubGlobal('fetch',request);
  await expect(listDonations()).rejects.toMatchObject({code:'NOT_FOUND',status:404});
  expect(request).toHaveBeenCalledOnce();
 });
});
