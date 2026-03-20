export function toJSON(results) {
  return JSON.stringify(results, null, 2);
}

export function toCSV(results) {
  if (results.length === 0) return '';
  const dim = results[0].embedding.length;
  const header = ['text', ...Array.from({ length: dim }, (_, i) => `dim_${i}`)];
  const rows = results.map(r => {
    const escaped = '"' + r.text.replace(/"/g, '""') + '"';
    return [escaped, ...r.embedding].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function toTSV(results) {
  if (results.length === 0) return '';
  const dim = results[0].embedding.length;
  const header = ['text', ...Array.from({ length: dim }, (_, i) => `dim_${i}`)];
  const rows = results.map(r => {
    const escaped = r.text.replace(/\t/g, ' ').replace(/\n/g, ' ');
    return [escaped, ...r.embedding].join('\t');
  });
  return [header.join('\t'), ...rows].join('\n');
}

export function toNPY(results) {
  if (results.length === 0) return new Uint8Array(0);

  const nRows = results.length;
  const nCols = results[0].embedding.length;

  // Build header string
  const headerStr = `{'descr': '<f4', 'fortran_order': False, 'shape': (${nRows}, ${nCols}), }`;
  // Pad header to multiple of 64 bytes (including magic + version + header_len)
  const preambleLen = 10; // magic(6) + version(2) + header_len(2)
  let headerBytes = new TextEncoder().encode(headerStr + ' ');
  const totalLen = preambleLen + headerBytes.length;
  const padding = 64 - (totalLen % 64);
  const paddedHeader = headerStr + ' '.repeat(padding - 1) + '\n';
  headerBytes = new TextEncoder().encode(paddedHeader);

  const dataSize = nRows * nCols * 4; // float32
  const buffer = new ArrayBuffer(preambleLen + headerBytes.length + dataSize);
  const view = new DataView(buffer);

  // Magic: \x93NUMPY
  view.setUint8(0, 0x93);
  view.setUint8(1, 0x4E); // N
  view.setUint8(2, 0x55); // U
  view.setUint8(3, 0x4D); // M
  view.setUint8(4, 0x50); // P
  view.setUint8(5, 0x59); // Y

  // Version 1.0
  view.setUint8(6, 1);
  view.setUint8(7, 0);

  // Header length (little-endian uint16)
  view.setUint16(8, headerBytes.length, true);

  // Header string
  new Uint8Array(buffer, 10, headerBytes.length).set(headerBytes);

  // Data (float32, little-endian)
  const dataOffset = preambleLen + headerBytes.length;
  const floatView = new Float32Array(buffer, dataOffset, nRows * nCols);
  for (let i = 0; i < nRows; i++) {
    for (let j = 0; j < nCols; j++) {
      floatView[i * nCols + j] = results[i].embedding[j];
    }
  }

  return new Uint8Array(buffer);
}

export function downloadFile(content, filename, mimeType) {
  const blob = content instanceof Uint8Array
    ? new Blob([content], { type: mimeType })
    : new Blob([content], { type: mimeType });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
