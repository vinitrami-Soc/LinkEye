import { describe, expect, it } from 'vitest';
import { certificate } from '../../server/request.js';

describe('the certificate a website shows', () => {
  it('gives who issued it and its last day, from what Node reports', () => {
    expect(certificate({ issuer: { C: 'US', O: "Let's Encrypt", CN: 'R12' } as { O: string }, valid_to: 'Mar 14 23:59:59 2027 GMT' })).toEqual({ issuer: "Let's Encrypt", until: '2027-03-14' });
  });

  it('says nothing when a part is missing, never a guess', () => {
    expect(certificate({})).toBeUndefined();
    expect(certificate({ issuer: {}, valid_to: 'Mar 14 23:59:59 2027 GMT' })).toBeUndefined();
    expect(certificate({ issuer: { O: 'Example CA' }, valid_to: 'soon' })).toBeUndefined();
  });
});
