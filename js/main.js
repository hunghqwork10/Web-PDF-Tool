const fileInput = document.getElementById('file-input');
const btnOpen = document.getElementById('btn-open');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnFit = document.getElementById('btn-fit');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnDownload = document.getElementById('btn-download');
const pdfCanvas = document.getElementById('pdf-canvas');
const noFile = document.getElementById('no-file');
const pageContainer = document.getElementById('page-container');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');
const currentPageEl = document.getElementById('current-page');
const totalPagesEl = document.getElementById('total-pages');

let worker;
let currentPage = 1;
let totalPages = 0;
let scale = 1.0;
let pdfArrayBuffer = null;

function initWorker() {
  worker = new Worker('js/worker.js', { type: 'module' });

  worker.onmessage = (e) => {
    const { type, payload } = e.data;

    switch (type) {
      case 'ready':
        console.log('Worker ready');
        break;
      case 'pdf-loaded':
        totalPages = payload.totalPages;
        totalPagesEl.textContent = totalPages;
        currentPage = 1;
        currentPageEl.textContent = currentPage;
        setControlsEnabled(true);
        hideLoading();
        showCanvas();
        renderPage(currentPage);
        break;
      case 'page-rendered':
        const ctx = pdfCanvas.getContext('2d');
        const imgData = new ImageData(payload.width, payload.height);
        imgData.data.set(payload.data);
        ctx.putImageData(imgData, 0, 0);
        pdfCanvas.width = payload.width;
        pdfCanvas.height = payload.height;
        hideLoading();
        break;
      case 'error':
        console.error('Worker error:', payload);
        showLoading('Lỗi: ' + payload.message);
        break;
      default:
        console.warn('Unknown worker message:', type);
    }
  };

  worker.onerror = (e) => {
    console.error('Worker error:', e);
    showLoading('Lỗi web worker');
  };
}

function showLoading(text = 'Đang xử lý...') {
  loadingText.textContent = text;
  loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
  loadingOverlay.classList.add('hidden');
}

function showCanvas() {
  noFile.style.display = 'none';
  pdfCanvas.style.display = 'block';
}

function hideCanvas() {
  noFile.style.display = 'flex';
  pdfCanvas.style.display = 'none';
}

function setControlsEnabled(enabled) {
  btnZoomIn.disabled = !enabled;
  btnZoomOut.disabled = !enabled;
  btnFit.disabled = !enabled;
  btnPrev.disabled = !enabled || currentPage <= 1;
  btnNext.disabled = !enabled || currentPage >= totalPages;
  btnDownload.disabled = !enabled;
}

function renderPage(pageNum) {
  if (!worker || !pdfArrayBuffer) return;
  showLoading('Đang render trang ' + pageNum + '...');
  worker.postMessage({
    type: 'render-page',
    payload: {
      pageNumber: pageNum,
      scale
    }
  });
}

btnOpen.addEventListener('click', () => {
  fileInput.value = '';
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.type !== 'application/pdf') {
    alert('Vui lòng chọn file PDF');
    return;
  }
  showLoading('Đang tải file PDF...');
  hideCanvas();
  setControlsEnabled(false);
  const reader = new FileReader();
  reader.onload = (ev) => {
    pdfArrayBuffer = ev.target.result;
    worker.postMessage({
      type: 'load-pdf',
      payload: {
        arrayBuffer: pdfArrayBuffer
      }
    });
  };
  reader.readAsArrayBuffer(file);
});

btnPrev.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    currentPageEl.textContent = currentPage;
    setControlsEnabled(true);
    renderPage(currentPage);
  }
});

btnNext.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++;
    currentPageEl.textContent = currentPage;
    setControlsEnabled(true);
    renderPage(currentPage);
  }
});

btnZoomIn.addEventListener('click', () => {
  scale = Math.min(scale + 0.25, 3.0);
  renderPage(currentPage);
});

btnZoomOut.addEventListener('click', () => {
  scale = Math.max(scale - 0.25, 0.5);
  renderPage(currentPage);
});

btnFit.addEventListener('click', () => {
  scale = 1.0;
  renderPage(currentPage);
});

btnDownload.addEventListener('click', () => {
  if (!pdfArrayBuffer) return;
  const blob = new Blob([pdfArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'document.pdf';
  a.click();
  URL.revokeObjectURL(url);
});

window.addEventListener('load', initWorker);