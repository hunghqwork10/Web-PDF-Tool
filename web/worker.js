const TOTAL_PAGES_CAP = 5000;

let pdfArrayBuffer = null;
let pdfBridgeModule = null;
let pdfBridgeReady = false;
let currentDocId = -1;

const WASM_URL = 'wasm/engine.wasm';
const WASM_JS_URL = 'wasm/engine.js';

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
      case 'get-text':
        await handleGetText(payload.pageNumber);
        break;
      default:
        self.postMessage({ type: 'error', payload: { message: 'Unknown message type: ' + type } });
    }
  } catch (err) {
    self.postMessage({ type: 'error', payload: { message: err.message || String(err) } });
  }
};

async function ensurePdfBridge() {
  if (pdfBridgeReady) return;

  await importScripts(WASM_JS_URL);

  pdfBridgeModule = await Module({
    wasmBinary: await (await fetch(WASM_URL)).arrayBuffer(),
    locateFile: (path) => WASM_URL,
  });

  pdfBridgeModule._pdf_bridge_init();
  pdfBridgeReady = true;
}

async function handleLoadPdf(arrayBuffer) {
  pdfArrayBuffer = arrayBuffer;

  await ensurePdfBridge();

  const heap = pdfBridgeModule._malloc(arrayBuffer.byteLength);
  const heapArray = new Uint8Array(pdfBridgeModule.HEAPU8.buffer, heap, arrayBuffer.byteLength);
  heapArray.set(new Uint8Array(arrayBuffer));

  const docId = pdfBridgeModule._pdf_bridge_load(heap, arrayBuffer.byteLength);
  pdfBridgeModule._free(heap);

  if (docId < 0) {
    self.postMessage({ type: 'error', payload: { message: 'Không thể tải PDF' } });
    return;
  }

  currentDocId = docId;
  const totalPages = Math.min(pdfBridgeModule._pdf_bridge_page_count(docId), TOTAL_PAGES_CAP);

  self.postMessage({
    type: 'pdf-loaded',
    payload: {
      totalPages
    }
  });
}

async function handleRenderPage(pageNumber, scale) {
  if (!pdfArrayBuffer || !pdfBridgeReady || currentDocId < 0) {
    self.postMessage({ type: 'error', payload: { message: 'Chưa có dữ liệu PDF' } });
    return;
  }

  const width = Math.floor(612 * scale);
  const height = Math.floor(792 * scale);

  const bufSize = width * height * 4;
  const bufPtr = pdfBridgeModule._malloc(bufSize);

  const ret = pdfBridgeModule._pdf_bridge_render(currentDocId, pageNumber - 1, width, height, bufPtr);

  if (ret !== 0) {
    pdfBridgeModule._free(bufPtr);
    self.postMessage({ type: 'error', payload: { message: 'Không thể render trang' } });
    return;
  }

  const imgData = new Uint8ClampedArray(pdfBridgeModule.HEAPU8.buffer, bufPtr, bufSize);

  self.postMessage({
    type: 'page-rendered',
    payload: {
      width,
      height,
      data: imgData
    }
  }, [imgData.buffer]);

  pdfBridgeModule._free(bufPtr);
}

async function handleGetText(pageNumber) {
  if (!pdfArrayBuffer || !pdfBridgeReady || currentDocId < 0) {
    self.postMessage({ type: 'error', payload: { message: 'Chưa có dữ liệu PDF' } });
    return;
  }

  const lenPtr = pdfBridgeModule._malloc(4);
  const textPtr = pdfBridgeModule._pdf_bridge_get_text(currentDocId, pageNumber - 1, lenPtr);

  if (!textPtr) {
    pdfBridgeModule._free(lenPtr);
    self.postMessage({ type: 'error', payload: { message: 'Không thể trích xuất text' } });
    return;
  }

  const len = pdfBridgeModule.getValue(lenPtr, 'i32');
  const bytes = new Uint8Array(pdfBridgeModule.HEAPU8.buffer, textPtr, len);
  const text = new TextDecoder().decode(bytes);

  pdfBridgeModule._pdf_bridge_free_string(textPtr);
  pdfBridgeModule._free(lenPtr);

  self.postMessage({
    type: 'page-text',
    payload: {
      pageNumber,
      text
    }
  });
}