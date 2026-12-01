import type { FileArtifact } from '@/core/schema';

/**
 * Triggers a client-side file download for an exported FileArtifact.
 */
export function downloadFileArtifact(artifact: FileArtifact): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;

  const bufferCopy = new Uint8Array(artifact.bytes.byteLength);
  bufferCopy.set(artifact.bytes);
  const blob = new Blob([bufferCopy], { type: artifact.mimeType });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = artifact.filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
