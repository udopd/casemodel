/** Small XML reader for the flat, trusted-value PMXML vocabulary. No DTD resolution. */
export interface XmlElement {
  tag: string;
  attrs: ReadonlyMap<string, string>;
  children: XmlElement[];
  text: string;
}

function decodeXmlText(value: string): string {
  return value.replace(/&([^;\s<&]*);|&/gu, (reference, name: string | undefined) => {
    switch (name) {
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      case 'apos': return "'";
    }
    if (name && /^#(?:[0-9]+|x[0-9A-Fa-f]+)$/u.test(name)) {
      const point = name.startsWith('#x') ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
      if (point === 9 || point === 10 || point === 13 ||
        (point >= 0x20 && point <= 0xD7FF) ||
        (point >= 0xE000 && point <= 0xFFFD) ||
        (point >= 0x10000 && point <= 0x10FFFF)) return String.fromCodePoint(point);
    }
    throw new Error(`Invalid XML reference: ${reference}`);
  });
}

export function readXml(text: string): XmlElement | null {
  if (text.length > 10 * 1024 * 1024) return null;
  const source = text.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n');
  const token = /<!--[\s\S]*?-->|<\?xml\s[^<>?]*\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/([A-Za-z_][\w:.-]*)\s*>|<([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|[^<]+/gyu;
  let root: XmlElement | null = null;
  const stack: XmlElement[] = [];
  let nodes = 0;
  try {
    while (token.lastIndex < source.length) {
      const match = token.exec(source);
      if (!match) return null;
      const [value, closing, opening, attributes, selfClosing] = match;
      const parent = stack.at(-1);
      if (value.startsWith('<!--')) continue;
      if (value.startsWith('<?xml')) {
        if (match.index !== 0) return null;
      } else if (value.startsWith('<![CDATA[')) {
        if (!parent) return null;
        parent.text += value.slice(9, -3);
      } else if (closing) {
        if (stack.pop()?.tag !== closing) return null;
      } else if (opening) {
        if (++nodes > 100_000 || stack.length > 40) return null;
        const attrs = new Map<string, string>();
        for (const [, name, double, single] of (attributes ?? '').matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/gu)) {
          if (!name || attrs.has(name)) return null;
          attrs.set(name, decodeXmlText(double ?? single ?? ''));
        }
        const element = { tag: opening, attrs, children: [], text: '' };
        if (parent) parent.children.push(element);
        else if (root) return null;
        else root = element;
        if (!selfClosing) stack.push(element);
      } else if (parent) {
        parent.text += decodeXmlText(value);
      } else if (value.trim()) return null;
    }
    return stack.length === 0 ? root : null;
  } catch {
    return null;
  }
}
