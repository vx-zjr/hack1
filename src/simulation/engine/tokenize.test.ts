import { describe, expect, it } from 'vitest';
import { tokenize } from './tokenize';

describe('tokenize', () => {
  it('keeps quoted paths and escaped spaces together', () => {
    expect(tokenize('grep "ssh user" /var/log/auth.log')).toEqual([
      'grep',
      'ssh user',
      '/var/log/auth.log',
    ]);
    expect(tokenize('cat /opt/sek/key\\ file')).toEqual(['cat', '/opt/sek/key file']);
  });

  it('rejects an unclosed quote', () => {
    expect(() => tokenize('cat "broken')).toThrow('unclosed quote');
  });
});
