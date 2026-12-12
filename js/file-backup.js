// File export abstraction for WebView SAF and normal browsers.
export function saveBackupJson(data, filename, options = {}) {
  const json = JSON.stringify(data, null, 2);
  const native = options.native === undefined
    ? (typeof window !== 'undefined' ? window.AppFiles : null)
    : options.native;
  if (native && typeof native.saveJson === 'function') {
    native.saveJson(json, filename);
    return 'native_picker';
  }

  const doc = options.document || document;
  const url = options.url || URL;
  const BlobClass = options.BlobCtor || Blob;
  const schedule = options.schedule || ((fn) => setTimeout(fn, 60000));
  const blob = new BlobClass([json], {type: 'application/json'});
  const address = url.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = address;
  link.download = filename;
  link.click();
  link.remove();
  schedule(() => url.revokeObjectURL(address));
  return 'browser_download_requested';
}
