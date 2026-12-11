/**
 * Static binary template slices extracted from a clean AllFusion BPwin 4.1 `.bp1` container
 * (FileFormatVersion 77 / 0x004d), with model-specific GUIDs zeroed for deterministic patching.
 */

const BASE64_MODEL_HEADER =
  'QlB3aW4ATQAAAAAAyNmdBAAAAAAAAAAASNOmBAAAAAAAAAAAAAAAAAAAAAAAAAAAGDenBCg2pwSYNqcE+DanBOoHCgLqBwsNAAAAAKhjqQRYCMYAUGCoBDBeqARIV6gEaFuoBNgVpwRYFKcE8FeoBHBYqARo0aYE0F2oBAAAAACoNqcEUJiiBAAAAAAAAAAA0IShBAAAAAAAAAAAAAAAAJgaqAQwFqIEAAAAAAAAAABILp0EAAAAAPg1pwQINqcE6NKmBOBGnAQWAAAABAAAAAQAAAAFAAAAHQAAAB0AAAAAAAAAAQAAAAAAAAABAAAAAgAAAAAAAAAABgAAPwAAAEYAAABhAAAAZgAAAAUAAAAGAAAABwAAAAcAAAAAAAAACgAAAAUAAAAFAAAAFgAAABcAAAAAAAAAAQAAAAAAAAABAAAAAAAAAAQAAAAEAAAABAAAAAQAAAAFAAAABAAAAAQAAAAEAAAAAgAAAAQAAAAFAAAAAwAAAAAAAADfAAAAfAAAAAAAAABYAAAAVQQAAP8CAABVBAAAZwIAABAAAABNAO0GIAAAAACq////////////AQAAAQcAAQABAQICAgAAAAAAAQABAQAAAAABAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAgABAwAIAQTIJqgEAgAAAAMAAAAC';

const BASE64_POST_STRINGS =
  'oDmhBEgomwQoAAAARW50aXR5PTU0PTg0NTsyMz04NDU7Mzk9ODQ1O1Jvd0hlaWdodDE7ADIAAABBdHRyaWJ1dGU9NTM9NjMzOzIzPTYzMzszOT02MzM7NDA9NjMzO1Jvd0hlaWdodDE7AAAAAAABAAAAAAAAAA8AAABEZWZhdWx0IEJpdG1hcABCTfYDAAAAAAAANgAAACgAAAAUAAAAEAAAAAEAGAAAAAAAwAMAAAAAAAAAAAAAAAAAAAAAAAD/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////AAD/////////////////////////////////////////////////////////////////////////////AAD////////////////////////////////////////////////////////////////AwMDAwMD/AAD/AAD/AADAwMDAwMDAwMDAwMDAwMD////////////////////////////////////////AwMDAwMDAwMD/AADAwMDAwMDAwMDAwMDAwMDAwMD/////////////////////////////////////AAD/AAD/AAD/AAD/AAD/AAD/AAD/AAD/AADAwMDAwMD/////////////////////////////////////AAD/////////////////////////////AADAwMDAwMD/////////////////////////////AACAgID/AAD/////////////////////////////AADAwMDAwMD/AACAgID/////////////AAD/AAD/AAD/AAD/AAD/////////////////////////////AAD/AAD/AAD/AAD/AAD/////////////////////AAD/////AAD/////////////////////////////AADAwMDAwMD/AAD/////////////////////////////////AAD/////////////////////////////AADAwMDAwMD/////////////////////////////////////AAD/AAD/AAD/AAD/AAD/AAD/AAD/AAD/AAD/////////////////////////////////////////////////////////////AACAgID/////////////////////////////////////////////////////////////////////AAD/AAD/AAD/////////////////////////////////////////////////////////////////////////AAD/////////////////////////////////////////////////////////////////////////////AAD////////////////////////////////////o06YEAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAA==';

const BASE64_PALETTE_AND_FONTS =
  '/////wAAAAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAAAA4OSnBAAAAAAAAAAAAAAAAAAAAAAAAAAA2IunBAgAAABNb2RlbF8xADjnqASTz0qXy2ENTZC1liRp7X+gAAAAAMiMpwQIAAAATW9kZWxfMQBg5qcEAAAAABEIAAMQAP8AAAAA/wAAAAD/AAD//wD/AP8A//8AAP///wAAAAAA/6CgAMfl6gDs4/kA6O71APvqwwDY7+oA2uj4ABwtQQAAAAAAYOanBFZSdwkueG1IuPrlb25dcjAAAAAAAOenBNzvB+cRPlJIjHg4tZQ5LWwAAAAAoOinBFI7jXB00apJvlVQQIKt/OEAAAAAYOmnBHMtiacEg6NOuPYolGSrTnIAAAAA4OWnBG4bEk6pP21OmpOo4dzJyAAAAAAAQOinBMcwwnldYhpFgeTvTmNZOzkAAAAAQOmnBLFdd3Nd/GJDmFPxpriA3+QAAAAA4OinBASCTtD3cztItL6bs/ACzNgAAAAA4OenBG+CRAUGlM5FrWVFMvt5ndUAAAAAwOanBMYqKGPUuRVKk70VSD4LHlUAAAAAwOenBMgSRYeQ3zNOm/VkpDTF7IoAAAAAgOanBApH04T+Wn5Mi5ZMmZF4dIsAAAAAAOmnBODQZ60vL1xBk1noXj/4+p0AAAAAYOinBD3P6M5X/OpIgQVwNjLb/z8AAAAA4OanBF+ZXa19StZIimnqZ//EE14AAAAAIOinBIk/7pOJWplMoPNT4QP+eoEAAAAAgOenBKEukLKsPjJEhzOp59QHZ5wAAAAAAYDlpwR0qUUC73WFT66Ej8sKbLgOAAAAALYJCj7z////AAAAAAAAAAAAAAAAkAEAAAAAAAADAgEiQXJpYWwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABkAAAAAQDmpwQWhd3TfTB8RKSAomPjW8pDAAAAAKMKCgHo////AAAAAAAAAAAAAAAAkAEAAAAAAAADAgEiQXJpYWwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC0AAAAASDmpwQO5eJ0n6Z/RqXmy+/ubcqaAAAAAMUJCiH1////AAAAAAAAAAAAAAAAkAEAAAAAAMwDAgExQ291cmllciBOZXcAAAAAAAAAAAAAAAAAAAAAAAAAAABQAAAAAQDopwS8evU3uOYTS6GFEToJkGhuAAAAAP0JCgb1////AAAAAIQDAACEAwAAkAEAAAAAAMwDAgEiQXJpYWwgTmFycm93AAAAAAAAAAAAAAAAAAAAAAAAAABQAAAAAUDmpwT/ZGTGSXnvR7RijhfPs3OlAAAAALoJCpD1////AAAAAAAAAAAAAAAAkAEAAAAAAMwDAgEiQXJpYWwgTmFycm93AAAAAAAAAAAAAAAAAAAAAAAAAABQAAAAAcDlpwTjpPXoLRHtTa1dmYXHEscOAAAAAP4JCgT0////AAAAAAAAAAAAAAAAkAEAAAAAAMwDAgEiQXJpYWwgTmFycm93AAAAAAAAAAAAAAAAAAAAAAAAAABaAAAAAaDlpwTUZG8+HtF5Tr3ssbfy02lAAAAAAPkJCgjz////AAAAAAAAAAAAAAAAkAEAAAAAAMwDAgEiQXJpYWwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABkAAAA';

const BASE64_DIAG_PRE_STRINGS =
  'IeoHAwoAAAAA6gcLDcgeogTghacEIGKoBAAAAAAAAAAAAAAAAEgunQQAAAAASIunBAAAAAD2AxwAAAAAAAAAAAAAAAAAAAAAAAA=';

const BASE64_DIAG_POST_GUIDS =
  'AAAAALBvqAQIY6gEMGaoBIB6qARQnqcEUJ+iBIBtqARYaagEAAAAAAAAAAAAAAAAAQAAACEAAAAoAAAAEQAAABQAAAAQAAAAFAAAAAIAAAAKAAAAIQAAACgAAAABAAAAAQAAAAcBAACJAAAAAAAAAFgAAAAdBQAATAMAAB0FAACkAgAABgAAAAQAAAAEAAAABAAAAAQAAAAFAAAAAAAAAAEAAABuAAAAAAAAAJz/////////AQEAAAAAAAAAAEAMAgABAwAIAQ==';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
  BASE64_LOOKUP[BASE64_ALPHABET.charCodeAt(i)] = i;
}

/**
 * Pure Base64 decoder without Buffer or DOM dependencies so src/core stays runtime-agnostic.
 */
export function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  let pad = 0;
  if (clean.endsWith('==')) pad = 2;
  else if (clean.endsWith('=')) pad = 1;
  const outLen = Math.floor((clean.length * 3) / 4) - pad;
  const out = new Uint8Array(outLen);
  let oi = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = BASE64_LOOKUP[clean.charCodeAt(i)] ?? 0;
    const b = BASE64_LOOKUP[clean.charCodeAt(i + 1)] ?? 0;
    const c = clean[i + 2] === '=' ? 0 : (BASE64_LOOKUP[clean.charCodeAt(i + 2)] ?? 0);
    const d = clean[i + 3] === '=' ? 0 : (BASE64_LOOKUP[clean.charCodeAt(i + 3)] ?? 0);
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (oi < outLen) out[oi++] = (triple >> 16) & 0xff;
    if (oi < outLen) out[oi++] = (triple >> 8) & 0xff;
    if (oi < outLen) out[oi++] = triple & 0xff;
  }
  return out;
}

export function createBp1ModelHeaderTemplate(): Uint8Array {
  return decodeBase64(BASE64_MODEL_HEADER);
}

export function createBp1PostStringsTemplate(): Uint8Array {
  return decodeBase64(BASE64_POST_STRINGS);
}

export function createBp1PaletteAndFontsTemplate(): Uint8Array {
  return decodeBase64(BASE64_PALETTE_AND_FONTS);
}

export function createBp1DiagPreStringsTemplate(): Uint8Array {
  return decodeBase64(BASE64_DIAG_PRE_STRINGS);
}

export function createBp1DiagPostGuidsTemplate(): Uint8Array {
  return decodeBase64(BASE64_DIAG_POST_GUIDS);
}
