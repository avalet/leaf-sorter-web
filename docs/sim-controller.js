/**
 * LeafSort Vision — 3D Sorter & Raspberry Pi Lab UI Controller
 * Orchestrates lazy Three.js initialization, Learning/Sorting operator workflows,
 * live Python code editing + reset, Pi console, BOM, setup guide, wiring diagram, and .py export.
 */

import {
  RECOMMENDED_PYTHON_CODE,
  CODE_PRESETS,
  parseAndCompilePython
} from './sim-python-eval.js';

import {
  HARDWARE_BOM,
  renderSetupGuideHTML,
  renderBomHTML,
  renderWiringDiagramHTML,
  renderAlternativeSetupsHTML,
  generateFullPiServerCode,
  PI_REQUIREMENTS_TXT,
  PI_SYSTEMD_SERVICE
} from './sim-hardware-data.js';

import { ALT_SETUP_META } from './sim-setups-data.js';

let sim = null;
let activeSetupId = 'baseline_conveyor';
let initialized = false;
let initializing = false;
let activeSubtab = 'lab';
let activeCodeFile = 'server'; // 'server' | 'requirements' | 'systemd'
let appliedPythonSource = RECOMMENDED_PYTHON_CODE;
let inspectedPartId = null;

function getActiveBomList() {
  if (activeSetupId === 'baseline_conveyor') return HARDWARE_BOM;
  return ALT_SETUP_META[activeSetupId]?.bom || HARDWARE_BOM;
}

const $ = (id) => document.getElementById(id);

function notify(msg) {
  if (window.LeafSortApp && typeof window.LeafSortApp.showToast === 'function') {
    window.LeafSortApp.showToast(msg);
  }
}

function appendConsoleLog(text, level = 'info') {
  const el = $('piConsoleLog');
  if (!el) return;
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  const line = document.createElement('div');
  line.className = `log-line ${level}`;
  line.innerHTML = `<span class="log-ts">${ts}</span>`;
  line.appendChild(document.createTextNode(text));
  el.appendChild(line);
  while (el.children.length > 90) {
    el.removeChild(el.firstChild);
  }
  el.scrollTop = el.scrollHeight;
}

function switchSubtab(subtabName) {
  activeSubtab = subtabName;
  const tabs = Array.from(document.querySelectorAll('.sim-subtab'));
  tabs.forEach((btn) => {
    const selected = btn.dataset.subtab === subtabName;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    btn.setAttribute('tabindex', selected ? '0' : '-1');
  });

  ['lab', 'alternatives', 'setup', 'bom', 'wiring', 'code'].forEach((name) => {
    const panel = $(`subpanel-${name}`);
    if (panel) panel.classList.toggle('hidden', name !== subtabName);
  });

  if (sim) {
    sim.setActive(subtabName === 'lab');
  }

  if (subtabName === 'code') {
    renderFullCodeViewer();
  }
}

function renderFullCodeViewer() {
  const mount = $('fullCodeMount');
  if (!mount) return;

  const files = {
    server: {
      filename: 'pi_sorter_server.py',
      content: generateFullPiServerCode(appliedPythonSource)
    },
    requirements: {
      filename: 'requirements.txt',
      content: PI_REQUIREMENTS_TXT
    },
    systemd: {
      filename: 'leafsort-sorter.service',
      content: PI_SYSTEMD_SERVICE
    }
  };
  const current = files[activeCodeFile] || files.server;

  mount.innerHTML = `
    <div class="guide-card">
      <div class="full-code-header">
        <div>
          <h2>Complete Raspberry Pi 5 Production Code</h2>
          <p class="muted">Automatically includes your live-tuned parameters &amp; <code>route_leaf()</code> logic from the 3D Simulator tab.</p>
        </div>
        <div class="sim-transport">
          <button type="button" class="sim-action-btn primary" id="btnCopyFullPy">📋 Copy ${current.filename}</button>
          <button type="button" class="sim-action-btn" id="btnDownloadFullPy">⬇ Download ${current.filename}</button>
        </div>
      </div>

      <div class="code-file-tabs" role="group" aria-label="Raspberry Pi source files">
        <button type="button" class="code-file-tab ${activeCodeFile === 'server' ? 'active' : ''}" data-file-tab="server">pi_sorter_server.py</button>
        <button type="button" class="code-file-tab ${activeCodeFile === 'requirements' ? 'active' : ''}" data-file-tab="requirements">requirements.txt</button>
        <button type="button" class="code-file-tab ${activeCodeFile === 'systemd' ? 'active' : ''}" data-file-tab="systemd">leafsort-sorter.service (Auto-Start)</button>
      </div>

      <pre class="full-code-pre"><code id="fullCodeText"></code></pre>
    </div>
  `;

  $('fullCodeText').textContent = current.content;

  mount.querySelectorAll('[data-file-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCodeFile = btn.dataset.fileTab;
      renderFullCodeViewer();
    });
  });

  $('btnCopyFullPy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(current.content);
      notify(`Copied ${current.filename} to clipboard`);
    } catch (_) {
      notify('Copy blocked by browser — select code manually');
    }
  });

  $('btnDownloadFullPy').addEventListener('click', () => {
    const blob = new Blob([current.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = current.filename;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Downloaded ${current.filename}`);
  });
}

function renderStaticHardwareViews() {
  const altMount = $('alternativesMount');
  if (altMount) {
    altMount.innerHTML = renderAlternativeSetupsHTML();
    altMount.querySelectorAll('[data-launch-setup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const setupId = btn.dataset.launchSetup;
        switchSubtab('lab');
        switch3DSetup(setupId);
      });
    });
  }

  const setupMount = $('setupGuideMount');
  if (setupMount) {
    setupMount.innerHTML = renderSetupGuideHTML();
    setupMount.querySelectorAll('[data-copy-cmd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const block = btn.closest('[data-copy-block]');
        if (!block) return;
        const text = block.textContent.replace(/Copy$/, '').trim();
        try {
          await navigator.clipboard.writeText(text);
          notify('Command copied to clipboard');
        } catch (_) {
          notify('Could not copy automatically');
        }
      });
    });
  }

  const bomMount = $('bomMount');
  if (bomMount) {
    bomMount.innerHTML = renderBomHTML();
  }

  const wiringMount = $('wiringMount');
  if (wiringMount) {
    wiringMount.innerHTML = renderWiringDiagramHTML();
    const filterBtns = wiringMount.querySelectorAll('[data-wire-filter]');
    const svgGroups = wiringMount.querySelectorAll('[data-wire-group]');
    const pinRows = wiringMount.querySelectorAll('[data-wire-row]');

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.wireFilter;
        filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
        svgGroups.forEach((g) => {
          g.classList.toggle('dimmed', filter !== 'all' && g.dataset.wireGroup !== filter);
        });
        pinRows.forEach((tr) => {
          tr.style.opacity = filter === 'all' || tr.dataset.wireRow === filter ? '1' : '0.32';
        });
      });
    });
  }

  renderFullCodeViewer();
  renderPartsExplorer();
}

function renderPartsExplorer() {
  const grid = $('partsExplorerGrid');
  const titleEl = $('partsExplorerTitle');
  if (!grid) return;
  const bomList = getActiveBomList();
  const hiSet = sim ? sim.highlightedParts : new Set();

  if (titleEl) {
    const meta = ALT_SETUP_META[activeSetupId];
    titleEl.textContent = `3D Hardware Parts Explorer — ${meta ? meta.shortLabel : 'Setup 1'} (${bomList.length} Parts to Buy)`;
  }

  grid.innerHTML = bomList.map((part, i) => {
    const isHi = hiSet.has(part.id);
    const isSelected = inspectedPartId === part.id;
    return `
      <button type="button" class="part-chip-btn ${isHi ? 'highlighted' : ''} ${isSelected ? 'inspected' : ''}" data-part-id="${part.id}">
        ${
          part.imageUrl
            ? `<img class="part-chip-thumb" src="${part.imageUrl}" alt="${part.shortName}" loading="lazy" />`
            : `<span class="part-chip-dot" style="background:${part.wireColor || '#38bdf8'};"></span>`
        }
        <span class="part-chip-info">
          <strong class="part-chip-name">${i + 1}. ${part.shortName}</strong>
          <small class="part-chip-meta">${part.estCost} · ${part.qty}</small>
        </span>
        <span class="part-chip-state">${isHi ? '★ ON' : 'View'}</span>
      </button>
    `;
  }).join('');

  grid.querySelectorAll('[data-part-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const partId = btn.dataset.partId;
      if (!sim) return;
      const nowHighlighted = sim.togglePartHighlight(partId);
      if (nowHighlighted) {
        showPartInspector(partId);
      } else if (inspectedPartId === partId) {
        closePartInspector();
      }
      renderPartsExplorer();
    });
  });
}

function showPartInspector(partId) {
  const card = $('partInspectorCard');
  const part = getActiveBomList().find((p) => p.id === partId);
  if (!card || !part) return;
  inspectedPartId = partId;
  const isHi = sim ? sim.highlightedParts.has(partId) : false;

  card.classList.remove('hidden');
  card.innerHTML = `
    <div class="part-insp-layout">
      ${
        part.imageUrl
          ? `<div class="part-insp-photo-wrap"><img class="part-insp-photo" src="${part.imageUrl}" alt="${part.model}" /></div>`
          : ''
      }
      <div class="part-insp-body">
        <div class="part-insp-head">
          <div class="part-insp-title-block">
            <div class="part-insp-badges">
              <span class="badge-chip" style="border:1px solid ${part.wireColor}66;color:${part.wireColor};">${part.category}</span>
              <span class="badge-chip">Est. ${part.estCost}</span>
              <span class="badge-chip">Qty: ${part.qty}</span>
            </div>
            <h3>${part.model}</h3>
          </div>
          <button type="button" class="mini-inline-btn" id="btnCloseInspector" aria-label="Close part details">✕</button>
        </div>
        <p class="part-insp-role"><strong>Function:</strong> ${part.role}</p>
        <p class="part-insp-pins"><strong>Wiring / Interface:</strong> <code>${part.pins}</code></p>
        <div class="part-insp-actions">
          <a class="buy-link amazon" href="${part.amazonUrl}" target="_blank" rel="noopener noreferrer">🛒 Buy on Amazon ↗</a>
          <a class="buy-link vendor" href="${part.vendorUrl}" target="_blank" rel="noopener noreferrer">${part.vendorLabel} ↗</a>
          <button type="button" class="mini-inline-btn" id="btnFocusPart">🎯 Focus 3D View</button>
          <button type="button" class="mini-inline-btn" id="btnTogglePartHi">${isHi ? '★ Unhighlight' : '☆ Highlight'}</button>
        </div>
      </div>
    </div>
  `;

  $('btnCloseInspector')?.addEventListener('click', () => closePartInspector());
  $('btnFocusPart')?.addEventListener('click', () => {
    if (sim && part.cameraFocus) {
      sim.focusCameraTo(part.cameraFocus.pos, part.cameraFocus.target);
    }
  });
  $('btnTogglePartHi')?.addEventListener('click', () => {
    if (!sim) return;
    sim.togglePartHighlight(partId);
    showPartInspector(partId);
    renderPartsExplorer();
  });
}

function closePartInspector() {
  inspectedPartId = null;
  const card = $('partInspectorCard');
  if (card) card.classList.add('hidden');
  renderPartsExplorer();
}

function updateSignalTicker(evt) {
  const txt = $('signalText');
  const dot = $('signalDot');
  const box = $('signalTicker');
  if (!txt || !dot || !evt) return;
  txt.textContent = evt.label;
  dot.style.background = evt.color || '#38bdf8';
  dot.style.boxShadow = `0 0 10px ${evt.color || '#38bdf8'}`;
  if (box) {
    box.classList.add('pulse-flash');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('pulse-flash'), 260);
  }
}

function updateUIState(s) {
  // Power button
  const pwrBtn = $('btnSimPower');
  if (pwrBtn) {
    pwrBtn.textContent = s.running ? '⏸ Pause Belt' : '▶ Start Belt';
    pwrBtn.classList.toggle('running', s.running);
  }

  // Process mode buttons & sections
  document.querySelectorAll('.process-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.process === s.processMode);
  });
  const opLearn = $('opLearningControls');
  const opSort = $('opSortingControls');
  if (opLearn) opLearn.classList.toggle('hidden', s.processMode !== 'learning');
  if (opSort) opSort.classList.toggle('hidden', s.processMode !== 'sorting');

  // Mission text
  const missionText = $('missionText');
  const allTrained = s.trainingSamples.lot1 >= 5 && s.trainingSamples.lot2 >= 5 && s.trainingSamples.lot3 >= 5;
  if (missionText) {
    if (s.processMode === 'learning') {
      missionText.innerHTML = allTrained
        ? '<strong>Phase 1 Complete!</strong> All 3 lots have enough scanned training samples. Switch to <strong>2. AI Sorting Process</strong> to sort mixed leaves automatically!'
        : '<strong>Phase 1 — AI Learning Process:</strong> Pour <strong>Lot 1 Crate</strong> into the singulator hopper, keep <strong>Train: LOT 1</strong> active, and scan leaves 1-by-1 into the Return Box. Swap the Return Box, then repeat for <strong>Lot 2</strong> &amp; <strong>Lot 3</strong>.';
    } else {
      missionText.innerHTML = allTrained
        ? '<strong>Phase 2 — AI Sorting Process:</strong> Pour a <strong>Mixed Harvest Crate</strong> into the singulator. Watch leaves space apart, break the IR beam, get classified by <code>leaf-sorter-web</code>, and trigger Servo Gates 1/2/3 into their matching boxes!'
        : '<strong>Phase 2 — AI Model Untrained!</strong> Because not all lots were trained in Phase 1, the AI will guess with low confidence. Click <strong>⚡ Quick-Train AI</strong> (or finish Phase 1) to see accurate sorting!';
    }
  }

  // Training progress pills
  ['lot1', 'lot2', 'lot3'].forEach((lot, i) => {
    const pill = $(`readyLot${i + 1}`);
    const cnt = s.trainingSamples[lot] || 0;
    if (pill) {
      pill.textContent = `L${i + 1}: ${cnt}/8`;
      pill.classList.toggle('ready', cnt >= 5);
    }
  });

  // Active training label buttons
  document.querySelectorAll('[data-train-target]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.trainTarget === s.trainTarget);
  });

  // Telemetry metrics
  const speedEl = $('statBeltSpeed');
  const gapEl = $('statGap');
  const purityEl = $('statPurity');
  const countsEl = $('statCounts');
  const hopperEl = $('hopperCountBadge');

  if (speedEl) speedEl.textContent = `${s.beltSpeedCmS} cm/s`;
  if (gapEl) {
    gapEl.textContent = `${s.gapCm} cm`;
    gapEl.className = `metric-val ${s.gapCm < 16 ? 'bad' : s.gapCm < 24 ? 'warn' : 'good'}`;
  }
  if (purityEl) {
    purityEl.textContent = s.purity === null ? '--%' : `${s.purity}%`;
    purityEl.className = `metric-val ${s.purity === null ? '' : s.purity >= 90 ? 'good' : s.purity >= 70 ? 'warn' : 'bad'}`;
  }
  if (countsEl) {
    const sorted = s.stats.sortedCorrect + s.stats.sortedWrong;
    countsEl.textContent = `${sorted} / ${s.stats.rejected} / ${s.stats.spilled}`;
  }
  if (hopperEl) {
    hopperEl.textContent = `Hopper: ${s.hopperCount} ${s.hopperCount === 1 ? 'leaf' : 'leaves'}`;
  }

  // Learning mode return box status
  const retCount = $('learnReturnCount');
  const retToggle = $('btnLearnReturnToggle');
  if (retCount) retCount.textContent = String(s.boxes.reject.count);
  if (retToggle) {
    retToggle.classList.toggle('active', s.boxes.reject.present);
    retToggle.classList.toggle('missing', !s.boxes.reject.present);
    retToggle.innerHTML = s.boxes.reject.present
      ? `📥 Return Box: Placed (<span id="learnReturnCount">${s.boxes.reject.count}</span> leaves)`
      : `⚠️ Return Box REMOVED (Click to Place)`;
  }

  // Sorting mode box manager cards
  ['lot1', 'lot2', 'lot3', 'reject'].forEach((slotKey) => {
    const info = s.boxes[slotKey];
    const badge = $(`boxState-${slotKey}`);
    const card = document.querySelector(`.box-mgr-card[data-slot="${slotKey}"]`);
    const toggleBtn = document.querySelector(`[data-box-toggle="${slotKey}"]`);
    if (badge) {
      badge.textContent = !info.present
        ? 'MISSING!'
        : info.count >= info.capacity
          ? `FULL ${info.count}/${info.capacity}`
          : `${info.count} / ${info.capacity}`;
    }
    if (card) {
      card.classList.toggle('is-missing', !info.present);
      card.classList.toggle('is-full', info.present && info.count >= info.capacity);
    }
    if (toggleBtn) {
      toggleBtn.textContent = info.present ? 'Remove' : 'Place Box';
    }
  });
}

function applyEditorCode(showFeedback = true) {
  const editor = $('livePythonEditor');
  const statusPill = $('codeStatusPill');
  const errBox = $('codeErrorBox');
  if (!editor) return false;

  try {
    const compiled = parseAndCompilePython(editor.value);
    appliedPythonSource = editor.value;
    if (errBox) {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }
    if (statusPill) {
      statusPill.textContent = '✓ Live Active';
      statusPill.className = 'code-status-pill ok';
    }
    if (sim) {
      sim.applyConfig(compiled);
    }
    if (activeSubtab === 'code') {
      renderFullCodeViewer();
    }
    if (showFeedback) {
      notify('Live Raspberry Pi Python code applied to 3D sim!');
    }
    return true;
  } catch (err) {
    if (errBox) {
      errBox.textContent = `Python Error: ${err.message}`;
      errBox.classList.remove('hidden');
    }
    if (statusPill) {
      statusPill.textContent = '✕ Syntax Error';
      statusPill.className = 'code-status-pill err';
    }
    appendConsoleLog(`[PY ERR] ${err.message}`, 'err');
    return false;
  }
}

function wireLabControls() {
  // 5-Setup 3D Switcher pills
  document.querySelectorAll('[data-sim-setup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switch3DSetup(btn.dataset.simSetup);
    });
  });

  // Sub-tabs with click + keyboard Left/Right/Home/End navigation
  const subtabs = Array.from(document.querySelectorAll('.sim-subtab'));
  subtabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => switchSubtab(btn.dataset.subtab));
    btn.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % subtabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + subtabs.length) % subtabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = subtabs.length - 1;
      if (next !== null) {
        e.preventDefault();
        subtabs[next].focus();
        switchSubtab(subtabs[next].dataset.subtab);
      }
    });
  });

  // Process mode buttons (1. Learning vs 2. Sorting)
  $('btnProcessLearn')?.addEventListener('click', () => sim?.setProcessMode('learning'));
  $('btnProcessSort')?.addEventListener('click', () => sim?.setProcessMode('sorting'));

  // Transport buttons
  $('btnSimPower')?.addEventListener('click', () => sim?.setRunning(!sim.running));
  $('btnSimStepLeaf')?.addEventListener('click', () => sim?.dropSingleLeaf());
  $('btnSimReset')?.addEventListener('click', () => sim?.resetSimulation());
  $('btnQuickTrain')?.addEventListener('click', () => {
    sim?.quickTrainAI();
    notify('AI Model quick-trained for Lot 1, Lot 2 & Lot 3!');
  });

  // Camera presets
  const camBtns = document.querySelectorAll('.cam-btn[data-cam]');
  camBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      camBtns.forEach((b) => b.classList.toggle('active', b === btn));
      sim?.setCameraPreset(btn.dataset.cam);
    });
  });

  // 3D Wires & Isolate Dim toggles
  $('btnToggleWires')?.addEventListener('click', (e) => {
    if (!sim) return;
    const next = !sim.wiresVisible;
    sim.setWiresVisible(next);
    e.currentTarget.classList.toggle('toggle-on', next);
    notify(next ? '3D Wires & Signal Pulses ON' : '3D Wires hidden');
  });

  $('btnToggleXray')?.addEventListener('click', (e) => {
    if (!sim) return;
    const next = !sim.xrayDim;
    sim.setXRayDim(next);
    e.currentTarget.classList.toggle('toggle-on', next);
    notify(next ? 'Isolate Mode ON (non-highlighted parts dimmed)' : 'Isolate Mode OFF');
  });

  // Parts Explorer bulk highlight buttons
  $('btnHighlightAll')?.addEventListener('click', () => {
    if (!sim) return;
    sim.highlightAllParts();
    renderPartsExplorer();
    notify('Highlighted all 12 BOM parts in 3D');
  });

  $('btnClearHighlights')?.addEventListener('click', () => {
    if (!sim) return;
    sim.clearPartHighlights();
    closePartInspector();
    renderPartsExplorer();
    notify('Cleared all 3D part highlights');
  });

  // Pour crate buttons (Learning Lot 1/2/3 & Sorting Mixed)
  document.querySelectorAll('[data-load-crate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const crate = btn.dataset.loadCrate;
      if (sim?.processMode === 'learning' && ['lot1', 'lot2', 'lot3'].includes(crate)) {
        // Conveniently match the AI training label when loading a known lot crate
        sim.setTrainTarget(crate);
      }
      sim?.loadCrate(crate);
    });
  });

  // Drop 1 specific leaf in Sorting mode
  document.querySelectorAll('[data-drop-single]').forEach((btn) => {
    btn.addEventListener('click', () => sim?.dropSingleLeaf(btn.dataset.dropSingle));
  });

  // Training target pills
  document.querySelectorAll('[data-train-target]').forEach((btn) => {
    btn.addEventListener('click', () => sim?.setTrainTarget(btn.dataset.trainTarget));
  });

  // Learning mode return box actions
  $('btnLearnReturnToggle')?.addEventListener('click', () => sim?.toggleBoxPresence('reject'));
  $('btnLearnReturnSwap')?.addEventListener('click', () => sim?.emptyBox('reject'));

  // Sorting mode box manager actions
  document.querySelectorAll('[data-box-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => sim?.toggleBoxPresence(btn.dataset.boxToggle));
  });
  document.querySelectorAll('[data-box-empty]').forEach((btn) => {
    btn.addEventListener('click', () => sim?.emptyBox(btn.dataset.boxEmpty));
  });

  // Live Python Editor + Presets + Reset to Recommended Code
  const editor = $('livePythonEditor');
  const statusPill = $('codeStatusPill');
  if (editor) {
    editor.value = RECOMMENDED_PYTHON_CODE;
    editor.addEventListener('input', () => {
      if (statusPill) {
        statusPill.textContent = '● Edited (Click Apply)';
        statusPill.className = 'code-status-pill dirty';
      }
    });
    editor.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        applyEditorCode(true);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value = `${editor.value.slice(0, start)}    ${editor.value.slice(end)}`;
        editor.selectionStart = editor.selectionEnd = start + 4;
      }
    });
  }

  $('btnApplyCode')?.addEventListener('click', () => applyEditorCode(true));

  $('btnResetCode')?.addEventListener('click', () => {
    if (editor) editor.value = RECOMMENDED_PYTHON_CODE;
    document.querySelectorAll('[data-code-preset]').forEach((b) => {
      b.classList.toggle('active', b.dataset.codePreset === 'recommended');
    });
    applyEditorCode(false);
    notify('Reset to recommended Raspberry Pi code');
    appendConsoleLog('[CFG] Restored recommended calibrated Pi controller code', 'ok');
  });

  document.querySelectorAll('[data-code-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.codePreset;
      const snippet = CODE_PRESETS[key];
      if (!snippet || !editor) return;
      document.querySelectorAll('[data-code-preset]').forEach((b) => b.classList.toggle('active', b === btn));
      editor.value = snippet;
      applyEditorCode(false);
      const label = btn.querySelector('strong')?.textContent?.trim() || btn.textContent.trim();
      notify(`Loaded controller: ${label}`);
    });
  });

  $('btnClearConsole')?.addEventListener('click', () => {
    const el = $('piConsoleLog');
    if (el) el.innerHTML = '';
  });
}

function makeSimCallbacks() {
  const defaultHint = 'Drag to orbit · Click any 3D hardware part for photo, price & buy link · Click boxes to swap';
  return {
    onStateChange: updateUIState,
    onLog: appendConsoleLog,
    onSignalEvent: updateSignalTicker,
    onPartClick3D: (partId) => {
      if (!sim) return;
      const nowHi = sim.togglePartHighlight(partId);
      if (nowHi) showPartInspector(partId);
      else if (inspectedPartId === partId) closePartInspector();
      renderPartsExplorer();
    },
    onPipUpdate: (label, meta, cssClass) => {
      const vEl = $('pipVerdict');
      const mEl = $('pipMeta');
      const dot = $('pipDot');
      if (vEl) {
        vEl.textContent = label;
        vEl.className = `pip-verdict ${cssClass || ''}`;
      }
      if (mEl) mEl.textContent = meta;
      if (dot) {
        dot.classList.add('flash');
        clearTimeout(dot._t);
        dot._t = setTimeout(() => dot.classList.remove('flash'), 160);
      }
    },
    onHoverHint: (hintText) => {
      const hEl = $('viewportHint');
      if (hEl) hEl.textContent = hintText || defaultHint;
    },
    onBoxClick3D: (slotKey) => {
      if (!sim) return;
      const box = sim.boxes[slotKey];
      if (!box) return;
      if (!box.present) {
        sim.toggleBoxPresence(slotKey);
        notify(`Placed ${slotKey.toUpperCase()} box`);
      } else if (box.leaves.length > 0) {
        sim.emptyBox(slotKey);
        notify(`Emptied ${slotKey.toUpperCase()} box`);
      } else {
        sim.toggleBoxPresence(slotKey);
        notify(`Removed ${slotKey.toUpperCase()} box (test spill!)`);
      }
    },
    onHopperClick3D: () => {
      if (!sim) return;
      const crate = sim.processMode === 'learning' ? sim.trainTarget : 'mixed';
      sim.loadCrate(crate);
      notify(`Loaded ${crate.toUpperCase()} leaves into ${ALT_SETUP_META[activeSetupId]?.shortLabel || 'Sorter'}`);
    }
  };
}

async function switch3DSetup(setupId) {
  if (!ALT_SETUP_META[setupId]) return;
  if (sim && activeSetupId === setupId) return;

  activeSetupId = setupId;
  document.querySelectorAll('[data-sim-setup]').forEach((b) => {
    b.classList.toggle('active', b.dataset.simSetup === setupId);
  });
  document.querySelectorAll('.cam-btn[data-cam]').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === 'overview');
  });
  closePartInspector();

  const mount = $('simCanvasMount');
  const pipCanvas = $('pipCanvas');
  if (sim && typeof sim.dispose === 'function') {
    sim.dispose();
    sim = null;
  }
  if (mount) {
    mount.innerHTML = `<div class="sim-loading-state"><div class="spinner"></div><p>Loading ${ALT_SETUP_META[setupId].title}…</p></div>`;
  }

  try {
    if (setupId === 'baseline_conveyor') {
      const { LeafSorter3D } = await import('./sim-3d.js');
      sim = new LeafSorter3D(mount, pipCanvas, makeSimCallbacks());
    } else {
      const { AltSetup3DEngine } = await import('./sim-alt-3d.js');
      sim = new AltSetup3DEngine(setupId, mount, pipCanvas, makeSimCallbacks());
    }
    await sim.init();
    applyEditorCode(false);
    renderPartsExplorer();
    appendConsoleLog(`[3D] Switched 3D rig -> ${ALT_SETUP_META[setupId].title}`, 'ws');
    notify(`3D Simulator switched: ${ALT_SETUP_META[setupId].shortLabel}`);
  } catch (err) {
    console.error('Failed to switch 3D setup:', err);
    if (mount) {
      mount.innerHTML = `<div class="sim-loading-state"><p>Could not load 3D setup: ${err.message}</p></div>`;
    }
  }
}

async function ensureSimInitialized() {
  if (initialized || initializing) return;
  initializing = true;

  renderStaticHardwareViews();
  wireLabControls();

  const mount = $('simCanvasMount');
  const pipCanvas = $('pipCanvas');

  try {
    const { LeafSorter3D } = await import('./sim-3d.js');
    sim = new LeafSorter3D(mount, pipCanvas, makeSimCallbacks());

    await sim.init();
    applyEditorCode(false);
    renderPartsExplorer();
    appendConsoleLog('[SYS] Raspberry Pi 5 WebSocket Bridge READY on ws://localhost:8765', 'ws');
    appendConsoleLog('[TIP] Phase 1: Click "Pour Lot 1 Crate" to scan golden leaves into LeafSort Vision AI.', 'ok');
    initialized = true;
  } catch (err) {
    console.error('3D Simulator init error:', err);
    if (mount) {
      mount.innerHTML = `<div class="sim-loading-state"><p>Could not initialize WebGL 3D view: ${err.message}</p></div>`;
    }
  } finally {
    initializing = false;
  }
}

window.addEventListener('leafsort:modechange', (e) => {
  const mode = e.detail?.mode;
  if (mode === 'sim') {
    ensureSimInitialized().then(() => {
      if (sim) sim.setActive(activeSubtab === 'lab');
    });
  } else if (sim) {
    sim.setActive(false);
  }
});

// If the user opened directly on #sim before module loaded
if (document.getElementById('simPanel') && !document.getElementById('simPanel').classList.contains('hidden')) {
  ensureSimInitialized();
}
