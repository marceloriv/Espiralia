/** Descarga `content` como archivo desde el navegador, sin pasar por ningún servidor. */
export const downloadFile = (content: string | Blob, filename: string, mimeType = 'application/octet-stream'): void => {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
};
