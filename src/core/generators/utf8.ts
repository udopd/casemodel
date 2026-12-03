/** UTF-8 conversion using ECMAScript primitives, without DOM or Node globals. */
export function encodeUtf8(text: string): Uint8Array {
  const encoded = encodeURIComponent(text.toWellFormed());
  const bytes: number[] = [];
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] === '%') {
      bytes.push(Number.parseInt(encoded.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(encoded.charCodeAt(index));
    }
  }
  return Uint8Array.from(bytes);
}

/** Rejects malformed sequences and strips a leading BOM, like fatal TextDecoder. */
export function decodeUtf8(bytes: Uint8Array): string {
  const encoded: string[] = [];
  for (const byte of bytes) encoded.push(`%${byte.toString(16).padStart(2, '0')}`);
  return decodeURIComponent(encoded.join('')).replace(/^\uFEFF/, '');
}
