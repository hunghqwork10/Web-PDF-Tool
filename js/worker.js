const TOTAL_PAGES_CAP = 5000;

let pdfArrayBuffer = null;
let pdfJsModule = null;

self.onmessage = async (e) => {
  const { type, payload } = e.data;

  try {
    switch (type) {
      case 'load-pdf':
        await handleLoadPdf(payload.arrayBuffer);
        break;
      case 'render-page':
        await handleRenderPage(payload.pageNumber, payload.scale);
        break;
      default:
        self.postMessage({ type: 'error', payload: { message: 'Unknown message type: ' + type } });
    }
  } catch (err) {
    self.postMessage({ type: 'error', payload: { message: err.message || String(err) } });
  }
};

async function ensurePdfJs() {
  if (pdfJsModule) return pdfJsModule;
  pdfJsModule = await import('https://unpkg.com/pdfjs-dist@4.8.69/build/pdf.mjs');
  return pdfJsModule;
}

async function handleLoadPdf(arrayBuffer) {
  pdfArrayBuffer = arrayBuffer;

  const { getDocument, GlobalWorkerOptions } = await ensurePdfJs();

  const doc = await getDocument({ data: arrayBuffer }).promise;
  const totalPages = Math.min(doc.numPages, TOTAL_PAGES_CAP);

  self.postMessage({
    type: 'pdf-loaded',
    payload: {
      totalPages
    }
  });

  doc.destroy();
}

async function handleRenderPage(pageNumber, scale) {
  if (!pdfArrayBuffer) {
    self.postMessage({ type: 'error', payload: { message: 'Chưa có dữ liệu PDF' } });
    return;
  }

  const { getDocument } = await ensurePdfJs();

  const doc = await getDocument({ data: pdfArrayBuffer }).promise;
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });

  const canvas = new OffscreenCanvas(viewport.width, viewport.height);
  const ctx = canvas.getContext('2d');

  await page.render({
    canvasContext: ctx,
    viewport
  }).promise;

  const imgData = ctx.getImageData(0, 0, viewport.width, viewport.height);

  self.postMessage({
    type: 'page-rendered',
    payload: {
      width: viewport.width,
      height: viewport.height,
      data: imgData.data
    }
  }, [imgData.data.buffer]);

  doc.destroy();
}