import type { FileArtifact, FileDownloadPort } from '../../core/ports/export';

export class BrowserFileDownloadAdapter implements FileDownloadPort {
  download(artifact: FileArtifact): void {
    const copy = new Uint8Array(artifact.bytes);
    const blob = new Blob([copy], { type: artifact.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = artifact.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }
}
