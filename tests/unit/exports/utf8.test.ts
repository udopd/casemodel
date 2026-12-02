import { describe, expect, it } from 'vitest';
import { decodeUtf8, encodeUtf8 } from '@/core/generators/utf8';

describe('portable UTF-8 conversion', () => {
  it.each(['', 'ASCII % +', 'Модель\nёж', '😀\u0000', '\uD800', '\uDC00', '\uFEFFТекст'])(
    'matches platform encoding and fatal decoding for %j', (text) => {
      const bytes = new TextEncoder().encode(text);
      expect(encodeUtf8(text)).toEqual(bytes);
      expect(decodeUtf8(bytes)).toBe(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    },
  );
  it.each([[0xff], [0xc0, 0xaf], [0xed, 0xa0, 0x80], [0xe2, 0x82]])(
    'rejects malformed sequences %j', (...bytes) => {
      expect(() => decodeUtf8(Uint8Array.from(bytes))).toThrow();
    },
  );
});
