/* LeafSort Vision — On-Device Mobile Web Recognizer (TF.js MobileNet + KNN + COCO-SSD) */

const STORAGE_KEY = 'leafsort_knn_model_v1';

const PRESETS = {
  tobacco: [
    { id: 'lot1', tag: 'LOT 1', desc: 'Top Grade (Clean / Uniform)', css: 'lot-1' },
    { id: 'lot2', tag: 'LOT 2', desc: 'Intermediate (Minor Spots)', css: 'lot-2' },
    { id: 'lot3', tag: 'LOT 3', desc: 'Lower / Torn / Stained', css: 'lot-3' },
    { id: 'empty', tag: 'TABLE', desc: 'Empty / Background', css: 'empty' }
  ],
  clothes: [
    { id: 'lot1', tag: 'LOT 1', desc: 'Ironed / Smooth Cotton', css: 'lot-1' },
    { id: 'lot2', tag: 'LOT 2', desc: 'Light Creases / Knit', css: 'lot-2' },
    { id: 'lot3', tag: 'LOT 3', desc: 'Wrinkled / Wool / Rough', css: 'lot-3' },
    { id: 'empty', tag: 'TABLE', desc: 'Empty Surface / Background', css: 'empty' }
  ],
  paper: [
    { id: 'lot1', tag: 'LOT 1', desc: 'Clean Flat Sheet', css: 'lot-1' },
    { id: 'lot2', tag: 'LOT 2', desc: 'Creased / Light Marks', css: 'lot-2' },
    { id: 'lot3', tag: 'LOT 3', desc: 'Torn / Heavily Crumpled', css: 'lot-3' },
    { id: 'empty', tag: 'TABLE', desc: 'Empty Desk / Hand Away', css: 'empty' }
  ],
  fruit: [
    { id: 'lot1', tag: 'LOT 1', desc: 'Fresh / Unblemished', css: 'lot-1' },
    { id: 'lot2', tag: 'LOT 2', desc: 'Light Spots / Ripening', css: 'lot-2' },
    { id: 'lot3', tag: 'LOT 3', desc: 'Bruised / Dry / Damaged', css: 'lot-3' },
    { id: 'empty', tag: 'TABLE', desc: 'Empty Surface', css: 'empty' }
  ],
  hand: [
    { id: 'lot1', tag: 'LOT 1', desc: 'Open Palm (5 Fingers)', css: 'lot-1' },
    { id: 'lot2', tag: 'LOT 2', desc: 'Peace Sign (2 Fingers)', css: 'lot-2' },
    { id: 'lot3', tag: 'LOT 3', desc: 'Closed Fist', css: 'lot-3' },
    { id: 'empty', tag: 'EMPTY', desc: 'No Hand in Frame', css: 'empty' }
  ]
};

const state = {
  mode: 'sorter', // 'sorter' | 'instant'
  preset: 'tobacco',
  classes: PRESETS.tobacco.map((c) => ({ ...c })),
  facingMode: 'environment',
  stream: null,
  torchOn: false,
  soundEnabled: false,
  paused: false,
  usingUploadedPhoto: false,
  mobilenetModel: null,
  cocoModel: null,
  cocoLoading: false,
  classifier: null,
  activeRecordingId: null,
  recordTimer: null,
  lastPrediction: null,
  stableLotId: null,
  stableStreak: 0,
  tally: { lot1: 0, lot2: 0, lot3: 0 },
  loopRunning: false,
  audioCtx: null,
  lastUniformity: 80,
  piSocket: null,
  piConnected: false,
  lastSentLotTs: 0
};

// DOM elements
const els = {
  appShell: document.getElementById('appShell'),
  video: document.getElementById('video'),
  uploadedImage: document.getElementById('uploadedImage'),
  overlayCanvas: document.getElementById('overlayCanvas'),
  cropCanvas: document.getElementById('cropCanvas'),
  cameraStage: document.getElementById('cameraStage'),
  reticle: document.getElementById('reticle'),
  verdictBadge: document.getElementById('verdictBadge'),
  verdictLabel: document.getElementById('verdictLabel'),
  verdictConf: document.getElementById('verdictConf'),
  colorSwatch: document.getElementById('colorSwatch'),
  surfaceMetrics: document.getElementById('surfaceMetrics'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingMessage: document.getElementById('loadingMessage'),
  btnStartCamera: document.getElementById('btnStartCamera'),
  modelStatusDot: document.getElementById('modelStatusDot'),
  statusText: document.getElementById('statusText'),
  httpsWarning: document.getElementById('httpsWarning'),
  btnFlipCamera: document.getElementById('btnFlipCamera'),
  btnTorch: document.getElementById('btnTorch'),
  btnSound: document.getElementById('btnSound'),
  btnShare: document.getElementById('btnShare'),
  btnPause: document.getElementById('btnPause'),
  btnResumeCamera: document.getElementById('btnResumeCamera'),
  fileInput: document.getElementById('fileInput'),
  sorterPanel: document.getElementById('sorterPanel'),
  instantPanel: document.getElementById('instantPanel'),
  simPanel: document.getElementById('simPanel'),
  lotGrid: document.getElementById('lotGrid'),
  btnCountCurrent: document.getElementById('btnCountCurrent'),
  tallyReadout: document.getElementById('tallyReadout'),
  btnSaveLocal: document.getElementById('btnSaveLocal'),
  btnExportJson: document.getElementById('btnExportJson'),
  importJsonInput: document.getElementById('importJsonInput'),
  btnResetAll: document.getElementById('btnResetAll'),
  cocoStatusBadge: document.getElementById('cocoStatusBadge'),
  detectedObjectsList: document.getElementById('detectedObjectsList'),
  imagenetPredictions: document.getElementById('imagenetPredictions'),
  toast: document.getElementById('toast'),
  piWsUrl: document.getElementById('piWsUrl'),
  btnPiConnect: document.getElementById('btnPiConnect'),
  piBridgeDot: document.getElementById('piBridgeDot'),
  piBridgeStatus: document.getElementById('piBridgeStatus')
};

const overlayCtx = els.overlayCanvas.getContext('2d');
const cropCtx = els.cropCanvas.getContext('2d', { willReadFrequently: true });

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.add('hidden'), 2400);
}

function playFeedbackTone(lotId) {
  if (!state.soundEnabled) return;
  if (navigator.vibrate) {
    navigator.vibrate(lotId === 'lot1' ? 25 : lotId === 'lot2' ? [20, 30, 20] : 50);
  }
  try {
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      state.audioCtx = new AudioCtx();
    }
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();
    const freqMap = { lot1: 740, lot2: 520, lot3: 330 };
    osc.frequency.value = freqMap[lotId] || 440;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.08, state.audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, state.audioCtx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(state.audioCtx.destination);
    osc.start();
    osc.stop(state.audioCtx.currentTime + 0.13);
  } catch (_) {
    // ignore audio block
  }
}

function renderLotCards() {
  const counts = state.classifier ? state.classifier.getClassExampleCount() : {};
  els.lotGrid.innerHTML = '';

  state.classes.forEach((cls) => {
    const count = counts[cls.id] || 0;
    const card = document.createElement('div');
    card.className = `lot-card ${cls.css}`;
    card.dataset.classId = cls.id;
    card.innerHTML = `
      <div class="lot-header">
        <div class="lot-title-wrap">
          <span class="lot-tag">${cls.tag}</span>
          <div class="lot-desc" data-rename="${cls.id}" title="Tap to rename: ${cls.desc}">${cls.desc}</div>
        </div>
        <button class="clear-class-btn" data-clear="${cls.id}" title="Clear samples for ${cls.tag}">✕</button>
      </div>
      <div class="bar-row">
        <div class="bar-track"><div class="bar-fill" id="bar-${cls.id}"></div></div>
        <span class="bar-pct" id="pct-${cls.id}">0%</span>
      </div>
      <button class="train-btn" data-train="${cls.id}">
        <span>Hold to Train</span>
        <span class="sample-pill" id="cnt-${cls.id}">${count}</span>
      </button>
    `;
    els.lotGrid.appendChild(card);
  });

  // Wire tap-to-rename on lot descriptions
  els.lotGrid.querySelectorAll('[data-rename]').forEach((el) => {
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => {
      const id = el.dataset.rename;
      const cls = state.classes.find((c) => c.id === id);
      if (!cls) return;
      const next = window.prompt(`Rename ${cls.tag} label:`, cls.desc);
      if (next && next.trim()) {
        cls.desc = next.trim();
        el.textContent = cls.desc;
        el.title = `Tap to rename: ${cls.desc}`;
      }
    });
  });

  // Wire clear buttons
  els.lotGrid.querySelectorAll('[data-clear]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.clear;
      if (state.classifier && state.classifier.getClassExampleCount()[id]) {
        state.classifier.clearClass(id);
        updateSampleCounts();
        showToast(`Cleared ${id.toUpperCase()} samples`);
      }
    });
  });

  // Wire hold-to-train buttons (works cleanly on mobile touch + desktop mouse)
  els.lotGrid.querySelectorAll('[data-train]').forEach((btn) => {
    const id = btn.dataset.train;

    const startRec = (e) => {
      e.preventDefault();
      if (!state.mobilenetModel) {
        showToast('Wait a moment — AI model is still loading');
        return;
      }
      if (!getActiveSource()) {
        showToast('Enable camera or upload a photo first');
        return;
      }
      btn.classList.add('recording');
      state.activeRecordingId = id;
      captureSample(id);
      clearInterval(state.recordTimer);
      state.recordTimer = setInterval(() => {
        if (state.activeRecordingId === id) {
          captureSample(id);
        }
      }, 170);
    };

    const stopRec = () => {
      if (state.activeRecordingId === id) {
        state.activeRecordingId = null;
        clearInterval(state.recordTimer);
        btn.classList.remove('recording');
      }
    };

    btn.addEventListener('pointerdown', startRec);
    btn.addEventListener('pointerup', stopRec);
    btn.addEventListener('pointerleave', stopRec);
    btn.addEventListener('pointercancel', stopRec);
  });
}

function updateSampleCounts() {
  const counts = state.classifier ? state.classifier.getClassExampleCount() : {};
  let total = 0;
  state.classes.forEach((cls) => {
    const c = counts[cls.id] || 0;
    total += c;
    const el = document.getElementById(`cnt-${cls.id}`);
    if (el) el.textContent = c;
  });
  return total;
}

function getActiveSource() {
  if (state.usingUploadedPhoto && els.uploadedImage.complete && els.uploadedImage.naturalWidth > 0) {
    return els.uploadedImage;
  }
  if (els.video.readyState >= 2 && els.video.videoWidth > 0) {
    return els.video;
  }
  return null;
}

/**
 * Draws the center square ROI (~62% of smaller dimension) onto the 224x224 cropCanvas
 * and returns surface color + uniformity stats for visual inspection.
 */
function updateCropCanvasAndMetrics(source) {
  const srcW = source.videoWidth || source.naturalWidth;
  const srcH = source.videoHeight || source.naturalHeight;
  if (!srcW || !srcH) return false;

  const side = Math.floor(Math.min(srcW, srcH) * 0.62);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  cropCtx.drawImage(source, sx, sy, side, side, 0, 0, 224, 224);

  // Sample every 8th pixel to compute average RGB & color uniformity quickly
  const imgData = cropCtx.getImageData(0, 0, 224, 224).data;
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let i = 0; i < imgData.length; i += 32) {
    rSum += imgData[i];
    gSum += imgData[i + 1];
    bSum += imgData[i + 2];
    count++;
  }
  const rAvg = rSum / count;
  const gAvg = gSum / count;
  const bAvg = bSum / count;

  let diffSum = 0;
  for (let i = 0; i < imgData.length; i += 32) {
    const dr = imgData[i] - rAvg;
    const dg = imgData[i + 1] - gAvg;
    const db = imgData[i + 2] - bAvg;
    diffSum += Math.sqrt(dr * dr + dg * dg + db * db);
  }
  const meanDist = diffSum / count;
  // Map color variance into an intuitive 0-100% uniformity score
  const uniformity = Math.max(0, Math.min(100, Math.round(100 - (meanDist / 115) * 100)));
  state.lastUniformity = uniformity;

  els.colorSwatch.style.background = `rgb(${Math.round(rAvg)}, ${Math.round(gAvg)}, ${Math.round(bAvg)})`;
  els.surfaceMetrics.textContent = `Uniformity ${uniformity}%`;
  return true;
}

function captureSample(classId) {
  const src = getActiveSource();
  if (!src || !state.mobilenetModel || !state.classifier) return;

  updateCropCanvasAndMetrics(src);
  const activation = state.mobilenetModel.infer(els.cropCanvas, true);
  state.classifier.addExample(activation, classId);
  activation.dispose();
  updateSampleCounts();
  sendPiCommand({ cmd: 'train_sample', lot: classId, ts: Date.now() });
}

async function runSorterStep() {
  const src = getActiveSource();
  if (!src || !state.mobilenetModel || !state.classifier) return;

  updateCropCanvasAndMetrics(src);
  const numClasses = state.classifier.getNumClasses();

  if (numClasses === 0) {
    setVerdictUI('READY', 'Hold a Lot button to train', '--%', '');
    return;
  }

  const activation = state.mobilenetModel.infer(els.cropCanvas, true);
  let result;
  try {
    result = await state.classifier.predictClass(activation, 12);
  } finally {
    activation.dispose();
  }

  const confidences = result.confidences || {};
  let winnerId = result.label;
  let winnerConf = confidences[winnerId] || 0;

  state.classes.forEach((cls) => {
    const pct = Math.round((confidences[cls.id] || 0) * 100);
    const bar = document.getElementById(`bar-${cls.id}`);
    const pctEl = document.getElementById(`pct-${cls.id}`);
    const card = els.lotGrid.querySelector(`[data-class-id="${cls.id}"]`);
    if (bar) bar.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (card) card.classList.toggle('winner', cls.id === winnerId && winnerConf >= 0.45);
  });

  const winnerCls = state.classes.find((c) => c.id === winnerId);
  if (winnerCls && winnerConf >= 0.45) {
    setVerdictUI(winnerCls.tag, winnerCls.desc, `${Math.round(winnerConf * 100)}%`, winnerCls.css);
    state.lastPrediction = winnerId;

    // Stability trigger for subtle haptic/audio feedback + optional Raspberry Pi gate command
    if (winnerId === state.stableLotId) {
      state.stableStreak++;
    } else {
      state.stableLotId = winnerId;
      state.stableStreak = 1;
    }
    if (state.stableStreak === 4 && winnerId !== 'empty') {
      playFeedbackTone(winnerId);
      const now = Date.now();
      if (state.piConnected && now - state.lastSentLotTs > 700) {
        state.lastSentLotTs = now;
        sendPiCommand({
          cmd: 'sort',
          lot: winnerId,
          confidence: Number(winnerConf.toFixed(3)),
          uniformity: state.lastUniformity,
          ts: now
        });
      }
    }
  } else {
    setVerdictUI('UNSURE', 'Add more angles or hold steady', `${Math.round(winnerConf * 100)}%`, '');
    state.lastPrediction = null;
  }
}

function setVerdictUI(badge, label, conf, cssClass) {
  els.verdictBadge.textContent = badge;
  els.verdictBadge.className = `verdict-badge ${cssClass}`;
  els.verdictLabel.textContent = label;
  els.verdictConf.textContent = conf;

  els.cameraStage.classList.remove('lot-1', 'lot-2', 'lot-3');
  if (cssClass === 'lot-1' || cssClass === 'lot-2' || cssClass === 'lot-3') {
    els.cameraStage.classList.add(cssClass);
  }
}

/**
 * Draw COCO-SSD bounding boxes accurately accounting for object-fit: cover
 */
function drawDetections(detections, source) {
  const rect = els.cameraStage.getBoundingClientRect();
  const cw = Math.round(rect.width);
  const ch = Math.round(rect.height);
  if (els.overlayCanvas.width !== cw || els.overlayCanvas.height !== ch) {
    els.overlayCanvas.width = cw;
    els.overlayCanvas.height = ch;
  }
  overlayCtx.clearRect(0, 0, cw, ch);
  if (!detections || !detections.length) return;

  const srcW = source.videoWidth || source.naturalWidth;
  const srcH = source.videoHeight || source.naturalHeight;
  if (!srcW || !srcH) return;

  const scale = Math.max(cw / srcW, ch / srcH);
  const offsetX = (cw - srcW * scale) / 2;
  const offsetY = (ch - srcH * scale) / 2;

  detections.forEach((det) => {
    const [bx, by, bw, bh] = det.bbox;
    const x = bx * scale + offsetX;
    const y = by * scale + offsetY;
    const w = bw * scale;
    const h = bh * scale;

    overlayCtx.strokeStyle = '#10b981';
    overlayCtx.lineWidth = 2.5;
    overlayCtx.strokeRect(x, y, w, h);

    const text = `${det.class} ${Math.round(det.score * 100)}%`;
    overlayCtx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = overlayCtx.measureText(text).width + 12;
    const labelY = Math.max(22, y);

    overlayCtx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    overlayCtx.fillRect(x, labelY - 22, textW, 22);
    overlayCtx.fillStyle = '#042f2e';
    overlayCtx.fillText(text, x + 6, labelY - 6);
  });
}

async function runInstantStep() {
  const src = getActiveSource();
  if (!src || !state.mobilenetModel) return;

  updateCropCanvasAndMetrics(src);

  // 1. MobileNet general classification (1,000+ classes)
  const preds = await state.mobilenetModel.classify(src, 3);
  if (preds && preds.length) {
    const top = preds[0];
    setVerdictUI('SEEN', top.className.split(',')[0], `${Math.round(top.probability * 100)}%`, 'lot-1');
    els.imagenetPredictions.innerHTML = preds
      .map((p) => {
        const pct = Math.round(p.probability * 100);
        const cleanName = p.className.split(',')[0];
        return `
          <div class="pred-row">
            <div class="pred-meta">
              <span class="pred-name">${cleanName}</span>
              <span class="pred-score">${pct}%</span>
            </div>
            <div class="bar-track"><div class="pred-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      })
      .join('');
  }

  // 2. COCO-SSD live object bounding boxes
  if (state.cocoModel) {
    const detections = await state.cocoModel.detect(src, 6, 0.42);
    drawDetections(detections, src);
    if (detections.length) {
      els.detectedObjectsList.innerHTML = detections
        .map((d) => `<span class="det-chip">${d.class} · ${Math.round(d.score * 100)}%</span>`)
        .join('');
    } else {
      els.detectedObjectsList.innerHTML =
        '<span class="muted">No standard objects boxed yet — see top classifications below.</span>';
    }
  }
}

async function inferenceLoop() {
  if (!state.loopRunning) return;
  try {
    if (!state.paused && state.mode !== 'sim') {
      if (state.mode === 'sorter') {
        overlayCtx.clearRect(0, 0, els.overlayCanvas.width, els.overlayCanvas.height);
        await runSorterStep();
      } else if (state.mode === 'instant') {
        await runInstantStep();
      }
    }
  } catch (err) {
    console.warn('Inference step warning:', err);
  }
  const delay = state.mode === 'sim' ? 400 : state.mode === 'instant' ? 140 : 90;
  setTimeout(() => requestAnimationFrame(inferenceLoop), delay);
}

async function ensureCocoLoaded() {
  if (state.cocoModel || state.cocoLoading) return;
  state.cocoLoading = true;
  els.cocoStatusBadge.textContent = 'Loading COCO-SSD…';
  try {
    state.cocoModel = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    els.cocoStatusBadge.textContent = 'COCO-SSD Ready';
  } catch (err) {
    console.error(err);
    els.cocoStatusBadge.textContent = 'COCO-SSD Offline';
  } finally {
    state.cocoLoading = false;
  }
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    els.httpsWarning.classList.remove('hidden');
    els.loadingMessage.textContent = 'Camera unavailable in this browser context. Use HTTPS or upload a photo.';
    els.btnStartCamera.classList.add('hidden');
    return;
  }

  stopCamera();
  state.usingUploadedPhoto = false;
  els.uploadedImage.classList.add('hidden');
  els.btnResumeCamera.classList.add('hidden');
  els.video.classList.remove('hidden');

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: state.facingMode },
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    });
    state.stream = stream;
    els.video.srcObject = stream;
    await els.video.play();

    // Check torch / flashlight capability
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    els.btnTorch.disabled = !caps.torch;
    state.torchOn = false;
    els.btnTorch.classList.remove('active');

    els.loadingOverlay.classList.add('hidden');
  } catch (err) {
    console.error('Camera start failed:', err);
    els.loadingOverlay.classList.remove('hidden');
    els.loadingMessage.textContent =
      err.name === 'NotAllowedError'
        ? 'Camera permission denied. Allow camera access or tap Photo to test with an image.'
        : 'Could not open camera. Tap below to retry or use Photo upload.';
    els.btnStartCamera.classList.remove('hidden');
  }
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
}

/* Serialization for Save / Export / Import */
function serializeClassifier() {
  const dataset = state.classifier.getClassifierDataset();
  const payload = {
    version: 1,
    preset: state.preset,
    classes: state.classes,
    savedAt: new Date().toISOString(),
    tensors: {}
  };
  Object.entries(dataset).forEach(([label, tensor]) => {
    payload.tensors[label] = {
      data: Array.from(tensor.dataSync()),
      shape: tensor.shape
    };
  });
  return payload;
}

function loadSerializedClassifier(payload) {
  if (!payload || !payload.tensors) throw new Error('Invalid model file');
  const tensorObj = {};
  Object.entries(payload.tensors).forEach(([label, info]) => {
    tensorObj[label] = tf.tensor(info.data, info.shape);
  });
  state.classifier.setClassifierDataset(tensorObj);
  if (payload.preset && PRESETS[payload.preset]) {
    applyPreset(payload.preset, false);
  }
  updateSampleCounts();
}

function applyPreset(presetKey, announce = true) {
  if (!PRESETS[presetKey]) return;
  state.preset = presetKey;
  state.classes = PRESETS[presetKey].map((c) => ({ ...c }));
  document.querySelectorAll('.preset-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.preset === presetKey);
  });
  renderLotCards();
  if (announce) showToast(`Preset switched: ${presetKey}`);
}

/* Raspberry Pi Hardware WebSocket Bridge */
function updatePiBridgeUI(status, connected) {
  state.piConnected = connected;
  if (els.piBridgeDot) els.piBridgeDot.classList.toggle('connected', connected);
  if (els.piBridgeStatus) els.piBridgeStatus.textContent = status;
  if (els.btnPiConnect) els.btnPiConnect.textContent = connected ? 'Disconnect' : 'Connect Pi';
  document.querySelectorAll('[data-pi-test]').forEach((btn) => {
    btn.disabled = !connected;
  });
}

function sendPiCommand(payload) {
  if (!state.piSocket || state.piSocket.readyState !== WebSocket.OPEN) return false;
  try {
    state.piSocket.send(JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('Pi WS send failed:', err);
    return false;
  }
}

function disconnectPiBridge() {
  if (state.piSocket) {
    try {
      state.piSocket.close();
    } catch (_) {
      // ignore
    }
    state.piSocket = null;
  }
  updatePiBridgeUI('Disconnected (Optional)', false);
}

function connectPiBridge() {
  if (state.piConnected) {
    disconnectPiBridge();
    showToast('Disconnected from Raspberry Pi');
    return;
  }
  const url = (els.piWsUrl?.value || '').trim();
  if (!/^wss?:\/\/.+/.test(url)) {
    showToast('Enter a valid ws:// or wss:// Raspberry Pi URL');
    return;
  }
  updatePiBridgeUI('Connecting…', false);
  try {
    const ws = new WebSocket(url);
    state.piSocket = ws;
    ws.onopen = () => {
      updatePiBridgeUI(`Connected (${url})`, true);
      showToast('Raspberry Pi sorter connected');
      sendPiCommand({ cmd: 'hello', client: 'leaf-sorter-web', ts: Date.now() });
    };
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.event === 'ir_trigger' && state.mode === 'sorter' && state.lastPrediction) {
          sendPiCommand({
            cmd: 'sort',
            lot: state.lastPrediction,
            confidence: 0.9,
            uniformity: state.lastUniformity,
            ts: Date.now()
          });
        }
      } catch (_) {
        // ignore non-json
      }
    };
    ws.onerror = () => {
      updatePiBridgeUI('Connection failed — check Pi server & LAN', false);
      showToast('Could not reach Raspberry Pi WebSocket');
    };
    ws.onclose = () => {
      state.piSocket = null;
      updatePiBridgeUI('Disconnected (Optional)', false);
    };
  } catch (err) {
    updatePiBridgeUI('Blocked (HTTPS page needs localhost or wss://)', false);
    showToast('WebSocket blocked — use ws://localhost:8765 on Pi or wss://');
  }
}

function switchMode(mode) {
  if (!['sorter', 'instant', 'sim'].includes(mode)) return;
  state.mode = mode;

  const tabs = Array.from(document.querySelectorAll('.mode-tab'));
  tabs.forEach((t) => {
    const isSelected = t.dataset.mode === mode;
    t.classList.toggle('active', isSelected);
    t.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    t.setAttribute('tabindex', isSelected ? '0' : '-1');
  });

  const isSim = mode === 'sim';
  if (els.appShell) els.appShell.classList.toggle('sim-wide', isSim);
  els.cameraStage.classList.toggle('hidden', isSim);
  els.sorterPanel.classList.toggle('hidden', mode !== 'sorter');
  els.instantPanel.classList.toggle('hidden', mode !== 'instant');
  if (els.simPanel) els.simPanel.classList.toggle('hidden', !isSim);
  els.reticle.classList.toggle('hidden', mode !== 'sorter');

  if (isSim) {
    els.httpsWarning.classList.add('hidden');
  } else if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    els.httpsWarning.classList.remove('hidden');
  }

  if (mode === 'instant') {
    ensureCocoLoaded();
  } else {
    overlayCtx.clearRect(0, 0, els.overlayCanvas.width, els.overlayCanvas.height);
  }

  window.dispatchEvent(new CustomEvent('leafsort:modechange', { detail: { mode } }));
}

window.LeafSortApp = {
  showToast,
  switchMode,
  sendPiCommand,
  getClasses: () => state.classes
};

function wireEvents() {
  // Mode tabs (click + roving ArrowLeft/ArrowRight/Home/End keyboard navigation)
  const modeTabs = Array.from(document.querySelectorAll('.mode-tab'));
  modeTabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % modeTabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + modeTabs.length) % modeTabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = modeTabs.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        modeTabs[nextIdx].focus();
        switchMode(modeTabs[nextIdx].dataset.mode);
      }
    });
  });

  // Pi Hardware Bridge controls in Tab 1
  if (els.btnPiConnect) {
    els.btnPiConnect.addEventListener('click', connectPiBridge);
  }
  document.querySelectorAll('[data-pi-test]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lot = btn.dataset.piTest;
      if (sendPiCommand({ cmd: 'sort', lot, confidence: 0.99, uniformity: 95, manual_test: true, ts: Date.now() })) {
        showToast(`Sent test trigger for ${lot.toUpperCase()} to Pi`);
      }
    });
  });

  // Preset buttons
  document.querySelectorAll('.preset-pill').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  // Flip camera
  els.btnFlipCamera.addEventListener('click', () => {
    state.facingMode = state.facingMode === 'environment' ? 'user' : 'environment';
    startCamera();
  });

  // Torch
  els.btnTorch.addEventListener('click', async () => {
    if (!state.stream) return;
    const track = state.stream.getVideoTracks()[0];
    try {
      state.torchOn = !state.torchOn;
      await track.applyConstraints({ advanced: [{ torch: state.torchOn }] });
      els.btnTorch.classList.toggle('active', state.torchOn);
    } catch (_) {
      showToast('Flashlight not supported on this camera');
    }
  });

  // Sound / haptic
  els.btnSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    els.btnSound.classList.toggle('active', state.soundEnabled);
    showToast(state.soundEnabled ? 'Sound & vibration ON' : 'Sound & vibration OFF');
    if (state.soundEnabled) playFeedbackTone('lot1');
  });

  // Share / copy link
  if (els.btnShare) {
    els.btnShare.addEventListener('click', async () => {
      const url = window.location.href;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'LeafSort Vision', url });
          return;
        } catch (_) {
          // user cancelled or unsupported
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast('Link copied to clipboard');
      } catch (_) {
        showToast(url);
      }
    });
  }

  // Pause / Freeze
  els.btnPause.addEventListener('click', () => {
    state.paused = !state.paused;
    els.btnPause.textContent = state.paused ? '▶ Resume' : '⏸ Freeze';
    if (!state.usingUploadedPhoto) {
      if (state.paused) els.video.pause();
      else els.video.play();
    }
  });

  // Photo upload fallback / testing
  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      els.uploadedImage.onload = () => {
        state.usingUploadedPhoto = true;
        state.paused = false;
        els.btnPause.textContent = '⏸ Freeze';
        els.video.classList.add('hidden');
        els.uploadedImage.classList.remove('hidden');
        els.btnResumeCamera.classList.remove('hidden');
        els.loadingOverlay.classList.add('hidden');
        showToast('Photo loaded — you can train or classify it');
      };
      els.uploadedImage.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  els.btnResumeCamera.addEventListener('click', () => startCamera());
  els.btnStartCamera.addEventListener('click', () => startCamera());

  // Session Tally
  els.btnCountCurrent.addEventListener('click', () => {
    const lot = state.lastPrediction;
    if (lot && state.tally[lot] !== undefined) {
      state.tally[lot]++;
      els.tallyReadout.textContent = `L1: ${state.tally.lot1} · L2: ${state.tally.lot2} · L3: ${state.tally.lot3}`;
      playFeedbackTone(lot);
      showToast(`Logged ${lot.toUpperCase()}`);
    } else {
      showToast('Hold a trained item in frame first');
    }
  });

  // Save to localStorage
  els.btnSaveLocal.addEventListener('click', () => {
    if (!state.classifier || state.classifier.getNumClasses() === 0) {
      showToast('Train at least 1 lot before saving');
      return;
    }
    try {
      const payload = serializeClassifier();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      showToast('Model saved on this device');
    } catch (err) {
      showToast('Storage full — use Export JSON instead');
    }
  });

  // Export JSON
  els.btnExportJson.addEventListener('click', () => {
    if (!state.classifier || state.classifier.getNumClasses() === 0) {
      showToast('Nothing to export yet');
      return;
    }
    const payload = serializeClassifier();
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leafsort-${state.preset}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported model JSON');
  });

  // Import JSON
  els.importJsonInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(reader.result);
        loadSerializedClassifier(payload);
        showToast('Model imported!');
      } catch (err) {
        showToast('Invalid model JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Reset all
  els.btnResetAll.addEventListener('click', () => {
    if (state.classifier) state.classifier.clearAllClasses();
    state.tally = { lot1: 0, lot2: 0, lot3: 0 };
    els.tallyReadout.textContent = 'L1: 0 · L2: 0 · L3: 0';
    localStorage.removeItem(STORAGE_KEY);
    updateSampleCounts();
    setVerdictUI('READY', 'Add samples below', '--%', '');
    showToast('All training samples cleared');
  });
}

async function init() {
  const startInSim = location.hash === '#sim';
  if (!startInSim && !window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    els.httpsWarning.classList.remove('hidden');
  }

  renderLotCards();
  wireEvents();

  if (startInSim) {
    switchMode('sim');
  }

  // Start camera (unless starting directly in 3D sim) & load AI models in parallel
  const cameraPromise = startInSim ? Promise.resolve() : startCamera();

  window.addEventListener('leafsort:modechange', (e) => {
    if (e.detail?.mode !== 'sim' && !state.stream && !state.usingUploadedPhoto) {
      startCamera();
    }
  });

  try {
    els.statusText.textContent = 'Loading MobileNet v2…';
    if (typeof tf !== 'undefined' && typeof mobilenet !== 'undefined' && typeof knnClassifier !== 'undefined') {
      await tf.ready();
      state.classifier = knnClassifier.create();
      state.mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 });

      // Restore saved model if present
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          loadSerializedClassifier(JSON.parse(saved));
          if (!startInSim) showToast('Restored saved model');
        } catch (_) {
          localStorage.removeItem(STORAGE_KEY);
        }
      }

      els.modelStatusDot.classList.add('ready');
      els.statusText.textContent = `On-device AI ready (${tf.getBackend()})`;
    } else {
      els.statusText.textContent = '3D Lab Ready (TF.js offline)';
    }
  } catch (err) {
    console.error('Model load failed:', err);
    els.modelStatusDot.classList.add('error');
    els.statusText.textContent = 'Model offline — 3D Sorter & Pi still available';
    els.loadingMessage.textContent = 'Could not download TensorFlow.js model. Check internet connection and reload.';
    return;
  }

  await cameraPromise;
  state.loopRunning = true;
  inferenceLoop();
}

window.addEventListener('DOMContentLoaded', init);
