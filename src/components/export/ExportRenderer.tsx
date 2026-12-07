'use client';

import { toBlob } from 'html-to-image';
import { renderSceneToSvg } from '../../core/generators/svg';
import type { DrawingScene } from '../../core/schema/geometry/scene';

export async function renderSceneToPngIsolated(scene: DrawingScene): Promise<Uint8Array> {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = `${scene.bounds.width}px`;
  host.style.height = `${scene.bounds.height}px`;
  host.style.backgroundColor = '#FFFFFF';
  host.style.pointerEvents = 'none';
  host.innerHTML = renderSceneToSvg(scene);
  document.body.appendChild(host);

  try {
    if (document.fonts && typeof document.fonts.ready !== 'undefined') {
      await document.fonts.ready;
    }
    const blob = await toBlob(host, {
      pixelRatio: 2,
      width: scene.bounds.width,
      height: scene.bounds.height,
      backgroundColor: '#FFFFFF',
    });
    if (!blob) throw new Error('PNG capture returned null');
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  } finally {
    document.body.removeChild(host);
  }
}
