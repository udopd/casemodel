import type { DrawingScene } from '../schema/geometry/scene';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function renderSceneToSvg(scene: DrawingScene): string {
  const { width, height, x, y } = scene.bounds;
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}">`,
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#FFFFFF"/>`,
  ];

  for (const item of scene.items) {
    const fill = item.style.fill ?? 'none';
    const stroke = item.style.stroke ?? 'none';
    const sw = item.style.lineWidth;
    const dash =
      item.style.dash.length > 0 ? ` stroke-dasharray="${item.style.dash.join(' ')}"` : '';

    if (item.kind === 'rect') {
      const rx = item.radius > 0 ? ` rx="${item.radius}" ry="${item.radius}"` : '';
      parts.push(
        `<rect x="${item.bounds.x}" y="${item.bounds.y}" width="${item.bounds.width}" height="${item.bounds.height}"${rx} fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
      );
    } else if (item.kind === 'path') {
      parts.push(
        `<path d="${escapeXml(item.d)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`,
      );
    } else if (item.kind === 'text') {
      const family =
        item.font === 'plex-mono-regular'
          ? 'IBM Plex Mono, monospace'
          : 'Inter, DejaVu Sans, sans-serif';
      const weight = item.font === 'inter-semibold' || item.style.fontWeight === 'bold' ? '600' : '400';
      const anchor =
        item.align === 'center' ? 'middle' : item.align === 'right' ? 'end' : 'start';
      parts.push(
        `<text x="${item.baseline.x}" y="${item.baseline.y}" fill="${item.style.fill ?? '#111827'}" font-family="${family}" font-size="${item.style.textSize}" font-weight="${weight}" text-anchor="${anchor}">${escapeXml(item.text)}</text>`,
      );
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}
