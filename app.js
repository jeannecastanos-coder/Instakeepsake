// app.js - camera + stickers + export (image/pdf) + QR generation

const { jsPDF } = window.jspdf || { jsPDF: null }; // UMD jsPDF entry
const webcam = document.getElementById('webcam');
const cameraBox = document.getElementById('camera-box');
const stickerLayer = document.getElementById('sticker-layer');
const canvas = document.getElementById('hidden-canvas');

let currentFilter = 'filter-original';
let capturedPhotos = [];
let selectedLayout = 'single';

let activeSticker = null; // reference to selected sticker element

async function initCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 1600, facingMode: 'user' },
      audio: false
    });
    webcam.srcObject = stream;
  } catch (err) {
    alert("Unable to access camera. Please allow webcam permissions or test on localhost/HTTPS.");
    console.error(err);
  }
}

function switchStep(step) {
  document.querySelectorAll('.step-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));

  document.getElementById(`step${step}-btn`).classList.add('active');
  document.getElementById(`panel-${step}`).classList.add('active');
}

function toggleSubTab(event, tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  event.target.classList.add('active');
  if (tab === 'filter') {
    document.getElementById('tab-filter').style.display = 'flex';
    document.getElementById('tab-sticker').style.display = 'none';
  } else {
    document.getElementById('tab-filter').style.display = 'none';
    document.getElementById('tab-sticker').style.display = 'grid';
  }
}

function setFilter(filterName, element) {
  currentFilter = filterName;
  webcam.className = filterName;
  document.querySelectorAll('.filter-thumb').forEach(t => t.classList.remove('active'));
  element.classList.add('active');
}

function addSticker(emoji) {
  const sticker = document.createElement('div');
  sticker.className = 'placed-sticker';
  sticker.innerText = emoji;
  sticker.style.left = '40%';
  sticker.style.top = '40%';
  sticker.dataset.scale = 1;
  sticker.dataset.rotate = 0;
  enableStickerInteractions(sticker);
  stickerLayer.appendChild(sticker);
}

function addImageSticker(src) {
  const sticker = document.createElement('div');
  sticker.className = 'placed-sticker';
  sticker.style.width = '80px';
  sticker.style.height = '80px';
  sticker.style.left = '40%';
  sticker.style.top = '40%';
  sticker.dataset.scale = 1;
  sticker.dataset.rotate = 0;

  const img = document.createElement('img');
  img.src = src;
  img.alt = 'sticker';
  sticker.appendChild(img);

  enableStickerInteractions(sticker);
  stickerLayer.appendChild(sticker);
}

function handleStickerUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  addImageSticker(url);
  // reset input so same file can be uploaded again if needed
  e.target.value = '';
}

function clearStickers() {
  stickerLayer.innerHTML = '';
  capturedPhotos = [];
  updatePrintArea();
}

function enableStickerInteractions(element) {
  // allow dragging, selecting, scaling (wheel), rotating (Shift+wheel), delete (double-click)
  element.style.position = 'absolute';
  element.style.touchAction = 'none';
  element.onpointerdown = stickerPointerDown;
  element.onpointerup = stickerPointerUp;
  element.ondblclick = () => {
    element.remove();
    if (activeSticker === element) activeSticker = null;
  };

  element.addEventListener('click', (ev) => {
    ev.stopPropagation();
    selectSticker(element);
  });

  element.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    // scale with wheel; rotate when shift pressed
    const step = ev.deltaY < 0 ? 0.05 : -0.05;
    if (ev.shiftKey) {
      // rotate
      const r = (parseFloat(element.dataset.rotate) || 0) + (step * 40);
      element.dataset.rotate = r;
      element.style.transform = `translate(-50%,-50%) scale(${element.dataset.scale || 1}) rotate(${r}deg)`;
    } else {
      // scale
      const s = Math.max(0.2, (parseFloat(element.dataset.scale) || 1) + step);
      element.dataset.scale = s;
      element.style.transform = `translate(-50%,-50%) scale(${s}) rotate(${element.dataset.rotate || 0}deg)`;
    }
  }, { passive: false });

  // make keyboard-deletable
  element.tabIndex = 0;
}

function stickerPointerDown(e) {
  e.preventDefault();
  e.stopPropagation();
  const el = e.currentTarget;
  selectSticker(el);

  // pointer capture for smooth movement
  el.setPointerCapture(e.pointerId);
  const startX = e.clientX;
  const startY = e.clientY;

  // record original offset relative to parent
  const rect = el.getBoundingClientRect();
  const parentRect = cameraBox.getBoundingClientRect();
  const offsetLeft = rect.left - parentRect.left;
  const offsetTop = rect.top - parentRect.top;

  function onPointerMove(ev) {
    ev.preventDefault();
    // compute new left/top in px and convert to percent so responsive
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    const newLeftPx = offsetLeft + dx;
    const newTopPx = offsetTop + dy;
    const percentLeft = (newLeftPx / parentRect.width) * 100;
    const percentTop = (newTopPx / parentRect.height) * 100;
    el.style.left = `${percentLeft}%`;
    el.style.top = `${percentTop}%`;
  }

  function onPointerUp(ev) {
    el.releasePointerCapture(e.pointerId);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
  }

  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerup', onPointerUp);
}

function stickerPointerUp(e) {
  // placeholder for future needs
}

function selectSticker(el) {
  if (activeSticker && activeSticker !== el) {
    activeSticker.classList.remove('selected');
  }
  activeSticker = el;
  el.classList.add('selected');
  // focus to allow keyboard Delete
  el.focus();
}

// keyboard Delete for selected sticker
document.addEventListener('keydown', (e) => {
  if (!activeSticker) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    activeSticker.remove();
    activeSticker = null;
  }
});

// Clicking outside stickers deselects
cameraBox.addEventListener('click', () => {
  if (activeSticker) {
    activeSticker.classList.remove('selected');
    activeSticker = null;
  }
});

// Capture logic
function takeSnap() {
  const ctx = canvas.getContext('2d');
  const width = webcam.videoWidth || 1280;
  const height = webcam.videoHeight || 1600;

  canvas.width = width;
  canvas.height = height;

  // mirror to match preview
  ctx.translate(width, 0);
  ctx.scale(-1, 1);

  // apply current filter
  ctx.filter = getComputedStyle(webcam).filter || 'none';
  ctx.drawImage(webcam, 0, 0, width, height);

  // reset transform for sticker drawing
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = 'none';

  // draw stickers (map positioning from DOM to canvas)
  const rect = cameraBox.getBoundingClientRect();
  const scaleX = width / rect.width;
  const scaleY = height / rect.height;

  const stickers = stickerLayer.querySelectorAll('.placed-sticker');
  stickers.forEach(s => {
    const sRect = s.getBoundingClientRect();
    // center-based drawing: we used translate(-50%,-50%) in transforms so position is top-left in DOM but visually centered
    const img = s.querySelector('img');
    const innerText = s.innerText || null;

    const style = getComputedStyle(s);
    const sWidth = (parseFloat(style.width) || sRect.width) * (parseFloat(s.dataset.scale) || 1);
    const sHeight = (parseFloat(style.height) || sRect.height) * (parseFloat(s.dataset.scale) || 1);

    // compute center
    const centerX = (sRect.left - rect.left + sRect.width / 2) * scaleX;
    const centerY = (sRect.top - rect.top + sRect.height / 2) * scaleY;

    ctx.save();
    ctx.translate(centerX, centerY);
    const rotation = (parseFloat(s.dataset.rotate) || 0) * Math.PI / 180;
    ctx.rotate(rotation);
    ctx.scale(Math.max(0.2, parseFloat(s.dataset.scale) || 1), Math.max(0.2, parseFloat(s.dataset.scale) || 1));
    if (img) {
      // draw image centered
      // compute target draw size relative to viewport scale
      const drawW = (sRect.width) * scaleX;
      const drawH = (sRect.height) * scaleY;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    } else if (innerText) {
      // emoji/text drawing
      const fontSize = parseFloat(style.fontSize || '38px') * scaleX;
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(innerText, 0, 0);
    }
    ctx.restore();
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

  if (selectedLayout === 'single') {
    capturedPhotos = [dataUrl];
  } else {
    capturedPhotos.push(dataUrl);
    if (capturedPhotos.length > 3) capturedPhotos.shift();
  }

  updatePrintArea();

  if (selectedLayout === 'strip' && capturedPhotos.length === 3) {
    switchStep(2);
  } else if (selectedLayout === 'single') {
    switchStep(2);
  }
}

function setLayout(mode) {
  selectedLayout = mode;
  document.getElementById('layout-single-btn').classList.toggle('active', mode === 'single');
  document.getElementById('layout-strip-btn').classList.toggle('active', mode === 'strip');
  updatePrintArea();
}

function updatePrintArea() {
  const container = document.getElementById('strip-frames-container');
  container.innerHTML = '';

  const count = selectedLayout === 'single' ? 1 : 3;

  for (let i = 0; i < count; i++) {
    const frame = document.createElement('div');
    frame.className = 'strip-frame';
    const img = document.createElement('img');

    if (capturedPhotos[i]) {
      img.src = capturedPhotos[i];
    } else {
      img.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" fill="%23CCC"><rect width="100" height="100"/></svg>';
    }

    frame.appendChild(img);
    container.appendChild(frame);
  }

  generatePhotoQR();
}

// QR generation (same strategy: try to shrink)
const QR_SAFE_CHAR_LIMIT = 900;
const QR_SHRINK_STEPS = [
  [96, 120, 0.5],
  [72, 90, 0.4],
  [56, 70, 0.35],
  [40, 50, 0.3],
  [28, 35, 0.25]
];

function generatePhotoQR() {
  const activePhoto = capturedPhotos[0];
  if (!activePhoto) {
    renderQR(window.location.href);
    return;
  }
  shrinkForQR(activePhoto, 0, (result) => {
    renderQR(result || 'instakeepsake photobooth');
  });
}

function shrinkForQR(photoDataUrl, stepIndex, callback) {
  if (stepIndex >= QR_SHRINK_STEPS.length) {
    callback(null);
    return;
  }
  const [w, h, quality] = QR_SHRINK_STEPS[stepIndex];
  const img = new Image();
  img.onload = function () {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    cx.drawImage(img, 0, 0, w, h);
    const thumb = c.toDataURL('image/jpeg', quality);
    if (thumb.length <= QR_SAFE_CHAR_LIMIT) {
      callback(thumb);
    } else {
      shrinkForQR(photoDataUrl, stepIndex + 1, callback);
    }
  };
  img.onerror = function () {
    shrinkForQR(photoDataUrl, stepIndex + 1, callback);
  };
  img.src = photoDataUrl;
}

function renderQR(data) {
  const box = document.getElementById('qr-box');
  box.innerHTML = '<canvas id="qr-canvas"></canvas>';
  try {
    new QRious({
      element: document.getElementById('qr-canvas'),
      value: data,
      size: 240,
      level: 'M'
    });
  } catch (e) {
    box.innerHTML = '<div style="font-size:8px;text-align:center;padding:4px;color:#8C827A;">QR unavailable</div>';
  }
}

// Export combined image - produce large (printable) combined canvas
async function createCombinedCanvas() {
  // target width in pixels for export (high-quality)
  const targetWidth = 1080; // wide enough for prints
  const frameAspect = 4 / 5; // width / height of each frame
  const frameHeight = Math.round(targetWidth / frameAspect);

  const count = selectedLayout === 'single' ? 1 : 3;
  const totalHeight = frameHeight * count;

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = targetWidth;
  exportCanvas.height = totalHeight;
  const ctx = exportCanvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

  for (let i = 0; i < count; i++) {
    const src = capturedPhotos[i] || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width=100 height=100 fill="%23DDD"><rect width="100" height="100"/></svg>';
    // wait for image to load
    await drawImageToCanvas(ctx, src, 0, i * frameHeight, targetWidth, frameHeight);
  }

  // optionally draw footer / logo / qr same as print area
  // draw QR as small thumb bottom-right
  const qrCanvas = document.getElementById('qr-canvas');
  if (qrCanvas) {
    // draw QR at bottom-right with margin
    const margin = 18;
    const qrW = 140;
    const qrH = 140;
    try {
      ctx.drawImage(qrCanvas, exportCanvas.width - qrW - margin, exportCanvas.height - qrH - margin, qrW, qrH);
    } catch (e) {
      // ignore QR draw errors
    }
  }

  return exportCanvas;
}

function drawImageToCanvas(ctx, src, dx, dy, dw, dh) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = function () {
      // center-crop behavior to fill frame while preserving aspect
      const arSrc = img.width / img.height;
      const arDest = dw / dh;
      let sx = 0, sy = 0, sW = img.width, sH = img.height;
      if (arSrc > arDest) {
        // source is wider -> crop sides
        sW = img.height * arDest;
        sx = (img.width - sW) / 2;
      } else {
        // source taller -> crop top/bottom
        sH = img.width / arDest;
        sy = (img.height - sH) / 2;
      }
      ctx.drawImage(img, sx, sy, sW, sH, dx, dy, dw, dh);
      resolve();
    };
    img.onerror = function () {
      // draw placeholder
      ctx.fillStyle = '#EEE';
      ctx.fillRect(dx, dy, dw, dh);
      resolve();
    };
    // for data URLs and same-origin images this will work; uploaded object URLs are same-origin
    img.crossOrigin = "anonymous";
    img.src = src;
  });
}

async function downloadCombinedImage() {
  const exportCanvas = await createCombinedCanvas();
  exportCanvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = selectedLayout === 'single' ? 'instakeepsake-photo.jpg' : 'instakeepsake-strip.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, 'image/jpeg', 0.92);
}

async function downloadCombinedPDF() {
  const exportCanvas = await createCombinedCanvas();
  const imgData = exportCanvas.toDataURL('image/jpeg', 0.92);

  if (!jsPDF) {
    alert('PDF export requires jsPDF to be loaded.');
    return;
  }

  // create PDF sized to A4 or custom depending on aspect
  // use mm units
  const pdf = new jsPDF({
    unit: 'mm',
    format: 'a4'
  });

  // page size in mm
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  // convert canvas size to mm at 96 DPI approximation: mm = px * 25.4 / dpi
  const dpi = 96;
  const imgWidthMM = (exportCanvas.width * 25.4) / dpi;
  const imgHeightMM = (exportCanvas.height * 25.4) / dpi;

  // fit image into page with small margins
  const margin = 8;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;
  let drawW = imgWidthMM;
  let drawH = imgHeightMM;
  const ratio = Math.min(maxWidth / drawW, maxHeight / drawH, 1);
  drawW = drawW * ratio;
  drawH = drawH * ratio;

  const x = (pageWidth - drawW) / 2;
  const y = (pageHeight - drawH) / 2;

  pdf.addImage(imgData, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
  pdf.save(selectedLayout === 'single' ? 'instakeepsake-photo.pdf' : 'instakeepsake-strip.pdf');
}

// Print
function triggerDirectPrint() {
  window.print();
}

// initialize
document.addEventListener('DOMContentLoaded', () => {
  initCamera();
  updatePrintArea();
});
