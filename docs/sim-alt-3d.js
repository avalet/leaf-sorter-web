/**
 * LeafSort Vision — Multi-Architecture 3D Simulation Engine
 * Renders & simulates the 4 Alternative Sorting Setups in full interactive Three.js:
 *  - gravity_chute    : 30° Polycarbonate Slide + 2 MG996R Trapdoors (zero motors)
 *  - pneumatic_airjet : Wide 60cm Belt + Air Compressor + 3× 24V Solenoids + Flat Air-Knife Nozzles
 *  - vacuum_gantry    : Backlit Flat LED Table + Wide Static Cam + XY Belt Gantry + Silicone Suction Cup
 *  - modular_multilane: 90cm 3-Lane Wide Belt + 1 Wide Global Shutter Cam + IP65 Pi 5/Hailo-8L + 3× 3-Nozzle Banks
 *
 * Implements the exact same public API as LeafSorter3D so sim-controller.js can hot-swap setups cleanly.
 */

import { ALT_SETUP_META } from './sim-setups-data.js';

const LOT_COLORS = {
  lot1: { hex: 0x10b981, css: '#10b981', leafBase: '#dfb334', leafDark: '#b8891d', name: 'LOT 1' },
  lot2: { hex: 0xf59e0b, css: '#f59e0b', leafBase: '#b97a28', leafDark: '#855117', name: 'LOT 2' },
  lot3: { hex: 0xef4444, css: '#ef4444', leafBase: '#6b3b1e', leafDark: '#3f200e', name: 'LOT 3' },
  reject: { hex: 0x64748b, css: '#64748b', leafBase: '#887255', leafDark: '#4f3f2c', name: 'REJECT' }
};

export class AltSetup3DEngine {
  constructor(setupId, mountEl, pipCanvas, callbacks = {}) {
    this.setupId = setupId;
    this.meta = ALT_SETUP_META[setupId];
    this.mountEl = mountEl;
    this.pipCanvas = pipCanvas;
    this.pipCtx = pipCanvas ? pipCanvas.getContext('2d') : null;
    this.cb = callbacks;

    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.raycaster = null;
    this.pointer = null;

    this.disposed = false;
    this.active = true;
    this.running = false;
    this.processMode = 'sorting';
    this.trainTarget = 'lot1';

    this.config = {
      BELT_SPEED_CM_S: setupId === 'pneumatic_airjet' || setupId === 'modular_multilane' ? 42.0 : 26.0,
      FEED_SPEED_RATIO: 0.42,
      SINGULATOR_GAP_MS: setupId === 'modular_multilane' ? 680 : 1200,
      CAPTURE_DELAY_MS: 160,
      STOP_SETTLE_MS: 120,
      SNAP_HOLD_MS: 140,
      SYNC_GATES_TO_BELT_CLOCK: true,
      MIN_CONFIDENCE: 0.72,
      GATE_POSITIONS_CM: { lot1: 32.0, lot2: 58.0, lot3: 84.0 },
      GATE_TIMING_OFFSET_MS: 0,
      GATE_HOLD_MS: 480,
      GATE_OPEN_ANGLE: 52,
      GATE_REST_ANGLE: 0,
      LOT_TO_CHANNEL: { lot1: 0, lot2: 1, lot3: 2 },
      MODE_PAUSE_ON_CAPTURE: false,
      routeLeafFn: (lot, conf) => (conf < 0.72 ? null : lot)
    };

    // Start pre-trained for alternative setups so user sees sorting right away (can still use Learning mode!)
    this.trainingSamples = { lot1: 10, lot2: 10, lot3: 10 };

    this.hopperQueue = [];
    this.boxes = {
      lot1: { present: true, capacity: 14, leaves: [], correct: 0, wrong: 0 },
      lot2: { present: true, capacity: 14, leaves: [], correct: 0, wrong: 0 },
      lot3: { present: true, capacity: 14, leaves: [], correct: 0, wrong: 0 },
      reject: { present: true, capacity: 18, leaves: [], correct: 0, wrong: 0 }
    };

    this.leaves = [];
    this.spilledLeaves = [];
    this.pulses = [];
    this.scheduledActions = [];
    this.airCones = [];
    this.simTime = 0;
    this.beltClock = 0;
    this.lastFeedBeltTime = -10;
    this.snapHoldCount = 0;
    this.irBeamBroken = false;
    this.cameraFlashUntil = 0;
    this.nextLeafId = 1;

    this.stats = {
      scanned: 0,
      sortedCorrect: 0,
      sortedWrong: 0,
      rejected: 0,
      spilled: 0
    };

    // Interactive BOM parts & 3D wires
    this.partMeshes = {};
    this.partLabels = {};
    (this.meta?.bom || []).forEach((p) => {
      this.partLabels[p.id] = p.shortName;
    });
    this.highlightedParts = new Set();
    this.highlightHelpers = new Map();
    this.xrayDim = false;
    this.wiresGroup = null;
    this.wiresVisible = true;
    this.wireRegistry = {};

    this.boxSlots3D = {};
    this.clickableTargets = [];
    this.leafMaterials = {};
    this.leafGeometry = null;
    this.beltTexture = null;
    this.flashLight = null;
    this.irBeamMeshes = [];
    this.camAnim = null;

    // Setup-specific animated mechanics
    this.trapdoors = []; // gravity_chute
    this.nozzleFlashes = []; // pneumatic_airjet / modular_multilane
    this.gantry = null; // vacuum_gantry
    this.tableLeaves = []; // vacuum_gantry
    this.laneCursor = 0; // modular_multilane

    this._lastRafTs = 0;
    this._rafId = null;
    this._resizeObs = null;
    this._isDragging = false;
    this._downPos = { x: 0, y: 0 };
  }

  async init() {
    const [THREE, orbitMod] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js')
    ]);
    this.THREE = THREE;
    const { OrbitControls } = orbitMod;

    const width = Math.max(300, this.mountEl.clientWidth || 720);
    const height = Math.max(260, this.mountEl.clientHeight || 440);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1119);
    this.scene.fog = new THREE.Fog(0x0b1119, 26, 54);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 110);
    const ov = this.meta.camPresets.overview;
    this.camera.position.set(...ov.pos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(...ov.target);
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._buildCommonLightingAndFloor();
    this._buildLeafAssets();

    if (this.setupId === 'gravity_chute') {
      this._buildGravityChuteScene();
    } else if (this.setupId === 'pneumatic_airjet') {
      this._buildPneumaticAirJetScene();
    } else if (this.setupId === 'vacuum_gantry') {
      this._buildVacuumGantryScene();
    } else if (this.setupId === 'modular_multilane') {
      this._buildModularMultiLaneScene();
    }

    this._wirePointerInteraction();
    this._wireResize();
    this.drawPipStandby();
    this._emitState();

    this._lastRafTs = performance.now();
    this._animate(this._lastRafTs);
  }

  dispose() {
    this.disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._resizeObs) this._resizeObs.disconnect();
    if (this.controls) this.controls.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }

  /* ========================================================================
     SHARED HELPERS (LIGHTING, LEAVES, LABELS, BOXES, PART REGISTRY, WIRES)
     ======================================================================== */
  _buildCommonLightingAndFloor() {
    const T = this.THREE;
    this.scene.add(new T.HemisphereLight(0xdbeafe, 0x1e293b, 0.78));

    const key = new T.DirectionalLight(0xfff7ed, 1.45);
    key.position.set(8, 15, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    this.scene.add(key);

    const rim = new T.DirectionalLight(0x38bdf8, 0.52);
    rim.position.set(-10, 9, -10);
    this.scene.add(rim);

    this.flashLight = new T.PointLight(0xffffff, 0, 7.5, 1.3);
    this.flashLight.position.set(-2.6, 4.2, 0);
    this.scene.add(this.flashLight);

    const floor = new T.Mesh(
      new T.PlaneGeometry(52, 38),
      new T.MeshStandardMaterial({ color: 0x111824, roughness: 0.9, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new T.GridHelper(36, 36, 0x253244, 0x182230);
    grid.position.y = 0.01;
    this.scene.add(grid);
  }

  _createLeafTexture(grade) {
    const T = this.THREE;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 128, 64);
    if (grade === 'lot1') {
      grad.addColorStop(0, '#e8c448');
      grad.addColorStop(1, '#c38f1e');
    } else if (grade === 'lot2') {
      grad.addColorStop(0, '#c88d34');
      grad.addColorStop(1, '#8d5619');
    } else {
      grad.addColorStop(0, '#724122');
      grad.addColorStop(1, '#3e1e0d');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);

    if (grade !== 'lot1') {
      const spots = grade === 'lot2' ? 14 : 28;
      for (let i = 0; i < spots; i++) {
        ctx.fillStyle = grade === 'lot2' ? 'rgba(84,52,16,0.34)' : 'rgba(28,12,5,0.52)';
        ctx.beginPath();
        ctx.arc((i * 37) % 120 + 4, (i * 23) % 54 + 5, 4 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = grade === 'lot1' ? 'rgba(255,240,180,0.65)' : 'rgba(220,180,120,0.42)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, 32);
    ctx.lineTo(122, 32);
    ctx.stroke();

    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  _buildLeafAssets() {
    const T = this.THREE;
    const shape = new T.Shape();
    shape.moveTo(-0.56, 0);
    shape.bezierCurveTo(-0.42, 0.27, 0.08, 0.34, 0.48, 0.12);
    shape.quadraticCurveTo(0.62, 0.03, 0.65, 0);
    shape.quadraticCurveTo(0.62, -0.03, 0.48, -0.12);
    shape.bezierCurveTo(0.08, -0.34, -0.42, -0.27, -0.56, 0);

    const extrude = new T.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 10 });
    extrude.rotateX(-Math.PI / 2);
    extrude.computeVertexNormals();
    this.leafGeometry = extrude;

    ['lot1', 'lot2', 'lot3'].forEach((grade) => {
      this.leafMaterials[grade] = new T.MeshStandardMaterial({
        map: this._createLeafTexture(grade),
        roughness: grade === 'lot1' ? 0.62 : grade === 'lot2' ? 0.72 : 0.85,
        metalness: 0.04,
        side: T.DoubleSide
      });
    });
  }

  _makeBeltTexture(label, lanes = 1) {
    const T = this.THREE;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#151b23';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 12, 128);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    if (lanes === 3) {
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 4;
      [85, 171].forEach((y) => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      });
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(7, 1);
    return tex;
  }

  _makeLabelSprite(text, bgColor = '#141a22', borderColor = '#38bdf8', textColor = '#f8fafc') {
    const T = this.THREE;
    const font = 'bold 23px -apple-system, BlinkMacSystemFont, sans-serif';
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    ctx.font = font;
    const w = Math.max(220, Math.ceil(ctx.measureText(text).width) + 42);
    const h = 62;
    c.width = w;
    c.height = h;
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
    const worldH = 0.42;
    spr.scale.set((w / h) * worldH, worldH, 1);
    spr.renderOrder = 2;
    return spr;
  }

  _registerPartMesh(partId, mesh, clickable = true) {
    if (!mesh || !partId) return mesh;
    if (!this.partMeshes[partId]) this.partMeshes[partId] = [];
    if (mesh.material && !Array.isArray(mesh.material)) {
      mesh.material = mesh.material.clone();
    }
    const mat = mesh.material;
    this.partMeshes[partId].push({
      mesh,
      origEmissive: mat && mat.emissive ? mat.emissive.clone() : null,
      origEmissiveIntensity: mat && typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 0,
      origOpacity: mat && typeof mat.opacity === 'number' ? mat.opacity : 1,
      origTransparent: mat ? Boolean(mat.transparent) : false
    });
    if (clickable) {
      mesh.userData = {
        ...mesh.userData,
        interactType: 'hardware-part',
        partId,
        label: `Click to inspect: ${this.partLabels[partId] || partId}`
      };
      this.clickableTargets.push(mesh);
    }
    return mesh;
  }

  _addWire(id, pts, colorHex, radius = 0.025) {
    const T = this.THREE;
    if (!this.wiresGroup) {
      this.wiresGroup = new T.Group();
      this.scene.add(this.wiresGroup);
    }
    const curve = new T.CatmullRomCurve3(pts.map(([x, y, z]) => new T.Vector3(x, y, z)));
    const geo = new T.TubeGeometry(curve, Math.max(18, pts.length * 7), radius, 7, false);
    const mat = new T.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.24,
      roughness: 0.42
    });
    const mesh = new T.Mesh(geo, mat);
    this.wiresGroup.add(mesh);
    this.wireRegistry[id] = { curve, mesh, baseColor: colorHex, glowUntil: 0 };
  }

  _spawnWirePulse(wireId, colorHex, signalLabel = null, duration = 0.28, reverse = false) {
    const T = this.THREE;
    const wire = this.wireRegistry[wireId];
    if (!wire || !this.scene) return;
    if (signalLabel && this.cb.onSignalEvent) {
      const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
      this.cb.onSignalEvent({ wireId, label: signalLabel, color: hexStr });
    }
    if (!this.wiresVisible) return;

    wire.glowUntil = Math.max(wire.glowUntil, this.simTime + duration + 0.14);
    const group = new T.Group();
    group.add(new T.Mesh(new T.SphereGeometry(0.085, 10, 10), new T.MeshBasicMaterial({ color: 0xffffff })));
    group.add(
      new T.Mesh(
        new T.SphereGeometry(0.15, 10, 10),
        new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65 })
      )
    );
    group.position.copy(wire.curve.getPointAt(reverse ? 1 : 0));
    this.scene.add(group);
    this.pulses.push({ mesh: group, curve: wire.curve, reverse, t: 0, duration });
  }

  _buildBoxSlot(cfg) {
    const T = this.THREE;
    const slotGroup = new T.Group();
    slotGroup.position.set(cfg.x, 0.06, cfg.z);

    const w = cfg.w || 1.75;
    const d = cfg.d || 1.55;

    const pad = new T.Mesh(
      new T.BoxGeometry(w + 0.16, 0.04, d + 0.16),
      new T.MeshStandardMaterial({ color: cfg.color, emissive: cfg.color, emissiveIntensity: 0.18, roughness: 0.7 })
    );
    pad.position.y = 0.02;
    pad.userData = { interactType: 'box-slot', slotKey: cfg.key, label: `Click to Place/Empty ${cfg.label}` };
    slotGroup.add(pad);
    this.clickableTargets.push(pad);

    const crateGroup = new T.Group();
    const wallMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.15 });
    const trimMat = new T.MeshStandardMaterial({ color: cfg.color, roughness: 0.45 });

    const bottom = new T.Mesh(new T.BoxGeometry(w, 0.08, d), wallMat);
    bottom.position.y = 0.08;
    crateGroup.add(bottom);

    const fbGeo = new T.BoxGeometry(w, 0.82, 0.08);
    const lrGeo = new T.BoxGeometry(0.08, 0.82, d);
    [
      [fbGeo, 0, 0.48, d / 2 - 0.04],
      [fbGeo, 0, 0.48, -(d / 2 - 0.04)],
      [lrGeo, -(w / 2 - 0.04), 0.48, 0],
      [lrGeo, w / 2 - 0.04, 0.48, 0]
    ].forEach(([g, wx, wy, wz]) => {
      const m = new T.Mesh(g, wallMat);
      m.position.set(wx, wy, wz);
      m.castShadow = true;
      crateGroup.add(m);
    });

    const rimF = new T.Mesh(new T.BoxGeometry(w + 0.06, 0.09, 0.11), trimMat);
    rimF.position.set(0, 0.9, d / 2 - 0.04);
    crateGroup.add(rimF);
    const rimB = new T.Mesh(new T.BoxGeometry(w + 0.06, 0.09, 0.11), trimMat);
    rimB.position.set(0, 0.9, -(d / 2 - 0.04));
    crateGroup.add(rimB);

    const hit = new T.Mesh(new T.BoxGeometry(w + 0.08, 1.0, d + 0.08), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.5;
    hit.userData = { interactType: 'box-slot', slotKey: cfg.key, label: `Click to swap/empty ${cfg.label}` };
    crateGroup.add(hit);
    this.clickableTargets.push(hit);

    const fillGroup = new T.Group();
    crateGroup.add(fillGroup);
    slotGroup.add(crateGroup);

    const lbl = this._makeLabelSprite(cfg.label, '#0f172a', cfg.css, '#f8fafc');
    lbl.position.set(0, 1.45, d / 2 + 0.15);
    slotGroup.add(lbl);

    this.scene.add(slotGroup);
    this.boxSlots3D[cfg.key] = { group: slotGroup, crateGroup, pad, fillGroup, x: cfg.x, z: cfg.z };
  }

  /* ========================================================================
     SETUP 2: GRAVITY SLIDE CHUTE + 2 SERVO TRAPDOORS (FEWEST PARTS)
     ======================================================================== */
  _gravitySlideY(x) {
    // Linear inclined plane from x=-5.6 (y=4.85) to x=+5.4 (y=1.65)
    const t = (x - -5.6) / (5.4 - -5.6);
    return 4.85 + t * (1.65 - 4.85);
  }

  _buildGravityChuteScene() {
    const T = this.THREE;
    const slopeAngle = Math.atan2(1.65 - 4.85, 5.4 - -5.6); // ~ -0.283 rad
    const slideMat = new T.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
      metalness: 0.1
    });
    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });

    // Build slide in 3 continuous segments leaving clean cutout openings for Trapdoor 1 (x=0.2) & Trapdoor 2 (x=3.0)
    const segs = [
      { x0: -5.6, x1: -0.6 },
      { x0: 1.0, x1: 2.2 },
      { x0: 3.8, x1: 5.4 }
    ];
    segs.forEach(({ x0, x1 }) => {
      const len = Math.hypot(x1 - x0, this._gravitySlideY(x1) - this._gravitySlideY(x0));
      const midX = (x0 + x1) / 2;
      const midY = (this._gravitySlideY(x0) + this._gravitySlideY(x1)) / 2;
      const bed = new T.Mesh(new T.BoxGeometry(len, 0.08, 2.2), slideMat);
      bed.position.set(midX, midY, 0);
      bed.rotation.z = slopeAngle;
      this._registerPartMesh('chute_slide', bed);
      this.scene.add(bed);
    });

    // Continuous aluminum side walls & support legs
    const totalLen = Math.hypot(11.0, -3.2);
    [-1.14, 1.14].forEach((z) => {
      const rail = new T.Mesh(new T.BoxGeometry(totalLen, 0.36, 0.09), aluMat);
      rail.position.set(-0.1, 3.38, z);
      rail.rotation.z = slopeAngle;
      this._registerPartMesh('chute_slide', rail);
      this.scene.add(rail);
    });
    [-5.2, -1.2, 2.2, 5.1].forEach((x) => {
      const topY = this._gravitySlideY(x);
      [-1.12, 1.12].forEach((z) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.12, topY, 0.12), aluMat);
        leg.position.set(x, topY / 2, z);
        this._registerPartMesh('chute_slide', leg, false);
        this.scene.add(leg);
      });
    });

    // Clickable Hand-Feed Drop Funnel at top of slide
    const funnelHit = new T.Mesh(new T.BoxGeometry(1.8, 1.1, 2.3), new T.MeshBasicMaterial({ visible: false }));
    funnelHit.position.set(-5.2, 5.2, 0);
    funnelHit.userData = { interactType: 'hopper', label: 'Click to drop tobacco leaves down Gravity Slide' };
    this.scene.add(funnelHit);
    this.clickableTargets.push(funnelHit);
    const feedLbl = this._makeLabelSprite('HAND FEED · 30° SLIDE', '#111827', '#38bdf8', '#e0f2fe');
    feedLbl.position.set(-5.2, 6.0, 0);
    this.scene.add(feedLbl);

    // IR Break-Beam at x = -3.7
    const irY = this._gravitySlideY(-3.7) + 0.22;
    [-1.18, 1.18].forEach((z) => {
      const post = new T.Mesh(new T.BoxGeometry(0.16, 0.42, 0.16), new T.MeshStandardMaterial({ color: 0x1e293b }));
      post.position.set(-3.7, irY, z);
      this._registerPartMesh('ir_sensor', post);
      this.scene.add(post);
    });
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.02, 0.02, 2.28, 8),
      new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.set(-3.7, irY, 0);
    this._registerPartMesh('ir_sensor', beam);
    this.scene.add(beam);
    this.irBeamMeshes.push(beam);

    // Overhead Camera V3 + 5V COB LED Bar Hood at x = -2.8
    const camBaseY = this._gravitySlideY(-2.8);
    this.flashLight.position.set(-2.8, camBaseY + 1.3, 0);
    const hoodRoof = new T.Mesh(new T.BoxGeometry(1.7, 0.1, 2.4), new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 }));
    hoodRoof.position.set(-2.8, camBaseY + 1.85, 0);
    hoodRoof.rotation.z = slopeAngle;
    this._registerPartMesh('led_bar', hoodRoof);
    this.scene.add(hoodRoof);

    [-0.72, 0.72].forEach((z) => {
      const led = new T.Mesh(
        new T.BoxGeometry(1.35, 0.07, 0.14),
        new T.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfef08a, emissiveIntensity: 0.95 })
      );
      led.position.set(-2.8, camBaseY + 1.75, z);
      led.rotation.z = slopeAngle;
      this._registerPartMesh('led_bar', led);
      this.scene.add(led);
    });

    const camPcb = new T.Mesh(new T.BoxGeometry(0.46, 0.07, 0.46), new T.MeshStandardMaterial({ color: 0x15803d }));
    camPcb.position.set(-2.8, camBaseY + 1.72, 0);
    camPcb.rotation.z = slopeAngle;
    this._registerPartMesh('camera', camPcb);
    this.scene.add(camPcb);

    const camLens = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 0.2, 16), new T.MeshStandardMaterial({ color: 0x0f172a }));
    camLens.position.set(-2.8, camBaseY + 1.58, 0);
    camLens.rotation.z = slopeAngle;
    this._registerPartMesh('camera', camLens);
    this.scene.add(camLens);

    const camLbl = this._makeLabelSprite('PI CAM V3 + 5V LED', '#0f172a', '#10b981', '#d1fae5');
    camLbl.position.set(-2.8, camBaseY + 2.4, 0);
    this.scene.add(camLbl);

    // 2 Hinged Floor Trapdoors + 2× MG996R Servos (Lot 1 @ x=0.2, Lot 2 @ x=3.0)
    this.trapdoors = [];
    [
      { x0: -0.6, x1: 1.0, lotKey: 'lot1', color: LOT_COLORS.lot1.hex, ch: 0 },
      { x0: 2.2, x1: 3.8, lotKey: 'lot2', color: LOT_COLORS.lot2.hex, ch: 1 }
    ].forEach((td) => {
      const hingeY = this._gravitySlideY(td.x0);
      const len = Math.hypot(td.x1 - td.x0, this._gravitySlideY(td.x1) - hingeY);

      const pivot = new T.Group();
      pivot.position.set(td.x0, hingeY, 0);
      pivot.rotation.z = slopeAngle;

      const door = new T.Mesh(
        new T.BoxGeometry(len, 0.08, 2.08),
        new T.MeshStandardMaterial({ color: td.color, roughness: 0.35, metalness: 0.3 })
      );
      door.position.set(len / 2, 0, 0);
      this._registerPartMesh('trap_servos', door);
      pivot.add(door);
      this.scene.add(pivot);

      const servo = new T.Mesh(
        new T.BoxGeometry(0.42, 0.42, 0.32),
        new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
      );
      servo.position.set(td.x0, hingeY - 0.1, -1.35);
      this._registerPartMesh('trap_servos', servo);
      this.scene.add(servo);

      const cap = new T.Mesh(
        new T.CylinderGeometry(0.11, 0.11, 0.12, 12),
        new T.MeshStandardMaterial({ color: td.color, emissive: td.color, emissiveIntensity: 0.35 })
      );
      cap.position.set(td.x0, hingeY + 0.16, -1.35);
      this._registerPartMesh('trap_servos', cap);
      this.scene.add(cap);

      this.trapdoors.push({
        ch: td.ch,
        lotKey: td.lotKey,
        xCenter: (td.x0 + td.x1) / 2,
        pivot,
        baseAngle: slopeAngle,
        currentOpen: 0,
        targetOpen: 0
      });
    });

    // Compact Electronics Bench (ONLY Pi 5 + 5V 4A PSU — zero motor driver, zero PCA9685!)
    const tray = new T.Mesh(new T.BoxGeometry(3.4, 0.1, 1.5), new T.MeshStandardMaterial({ color: 0x1e293b }));
    tray.position.set(-1.5, 1.8, -2.5);
    this.scene.add(tray);

    const piBoard = new T.Mesh(new T.BoxGeometry(1.45, 0.08, 0.96), new T.MeshStandardMaterial({ color: 0x15803d }));
    piBoard.position.set(-2.35, 1.9, -2.5);
    this._registerPartMesh('pi5', piBoard);
    this.scene.add(piBoard);

    const cooler = new T.Mesh(new T.BoxGeometry(0.52, 0.18, 0.52), new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }));
    cooler.position.set(-2.35, 2.02, -2.5);
    this._registerPartMesh('pi5', cooler);
    this.scene.add(cooler);

    const psu5 = new T.Mesh(new T.BoxGeometry(1.1, 0.38, 0.82), new T.MeshStandardMaterial({ color: 0x1f2937 }));
    psu5.position.set(-0.4, 2.04, -2.5);
    this._registerPartMesh('psu_5v', psu5);
    this.scene.add(psu5);
    const psuStripe = new T.Mesh(new T.BoxGeometry(1.12, 0.08, 0.84), new T.MeshStandardMaterial({ color: 0xef4444 }));
    psuStripe.position.set(-0.4, 2.2, -2.5);
    this._registerPartMesh('psu_5v', psuStripe);
    this.scene.add(psuStripe);

    const piLbl = this._makeLabelSprite('PI 5 + 5V PSU ONLY (7 PARTS)', '#0f172a', '#10b981', '#d1fae5');
    piLbl.position.set(-1.5, 2.9, -2.5);
    this.scene.add(piLbl);

    // 3D Wires for Gravity Chute
    this._addWire('ir_to_pi', [[-3.7, irY, -1.24], [-3.7, 2.4, -2.2], [-2.55, 1.98, -2.5]], 0xc084fc);
    this._addWire('cam_to_pi', [[-2.8, camBaseY + 1.72, -0.2], [-2.8, camBaseY + 1.7, -1.6], [-2.4, 2.0, -2.35]], 0xf59e0b, 0.034);
    this._addWire('pi_to_trap0', [[-2.0, 1.98, -2.5], [-1.3, 2.2, -1.85], [-0.6, this._gravitySlideY(-0.6), -1.35]], 0x10b981);
    this._addWire('pi_to_trap1', [[-1.95, 1.98, -2.65], [0.5, 2.2, -1.95], [2.2, this._gravitySlideY(2.2), -1.35]], 0xf59e0b);
    this._addWire('psu5v_to_traps', [[-0.4, 2.0, -2.1], [0.8, 2.0, -1.75], [2.2, this._gravitySlideY(2.2) - 0.15, -1.42]], 0xef4444, 0.028);
    this._addWire('psu5v_to_led', [[-0.4, 2.15, -2.1], [-1.6, 3.9, -1.7], [-2.8, camBaseY + 1.75, -0.78]], 0xfef08a, 0.022);

    // 3 Collection Boxes directly underneath Trapdoor 1, Trapdoor 2, and Chute End!
    this._buildBoxSlot({ key: 'lot1', x: 0.2, z: 0.0, label: 'TRAP 1 · LOT 1', color: LOT_COLORS.lot1.hex, css: LOT_COLORS.lot1.css });
    this._buildBoxSlot({ key: 'lot2', x: 3.0, z: 0.0, label: 'TRAP 2 · LOT 2', color: LOT_COLORS.lot2.hex, css: LOT_COLORS.lot2.css });
    this._buildBoxSlot({ key: 'lot3', x: 6.2, z: 0.0, label: 'END · LOT 3', color: LOT_COLORS.lot3.hex, css: LOT_COLORS.lot3.css });
    this._buildBoxSlot({ key: 'reject', x: 6.2, z: 2.3, label: 'RETURN / REJECT', color: LOT_COLORS.reject.hex, css: LOT_COLORS.reject.css });
  }

  /* ========================================================================
     SETUP 3: PNEUMATIC AIR-JET NON-CONTACT SORTER (FARM COMPRESSOR)
     ======================================================================== */
  _buildPneumaticAirJetScene() {
    const T = this.THREE;
    const beltY = 1.62;
    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });

    // Wide 60 cm matte-black PVC conveyor (z = -1.6 .. +1.6)
    this.beltTexture = this._makeBeltTexture('60CM WIDE BELT', 1);
    const belt = new T.Mesh(
      new T.BoxGeometry(13.2, 0.14, 3.0),
      new T.MeshStandardMaterial({ map: this.beltTexture, roughness: 0.85 })
    );
    belt.position.set(0.8, beltY - 0.07, 0);
    belt.receiveShadow = true;
    this._registerPartMesh('wide_belt', belt);
    this.scene.add(belt);

    [-1.56, 1.56].forEach((z) => {
      const rail = new T.Mesh(new T.BoxGeometry(13.5, 0.24, 0.12), aluMat);
      rail.position.set(0.8, beltY - 0.14, z);
      this._registerPartMesh('wide_belt', rail);
      this.scene.add(rail);
    });
    [-5.4, -1.2, 3.0, 7.1].forEach((x) => {
      [-1.5, 1.5].forEach((z) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.14, beltY - 0.18, 0.14), aluMat);
        leg.position.set(x, (beltY - 0.18) / 2, z);
        this._registerPartMesh('wide_belt', leg, false);
        this.scene.add(leg);
      });
    });

    // 24V Brushless Drive Motor on right roller
    const motor24 = new T.Mesh(
      new T.CylinderGeometry(0.28, 0.28, 0.95, 16),
      new T.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.65, roughness: 0.28 })
    );
    motor24.rotation.x = Math.PI / 2;
    motor24.position.set(7.35, beltY - 0.08, -2.05);
    this._registerPartMesh('wide_belt', motor24);
    this.scene.add(motor24);

    // Clickable Infeed Hopper
    const hopperHit = new T.Mesh(new T.BoxGeometry(2.0, 1.2, 3.0), new T.MeshBasicMaterial({ visible: false }));
    hopperHit.position.set(-5.6, 2.3, 0);
    hopperHit.userData = { interactType: 'hopper', label: 'Click to feed tobacco leaves onto Wide Belt' };
    this.scene.add(hopperHit);
    this.clickableTargets.push(hopperHit);
    const hopLbl = this._makeLabelSprite('60CM INFEED', '#111827', '#38bdf8', '#e0f2fe');
    hopLbl.position.set(-5.6, 3.0, 0);
    this.scene.add(hopLbl);

    // Industrial Thru-Beam IR Sensor at x = -3.4
    [-1.62, 1.62].forEach((z) => {
      const p = new T.Mesh(new T.BoxGeometry(0.18, 0.45, 0.18), new T.MeshStandardMaterial({ color: 0x1e293b }));
      p.position.set(-3.4, beltY + 0.16, z);
      this._registerPartMesh('ir_sensor', p);
      this.scene.add(p);
    });
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.02, 0.02, 3.1, 8),
      new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.set(-3.4, beltY + 0.16, 0);
    this._registerPartMesh('ir_sensor', beam);
    this.scene.add(beam);
    this.irBeamMeshes.push(beam);

    // Global Shutter Camera + High-Output LED Tunnel at x = -2.8
    this.flashLight.position.set(-2.8, beltY + 1.5, 0);
    const tunnelRoof = new T.Mesh(new T.BoxGeometry(1.9, 0.12, 3.2), new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.55 }));
    tunnelRoof.position.set(-2.8, beltY + 2.1, 0);
    this._registerPartMesh('camera', tunnelRoof);
    this.scene.add(tunnelRoof);
    const gsCam = new T.Mesh(new T.BoxGeometry(0.55, 0.32, 0.55), new T.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.4 }));
    gsCam.position.set(-2.8, beltY + 1.9, 0);
    this._registerPartMesh('camera', gsCam);
    this.scene.add(gsCam);
    const gsLens = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 0.28, 16), new T.MeshStandardMaterial({ color: 0x0f172a }));
    gsLens.position.set(-2.8, beltY + 1.65, 0);
    this._registerPartMesh('camera', gsLens);
    this.scene.add(gsLens);
    const camLbl = this._makeLabelSprite('GLOBAL SHUTTER CAM', '#0f172a', '#f59e0b', '#fef3c7');
    camLbl.position.set(-2.8, beltY + 2.7, 0);
    this.scene.add(camLbl);

    // Farm Air Compressor Tank + Pressure Regulator (back-left)
    const tank = new T.Mesh(
      new T.CylinderGeometry(0.52, 0.52, 1.85, 20),
      new T.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.55, roughness: 0.3 })
    );
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-5.3, 1.15, -3.15);
    tank.castShadow = true;
    this._registerPartMesh('compressor', tank);
    this.scene.add(tank);

    const regulator = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.45, 14), new T.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6 }));
    regulator.position.set(-4.2, 1.65, -3.15);
    this._registerPartMesh('compressor', regulator);
    this.scene.add(regulator);
    const compLbl = this._makeLabelSprite('3-BAR AIR COMPRESSOR', '#0c2233', '#38bdf8', '#bae6fd');
    compLbl.position.set(-5.2, 2.25, -3.15);
    this.scene.add(compLbl);

    // 3-Station Aluminum Air Manifold + 3× 24V Solenoid Valves + 3× Flat Fan Air-Knife Nozzles + Blast Cones
    const manifold = new T.Mesh(
      new T.BoxGeometry(6.2, 0.24, 0.28),
      new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.22 })
    );
    manifold.position.set(3.0, beltY + 0.35, -2.05);
    this._registerPartMesh('solenoids', manifold);
    this.scene.add(manifold);

    this.nozzleFlashes = [];
    const gateXs = [0.4, 3.0, 5.6];
    const lotKeys = ['lot1', 'lot2', 'lot3'];
    gateXs.forEach((gx, idx) => {
      const lotKey = lotKeys[idx];
      const col = LOT_COLORS[lotKey].hex;

      // 24V Solenoid coil block
      const sol = new T.Mesh(
        new T.BoxGeometry(0.46, 0.5, 0.42),
        new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
      );
      sol.position.set(gx, beltY + 0.62, -2.05);
      this._registerPartMesh('solenoids', sol);
      this.scene.add(sol);

      const solCap = new T.Mesh(
        new T.BoxGeometry(0.38, 0.14, 0.34),
        new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 })
      );
      solCap.position.set(gx, beltY + 0.92, -2.05);
      this._registerPartMesh('solenoids', solCap);
      this.scene.add(solCap);

      // Wide Flat Fan Air-Knife Nozzle aimed across belt (+Z)
      const nozzle = new T.Mesh(
        new T.BoxGeometry(0.62, 0.16, 0.36),
        new T.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.5, roughness: 0.25 })
      );
      nozzle.position.set(gx, beltY + 0.24, -1.52);
      this._registerPartMesh('air_nozzles', nozzle);
      this.scene.add(nozzle);

      // Animated translucent compressed-air fan cone (hidden until firing!)
      const cone = new T.Mesh(
        new T.ConeGeometry(0.85, 3.0, 14, 1, true),
        new T.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.0, side: T.DoubleSide, depthWrite: false })
      );
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(gx, beltY + 0.24, 0.05);
      this.scene.add(cone);

      this.nozzleFlashes.push({ ch: idx, lotKey, xPos: gx, cone, activeUntil: 0, solCap });
    });

    // Electronics Bench: Pi 5 + 4-Ch 24V MOSFET Driver + Mean Well 24V PSU
    const tray = new T.Mesh(new T.BoxGeometry(5.6, 0.1, 1.6), new T.MeshStandardMaterial({ color: 0x1e293b }));
    tray.position.set(-0.6, 1.48, -3.15);
    this.scene.add(tray);

    const pi = new T.Mesh(new T.BoxGeometry(1.45, 0.08, 0.96), new T.MeshStandardMaterial({ color: 0x15803d }));
    pi.position.set(-2.5, 1.58, -3.15);
    this._registerPartMesh('pi5', pi);
    this.scene.add(pi);

    const mosfet = new T.Mesh(new T.BoxGeometry(1.15, 0.1, 0.72), new T.MeshStandardMaterial({ color: 0xb91c1c }));
    mosfet.position.set(-0.2, 1.59, -3.15);
    this._registerPartMesh('mosfet_board', mosfet);
    this.scene.add(mosfet);

    const psu24 = new T.Mesh(new T.BoxGeometry(1.45, 0.45, 0.92), new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
    psu24.position.set(1.5, 1.75, -3.15);
    this._registerPartMesh('psu_24v', psu24);
    this.scene.add(psu24);

    const elecLbl = this._makeLabelSprite('PI 5 · 24V MOSFET · 24V PSU', '#0f172a', '#f97316', '#ffedd5');
    elecLbl.position.set(-0.6, 2.55, -3.15);
    this.scene.add(elecLbl);

    // 3D Wires & Pressurized Air Hose
    this._addWire('ir_to_pi', [[-3.4, beltY + 0.16, -1.68], [-3.4, 1.65, -2.5], [-2.75, 1.64, -3.15]], 0xc084fc);
    this._addWire('cam_to_pi', [[-2.8, beltY + 1.9, -0.25], [-2.8, beltY + 1.85, -2.2], [-2.5, 1.65, -3.0]], 0xf59e0b, 0.034);
    this._addWire('pi_to_mosfet', [[-1.8, 1.64, -3.15], [-1.0, 1.7, -3.15], [-0.75, 1.65, -3.15]], 0x38bdf8);
    this._addWire('mosfet_to_sol0', [[-0.1, 1.64, -2.85], [0.2, 1.7, -2.35], [0.4, beltY + 0.62, -2.05]], 0x10b981);
    this._addWire('mosfet_to_sol1', [[0.0, 1.64, -2.85], [1.5, 1.7, -2.4], [3.0, beltY + 0.62, -2.05]], 0xf59e0b);
    this._addWire('mosfet_to_sol2', [[0.1, 1.64, -2.85], [2.8, 1.7, -2.45], [5.6, beltY + 0.62, -2.05]], 0xef4444);
    this._addWire('air_hose_main', [[-4.2, 1.65, -3.15], [-2.5, 1.35, -2.2], [0.0, beltY + 0.35, -2.05]], 0x0ea5e9, 0.045);
    this._addWire('psu24v_to_mosfet', [[0.85, 1.7, -3.15], [0.4, 1.66, -3.15]], 0xf97316, 0.032);
    this._addWire('psu24v_to_belt', [[1.8, 1.65, -2.75], [4.5, 1.48, -2.35], [7.35, beltY - 0.08, -2.1]], 0x38bdf8, 0.028);

    // Ventilated Side Collection Bins
    this._buildBoxSlot({ key: 'lot1', x: 0.4, z: 3.45, label: 'AIR BIN 1 · LOT 1', color: LOT_COLORS.lot1.hex, css: LOT_COLORS.lot1.css });
    this._buildBoxSlot({ key: 'lot2', x: 3.0, z: 3.45, label: 'AIR BIN 2 · LOT 2', color: LOT_COLORS.lot2.hex, css: LOT_COLORS.lot2.css });
    this._buildBoxSlot({ key: 'lot3', x: 5.6, z: 3.45, label: 'AIR BIN 3 · LOT 3', color: LOT_COLORS.lot3.hex, css: LOT_COLORS.lot3.css });
    this._buildBoxSlot({ key: 'reject', x: 8.6, z: 0.0, label: 'END · REJECT', color: LOT_COLORS.reject.hex, css: LOT_COLORS.reject.css });
  }

  /* ========================================================================
     SETUP 4: OVERHEAD VACUUM PICK-AND-PLACE INSPECTION TABLE
     ======================================================================== */
  _buildVacuumGantryScene() {
    const T = this.THREE;
    const tableY = 1.42;
    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.28 });

    // Backlit 5500K LED Inspection Table (left side: x = -4.8 .. +0.6, z = -2.1 .. +2.1)
    const tableFrame = new T.Mesh(
      new T.BoxGeometry(5.6, 0.22, 4.4),
      new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    tableFrame.position.set(-2.1, tableY - 0.11, 0);
    this._registerPartMesh('backlit_table', tableFrame);
    this.scene.add(tableFrame);

    const backlitSurface = new T.Mesh(
      new T.BoxGeometry(5.2, 0.06, 4.0),
      new T.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe0f2fe, emissiveIntensity: 0.42, roughness: 0.35 })
    );
    backlitSurface.position.set(-2.1, tableY, 0);
    backlitSurface.receiveShadow = true;
    this._registerPartMesh('backlit_table', backlitSurface);
    this.scene.add(backlitSurface);

    // Clickable table spread zone to lay down 6 flat leaves
    const spreadHit = new T.Mesh(new T.BoxGeometry(5.0, 0.4, 3.8), new T.MeshBasicMaterial({ visible: false }));
    spreadHit.position.set(-2.1, tableY + 0.22, 0);
    spreadHit.userData = { interactType: 'hopper', label: 'Click Backlit Table to spread 6 flat leaves for Vacuum Pick & Place' };
    this.scene.add(spreadHit);
    this.clickableTargets.push(spreadHit);

    const tblLbl = this._makeLabelSprite('BACKLIT FLAT TABLE (CLICK TO LOAD)', '#0f172a', '#38bdf8', '#e0f2fe');
    tblLbl.position.set(-2.1, tableY + 0.55, 2.35);
    this.scene.add(tblLbl);

    // 2040 Aluminum XY Belt Gantry Frame spanning BOTH table and drop crates (x = -5.2 .. +5.8, z = -2.6 .. +2.6)
    const railY = 3.65;
    [-5.2, 5.8].forEach((x) => {
      [-2.55, 2.55].forEach((z) => {
        const post = new T.Mesh(new T.BoxGeometry(0.16, railY, 0.16), aluMat);
        post.position.set(x, railY / 2, z);
        this._registerPartMesh('xy_gantry', post);
        this.scene.add(post);
      });
    });
    [-2.55, 2.55].forEach((z) => {
      const xRail = new T.Mesh(new T.BoxGeometry(11.16, 0.16, 0.16), aluMat);
      xRail.position.set(0.3, railY, z);
      this._registerPartMesh('xy_gantry', xRail);
      this.scene.add(xRail);
    });

    // NEMA 17 Stepper Motors on gantry corners
    [[-5.2, -2.55], [5.8, -2.55]].forEach(([x, z]) => {
      const step = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.42), new T.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5 }));
      step.position.set(x, railY + 0.25, z);
      this._registerPartMesh('xy_gantry', step);
      this.scene.add(step);
    });

    // Animated Y-Bridge (moves along X)
    const bridgeGroup = new T.Group();
    bridgeGroup.position.set(-2.1, railY + 0.14, 0);
    const bridgeBeam = new T.Mesh(
      new T.BoxGeometry(0.22, 0.18, 5.25),
      new T.MeshStandardMaterial({ color: 0xc084fc, metalness: 0.45, roughness: 0.35 })
    );
    this._registerPartMesh('xy_gantry', bridgeBeam);
    bridgeGroup.add(bridgeBeam);

    // Animated Carriage (moves along Z on the bridge)
    const carriageGroup = new T.Group();
    const carBody = new T.Mesh(new T.BoxGeometry(0.55, 0.32, 0.55), new T.MeshStandardMaterial({ color: 0x334155 }));
    this._registerPartMesh('xy_gantry', carBody);
    carriageGroup.add(carBody);

    // Animated Z-Plunger & Silicone Bellows Suction Cup (moves along Y)
    const plungerGroup = new T.Group();
    const rod = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.5, 12), aluMat);
    rod.position.y = -0.65;
    this._registerPartMesh('vacuum_head', rod);
    plungerGroup.add(rod);

    const cup = new T.Mesh(
      new T.ConeGeometry(0.24, 0.24, 16),
      new T.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35 })
    );
    cup.position.y = -1.42;
    this._registerPartMesh('vacuum_head', cup);
    plungerGroup.add(cup);

    const vacGlow = new T.Mesh(
      new T.RingGeometry(0.22, 0.34, 18),
      new T.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.0, side: T.DoubleSide })
    );
    vacGlow.rotation.x = -Math.PI / 2;
    vacGlow.position.y = -1.53;
    plungerGroup.add(vacGlow);

    carriageGroup.add(plungerGroup);
    bridgeGroup.add(carriageGroup);
    this.scene.add(bridgeGroup);

    this.gantry = {
      bridgeGroup,
      carriageGroup,
      plungerGroup,
      vacGlow,
      x: -2.1,
      z: 0,
      zLift: 0, // 0 = up, -0.78 = touching table
      phase: 'idle', // 'idle' | 'scanning' | 'to_leaf' | 'lowering' | 'lifting' | 'to_bin' | 'dropping'
      timer: 0,
      activeLeaf: null,
      targetSlot: null,
      tableScanned: false
    };

    // High Overhead Pi Camera Module 3 Wide (120°) above backlit table
    const camBoom = new T.Mesh(new T.BoxGeometry(0.12, 1.35, 0.12), aluMat);
    camBoom.position.set(-2.1, railY + 0.68, -2.55);
    this._registerPartMesh('camera', camBoom);
    this.scene.add(camBoom);
    const camArm = new T.Mesh(new T.BoxGeometry(0.12, 0.12, 2.65), aluMat);
    camArm.position.set(-2.1, railY + 1.3, -1.25);
    this._registerPartMesh('camera', camArm);
    this.scene.add(camArm);
    const camBody = new T.Mesh(new T.BoxGeometry(0.5, 0.14, 0.5), new T.MeshStandardMaterial({ color: 0x15803d }));
    camBody.position.set(-2.1, railY + 1.22, 0);
    this._registerPartMesh('camera', camBody);
    this.scene.add(camBody);
    const camLbl = this._makeLabelSprite('PI CAM V3 WIDE (120° STATIC)', '#0f172a', '#f59e0b', '#fef3c7');
    camLbl.position.set(-2.1, railY + 1.85, 0);
    this.scene.add(camLbl);
    this.flashLight.position.set(-2.1, railY + 0.9, 0);

    // Back Electronics Bench: Pi 5 + GRBL Stepper Board + 12V Vacuum Pump + 12V 6A PSU
    const tray = new T.Mesh(new T.BoxGeometry(8.6, 0.1, 1.4), new T.MeshStandardMaterial({ color: 0x1e293b }));
    tray.position.set(0.4, 1.42, -3.55);
    this.scene.add(tray);

    const pi = new T.Mesh(new T.BoxGeometry(1.45, 0.08, 0.96), new T.MeshStandardMaterial({ color: 0x15803d }));
    pi.position.set(-3.1, 1.52, -3.55);
    this._registerPartMesh('pi5', pi);
    this.scene.add(pi);

    const grbl = new T.Mesh(new T.BoxGeometry(1.25, 0.12, 0.85), new T.MeshStandardMaterial({ color: 0xb91c1c }));
    grbl.position.set(-0.4, 1.54, -3.55);
    this._registerPartMesh('grbl_board', grbl);
    this.scene.add(grbl);

    const pump = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.85, 16), new T.MeshStandardMaterial({ color: 0x2dd4bf, metalness: 0.5 }));
    pump.rotation.z = Math.PI / 2;
    pump.position.set(2.0, 1.74, -3.55);
    this._registerPartMesh('vac_pump', pump);
    this.scene.add(pump);

    const psu12 = new T.Mesh(new T.BoxGeometry(1.3, 0.42, 0.85), new T.MeshStandardMaterial({ color: 0x27272a }));
    psu12.position.set(3.9, 1.68, -3.55);
    this._registerPartMesh('psu_12v', psu12);
    this.scene.add(psu12);

    const elLbl = this._makeLabelSprite('PI 5 · GRBL STEPPERS · VACUUM PUMP · 12V PSU', '#0f172a', '#c084fc', '#f3e8ff');
    elLbl.position.set(0.4, 2.48, -3.55);
    this.scene.add(elLbl);

    // 3D Wires
    this._addWire('cam_to_pi', [[-2.1, railY + 1.22, -0.2], [-2.1, railY + 1.22, -2.55], [-3.1, 1.62, -3.45]], 0xf59e0b, 0.032);
    this._addWire('pi_to_grbl', [[-2.35, 1.58, -3.55], [-1.05, 1.6, -3.55]], 0x38bdf8, 0.028);
    this._addWire('grbl_to_gantry', [[-0.4, 1.6, -3.12], [-2.5, 2.4, -2.65], [-5.2, railY + 0.2, -2.55]], 0xc084fc, 0.026);
    this._addWire('pi_to_vac', [[-2.6, 1.58, -3.95], [0.0, 1.6, -4.1], [2.0, 1.74, -3.8]], 0x2dd4bf, 0.024);
    this._addWire('vac_hose', [[2.0, 1.95, -3.4], [1.4, 3.6, -2.7], [0.3, railY + 0.25, -2.55]], 0x10b981, 0.03);
    this._addWire('psu12v_to_table', [[3.3, 1.65, -3.2], [1.2, 1.45, -2.4], [-2.1, tableY - 0.1, -2.1]], 0xf97316, 0.026);

    // 3 Lot Drop Crates + Reject on right side under gantry reach
    this._buildBoxSlot({ key: 'lot1', x: 3.1, z: -1.55, w: 1.65, d: 1.35, label: 'CRATE 1 · LOT 1', color: LOT_COLORS.lot1.hex, css: LOT_COLORS.lot1.css });
    this._buildBoxSlot({ key: 'lot2', x: 3.1, z: 0.0, w: 1.65, d: 1.35, label: 'CRATE 2 · LOT 2', color: LOT_COLORS.lot2.hex, css: LOT_COLORS.lot2.css });
    this._buildBoxSlot({ key: 'lot3', x: 3.1, z: 1.55, w: 1.65, d: 1.35, label: 'CRATE 3 · LOT 3', color: LOT_COLORS.lot3.hex, css: LOT_COLORS.lot3.css });
    this._buildBoxSlot({ key: 'reject', x: 5.05, z: 0.0, w: 1.35, d: 1.6, label: 'REJECT', color: LOT_COLORS.reject.hex, css: LOT_COLORS.reject.css });
  }

  /* ========================================================================
     SETUP 5: MODULAR 3-LANE WIDE-BELT COOPERATIVE LINE (BIG SCALE)
     ======================================================================== */
  _buildModularMultiLaneScene() {
    const T = this.THREE;
    const beltY = 1.62;
    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.28 });

    // Wide 90 cm 3-Lane Modular Industrial Belt (z = -2.65 .. +2.65)
    this.beltTexture = this._makeBeltTexture('3-LANE BELT', 3);
    const belt = new T.Mesh(
      new T.BoxGeometry(13.6, 0.16, 5.2),
      new T.MeshStandardMaterial({ map: this.beltTexture, roughness: 0.85 })
    );
    belt.position.set(0.8, beltY - 0.08, 0);
    belt.receiveShadow = true;
    this._registerPartMesh('wide_conveyor', belt);
    this.scene.add(belt);

    // Side rails + 2 inner lane divider guide strips (separating Lane 1 z=-1.7, Lane 2 z=0, Lane 3 z=+1.7)
    [-2.68, 2.68].forEach((z) => {
      const rail = new T.Mesh(new T.BoxGeometry(13.9, 0.26, 0.14), aluMat);
      rail.position.set(0.8, beltY - 0.12, z);
      this._registerPartMesh('wide_conveyor', rail);
      this.scene.add(rail);
    });
    [-0.86, 0.86].forEach((z) => {
      const div = new T.Mesh(new T.BoxGeometry(13.2, 0.14, 0.06), new T.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 }));
      div.position.set(0.8, beltY + 0.07, z);
      this._registerPartMesh('wide_conveyor', div, false);
      this.scene.add(div);
    });
    [-5.6, -1.2, 3.2, 7.2].forEach((x) => {
      [-2.6, 2.6].forEach((z) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.16, beltY - 0.16, 0.16), aluMat);
        leg.position.set(x, (beltY - 0.16) / 2, z);
        this._registerPartMesh('wide_conveyor', leg, false);
        this.scene.add(leg);
      });
    });

    // Clickable 3-Lane Infeed Feeder
    const hopHit = new T.Mesh(new T.BoxGeometry(2.0, 1.1, 5.2), new T.MeshBasicMaterial({ visible: false }));
    hopHit.position.set(-5.7, 2.2, 0);
    hopHit.userData = { interactType: 'hopper', label: 'Click to load 3-Lane Parallel Harvest Batch' };
    this.scene.add(hopHit);
    this.clickableTargets.push(hopHit);
    const hopLbl = this._makeLabelSprite('3-LANE INFEED (3× SPEED)', '#111827', '#38bdf8', '#e0f2fe');
    hopLbl.position.set(-5.6, 3.05, 0);
    this.scene.add(hopLbl);

    // 3-Lane Photoelectric IR Sensor Bar at x = -3.4
    const irBar = new T.Mesh(new T.BoxGeometry(0.18, 0.16, 5.5), new T.MeshStandardMaterial({ color: 0x1e293b }));
    irBar.position.set(-3.4, beltY + 0.9, 0);
    this._registerPartMesh('ir_array', irBar);
    this.scene.add(irBar);
    [-1.7, 0, 1.7].forEach((z) => {
      const b = new T.Mesh(
        new T.CylinderGeometry(0.022, 0.022, 0.85, 8),
        new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.8 })
      );
      b.position.set(-3.4, beltY + 0.45, z);
      this._registerPartMesh('ir_array', b);
      this.scene.add(b);
      this.irBeamMeshes.push(b);
    });

    // 1× Wide Global Shutter Camera + Full-Width LED Vision Bridge at x = -2.6
    this.flashLight.position.set(-2.6, beltY + 2.1, 0);
    const camBridge = new T.Mesh(new T.BoxGeometry(0.55, 0.18, 5.6), new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5 }));
    camBridge.position.set(-2.6, beltY + 2.45, 0);
    this._registerPartMesh('wide_cam', camBridge);
    this.scene.add(camBridge);
    const ledFull = new T.Mesh(
      new T.BoxGeometry(0.32, 0.08, 5.2),
      new T.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfef08a, emissiveIntensity: 0.95 })
    );
    ledFull.position.set(-2.6, beltY + 2.32, 0);
    this._registerPartMesh('wide_cam', ledFull);
    this.scene.add(ledFull);
    const wideCam = new T.Mesh(new T.BoxGeometry(0.62, 0.36, 0.62), new T.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.5 }));
    wideCam.position.set(-2.6, beltY + 2.65, 0);
    this._registerPartMesh('wide_cam', wideCam);
    this.scene.add(wideCam);
    const camLbl = this._makeLabelSprite('1× WIDE GLOBAL CAM (ALL 3 LANES)', '#0f172a', '#f59e0b', '#fef3c7');
    camLbl.position.set(-2.6, beltY + 3.35, 0);
    this.scene.add(camLbl);

    // 3 Modular Overhead Ejector Banks (Lot 1, Lot 2, Lot 3 — each with 3 per-lane pneumatic nozzles!)
    this.nozzleFlashes = [];
    const bankXs = [0.4, 3.0, 5.6];
    const lotKeys = ['lot1', 'lot2', 'lot3'];
    const laneZs = [-1.7, 0.0, 1.7];

    bankXs.forEach((bx, bIdx) => {
      const lotKey = lotKeys[bIdx];
      const col = LOT_COLORS[lotKey].hex;

      const bridge = new T.Mesh(
        new T.BoxGeometry(0.34, 0.24, 5.55),
        new T.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.35 })
      );
      bridge.position.set(bx, beltY + 1.45, 0);
      this._registerPartMesh('ejector_banks', bridge);
      this.scene.add(bridge);

      [-2.72, 2.72].forEach((z) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.16, 1.5, 0.16), aluMat);
        leg.position.set(bx, beltY + 0.72, z);
        this._registerPartMesh('ejector_banks', leg, false);
        this.scene.add(leg);
      });

      // 3 independent lane nozzles per bank
      laneZs.forEach((lz, lIdx) => {
        const noz = new T.Mesh(new T.CylinderGeometry(0.1, 0.14, 0.32, 12), new T.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7 }));
        noz.position.set(bx, beltY + 1.2, lz);
        this._registerPartMesh('ejector_banks', noz);
        this.scene.add(noz);

        const cone = new T.Mesh(
          new T.ConeGeometry(0.45, 1.25, 12, 1, true),
          new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.0, side: T.DoubleSide, depthWrite: false })
        );
        cone.position.set(bx, beltY + 0.52, lz);
        this.scene.add(cone);

        this.nozzleFlashes.push({ bankIdx: bIdx, laneIdx: lIdx, lotKey, xPos: bx, zPos: lz, cone, activeUntil: 0 });
      });
    });

    // IP65 Dust-Sealed Barn Control Cabinet (back side z = -4.4)
    const cab = new T.Mesh(
      new T.BoxGeometry(5.8, 2.1, 1.3),
      new T.MeshPhysicalMaterial({ color: 0x1e293b, transparent: true, opacity: 0.45, roughness: 0.25 })
    );
    cab.position.set(0.0, 1.65, -4.4);
    this._registerPartMesh('din_psu', cab);
    this.scene.add(cab);

    const hailoPi = new T.Mesh(new T.BoxGeometry(1.5, 0.45, 0.85), new T.MeshStandardMaterial({ color: 0x15803d }));
    hailoPi.position.set(-1.8, 1.65, -4.4);
    this._registerPartMesh('hailo_pi', hailoPi);
    this.scene.add(hailoPi);

    const dinRelay = new T.Mesh(new T.BoxGeometry(1.55, 0.55, 0.7), new T.MeshStandardMaterial({ color: 0x1d4ed8 }));
    dinRelay.position.set(0.1, 1.65, -4.4);
    this._registerPartMesh('din_relay', dinRelay);
    this.scene.add(dinRelay);

    const dinPsu = new T.Mesh(new T.BoxGeometry(1.2, 0.78, 0.75), new T.MeshStandardMaterial({ color: 0xf97316, metalness: 0.45 }));
    dinPsu.position.set(1.85, 1.65, -4.4);
    this._registerPartMesh('din_psu', dinPsu);
    this.scene.add(dinPsu);

    const cabLbl = this._makeLabelSprite('IP65 CABINET · PI 5 + HAILO-8L · 24V DIN', '#0f172a', '#ef4444', '#fecaca');
    cabLbl.position.set(0.0, 3.15, -4.4);
    this.scene.add(cabLbl);

    // 3D Wires
    this._addWire('ir_to_pi', [[-3.4, beltY + 0.9, -2.75], [-3.4, 2.0, -3.7], [-2.2, 1.7, -4.3]], 0xc084fc);
    this._addWire('cam_to_pi', [[-2.6, beltY + 2.65, -0.3], [-2.6, beltY + 2.5, -3.2], [-1.9, 1.85, -4.2]], 0xf59e0b, 0.036);
    this._addWire('pi_to_din', [[-1.05, 1.65, -4.4], [-0.65, 1.65, -4.4]], 0x38bdf8, 0.03);
    this._addWire('din_to_bank0', [[0.1, 1.85, -4.05], [0.25, 2.6, -3.3], [0.4, beltY + 1.45, -2.75]], 0x10b981, 0.028);
    this._addWire('din_to_bank1', [[0.3, 1.85, -4.05], [1.8, 2.6, -3.3], [3.0, beltY + 1.45, -2.75]], 0xf59e0b, 0.028);
    this._addWire('din_to_bank2', [[0.5, 1.85, -4.05], [3.2, 2.6, -3.3], [5.6, beltY + 1.45, -2.75]], 0xef4444, 0.028);
    this._addWire('psu24v_to_din', [[1.25, 1.65, -4.4], [0.85, 1.65, -4.4]], 0xf97316, 0.032);

    // Wide Cross-Conveyor Collection Bins on front (+Z) side
    this._buildBoxSlot({ key: 'lot1', x: 0.4, z: 4.15, w: 2.0, d: 1.55, label: 'BANK 1 · LOT 1', color: LOT_COLORS.lot1.hex, css: LOT_COLORS.lot1.css });
    this._buildBoxSlot({ key: 'lot2', x: 3.0, z: 4.15, w: 2.0, d: 1.55, label: 'BANK 2 · LOT 2', color: LOT_COLORS.lot2.hex, css: LOT_COLORS.lot2.css });
    this._buildBoxSlot({ key: 'lot3', x: 5.6, z: 4.15, w: 2.0, d: 1.55, label: 'BANK 3 · LOT 3', color: LOT_COLORS.lot3.hex, css: LOT_COLORS.lot3.css });
    this._buildBoxSlot({ key: 'reject', x: 8.8, z: 0.0, w: 1.7, d: 4.6, label: 'END · REJECT', color: LOT_COLORS.reject.hex, css: LOT_COLORS.reject.css });
  }

  /* ========================================================================
     PUBLIC API (IDENTICAL CONTRACT TO LeafSorter3D)
     ======================================================================== */
  setActive(isActive) {
    this.active = isActive;
    if (isActive && this.renderer && this.mountEl) {
      const w = this.mountEl.clientWidth;
      const h = this.mountEl.clientHeight;
      if (w > 20 && h > 20) {
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
      }
    }
  }

  setRunning(isRunning) {
    this.running = isRunning;
    if (!isRunning) this.snapHoldCount = 0;
    this._log(isRunning ? `[${this.setupId.toUpperCase()}] Sorter running` : `[${this.setupId.toUpperCase()}] Paused`, 'ok');
    this._emitState();
  }

  setProcessMode(mode) {
    this.processMode = mode;
    this.scheduledActions = [];
    this._log(`[MODE] Switched to ${mode === 'learning' ? 'Phase 1 Learning' : 'Phase 2 AI Sorting'}`, 'ws');
    this._emitState();
  }

  setTrainTarget(lotId) {
    this.trainTarget = lotId;
    this._emitState();
  }

  quickTrainAI() {
    this.trainingSamples = { lot1: 10, lot2: 10, lot3: 10 };
    this._log('[AI] Quick-trained Lot 1 / 2 / 3 embeddings', 'ok');
    this._emitState();
  }

  applyConfig(newCfg) {
    this.config = { ...this.config, ...newCfg };
    this._emitState();
  }

  loadCrate(crateType) {
    const batch = [];
    const n = crateType === 'mixed' ? (this.setupId === 'modular_multilane' ? 18 : this.setupId === 'vacuum_gantry' ? 6 : 12) : 10;
    const pool = ['lot1', 'lot2', 'lot3'];
    for (let i = 0; i < n; i++) {
      batch.push(crateType === 'mixed' ? pool[i % 3] : crateType);
    }
    if (crateType === 'mixed') {
      for (let i = batch.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [batch[i], batch[j]] = [batch[j], batch[i]];
      }
    }
    this.hopperQueue.push(...batch);
    if (!this.running) this.running = true;
    this._log(`[OP] Loaded ${batch.length} ${crateType.toUpperCase()} leaves into ${this.meta.shortLabel}`, 'ok');
    if (this.setupId === 'vacuum_gantry') {
      this._populateVacuumTable();
    }
    this._emitState();
  }

  dropSingleLeaf(grade) {
    const g = grade || (this.processMode === 'learning' ? this.trainTarget : ['lot1', 'lot2', 'lot3'][Math.floor(Math.random() * 3)]);
    this.hopperQueue.unshift(g);
    if (!this.running) this.running = true;
    if (this.setupId === 'vacuum_gantry') {
      this._populateVacuumTable();
    } else {
      this._spawnLeaf(true);
    }
    this._emitState();
  }

  toggleBoxPresence(slotKey) {
    const box = this.boxes[slotKey];
    const slot3D = this.boxSlots3D[slotKey];
    if (!box || !slot3D) return;
    box.present = !box.present;
    slot3D.crateGroup.visible = box.present;
    this._emitState();
  }

  emptyBox(slotKey) {
    const box = this.boxes[slotKey];
    const slot3D = this.boxSlots3D[slotKey];
    if (!box || !slot3D) return;
    box.present = true;
    slot3D.crateGroup.visible = true;
    box.leaves = [];
    box.correct = 0;
    box.wrong = 0;
    while (slot3D.fillGroup.children.length) {
      slot3D.fillGroup.remove(slot3D.fillGroup.children[0]);
    }
    this._emitState();
  }

  resetSimulation() {
    this.running = false;
    this.hopperQueue = [];
    this.leaves.forEach((l) => this.scene.remove(l.mesh));
    this.leaves = [];
    this.tableLeaves.forEach((l) => this.scene.remove(l.mesh));
    this.tableLeaves = [];
    this.spilledLeaves.forEach((m) => this.scene.remove(m));
    this.spilledLeaves = [];
    this.pulses.forEach((p) => this.scene.remove(p.mesh));
    this.pulses = [];
    this.scheduledActions = [];
    this.beltClock = 0;
    this.lastFeedBeltTime = -10;
    this.snapHoldCount = 0;
    if (this.gantry) {
      if (this.gantry.activeLeaf) {
        this.scene.remove(this.gantry.activeLeaf.mesh);
        this.gantry.activeLeaf = null;
      }
      this.gantry.phase = 'idle';
      this.gantry.tableScanned = false;
      this.gantry.x = -2.1;
      this.gantry.z = 0;
      this.gantry.zLift = 0;
    }
    ['lot1', 'lot2', 'lot3', 'reject'].forEach((k) => this.emptyBox(k));
    this.stats = { scanned: 0, sortedCorrect: 0, sortedWrong: 0, rejected: 0, spilled: 0 };
    this.drawPipStandby();
    this._emitState();
  }

  setCameraPreset(presetName) {
    const preset = this.meta.camPresets[presetName] || this.meta.camPresets.overview;
    this.focusCameraTo(preset.pos, preset.target);
  }

  focusCameraTo(posArr, targetArr) {
    if (!this.camera || !this.controls) return;
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos: new this.THREE.Vector3(...posArr),
      startTarget: this.controls.target.clone(),
      endTarget: new this.THREE.Vector3(...targetArr),
      progress: 0
    };
  }

  togglePartHighlight(partId) {
    const next = !this.highlightedParts.has(partId);
    this.setPartHighlight(partId, next);
    return next;
  }

  setPartHighlight(partId, on) {
    if (!this.partMeshes[partId]) return;
    if (on) this.highlightedParts.add(partId);
    else this.highlightedParts.delete(partId);
    this._refreshPartHighlights();
  }

  clearPartHighlights() {
    this.highlightedParts.clear();
    this._refreshPartHighlights();
  }

  highlightAllParts() {
    Object.keys(this.partMeshes).forEach((id) => this.highlightedParts.add(id));
    this._refreshPartHighlights();
  }

  setXRayDim(enabled) {
    this.xrayDim = Boolean(enabled);
    this._refreshPartHighlights();
  }

  setWiresVisible(visible) {
    this.wiresVisible = Boolean(visible);
    if (this.wiresGroup) this.wiresGroup.visible = this.wiresVisible;
  }

  _refreshPartHighlights() {
    const T = this.THREE;
    if (!T || !this.scene) return;
    for (const h of this.highlightHelpers.values()) this.scene.remove(h);
    this.highlightHelpers.clear();
    const anyHi = this.highlightedParts.size > 0;

    Object.entries(this.partMeshes).forEach(([partId, entries]) => {
      const isHi = this.highlightedParts.has(partId);
      const box = new T.Box3();
      let hasBox = false;
      entries.forEach((entry) => {
        const mat = entry.mesh.material;
        if (!mat) return;
        if (isHi) {
          if (mat.emissive) {
            mat.emissive.setHex(0x38bdf8);
            mat.emissiveIntensity = 0.78;
          }
          mat.transparent = entry.origTransparent;
          mat.opacity = entry.origOpacity;
          entry.mesh.updateWorldMatrix(true, false);
          box.expandByObject(entry.mesh);
          hasBox = true;
        } else {
          if (mat.emissive && entry.origEmissive) {
            mat.emissive.copy(entry.origEmissive);
            mat.emissiveIntensity = entry.origEmissiveIntensity;
          }
          if (this.xrayDim && anyHi) {
            mat.transparent = true;
            mat.opacity = Math.min(entry.origOpacity, 0.2);
          } else {
            mat.transparent = entry.origTransparent;
            mat.opacity = entry.origOpacity;
          }
        }
        mat.needsUpdate = true;
      });
      if (isHi && hasBox && !box.isEmpty()) {
        box.expandByScalar(0.08);
        const helper = new T.Box3Helper(box, 0x38bdf8);
        this.scene.add(helper);
        this.highlightHelpers.set(partId, helper);
      }
    });
  }

  /* ========================================================================
     POINTER & RESIZE
     ======================================================================== */
  _wirePointerInteraction() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
      this._isDragging = false;
    });
    dom.addEventListener('pointermove', (e) => {
      if (Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y) > 6) this._isDragging = true;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableTargets, false);
      if (hits.length > 0) {
        dom.style.cursor = 'pointer';
        if (this.cb.onHoverHint) this.cb.onHoverHint(hits[0].object.userData.label);
      } else {
        dom.style.cursor = 'grab';
        if (this.cb.onHoverHint) this.cb.onHoverHint(null);
      }
    });
    dom.addEventListener('pointerup', (e) => {
      if (this._isDragging) return;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableTargets, false);
      if (hits.length > 0) {
        const d = hits[0].object.userData;
        if (d.interactType === 'box-slot' && this.cb.onBoxClick3D) this.cb.onBoxClick3D(d.slotKey);
        else if (d.interactType === 'hopper' && this.cb.onHopperClick3D) this.cb.onHopperClick3D();
        else if (d.interactType === 'hardware-part' && d.partId && this.cb.onPartClick3D) this.cb.onPartClick3D(d.partId);
      }
    });
  }

  _wireResize() {
    this._resizeObs = new ResizeObserver(() => {
      if (!this.renderer || !this.camera || !this.mountEl) return;
      const w = this.mountEl.clientWidth;
      const h = this.mountEl.clientHeight;
      if (w > 20 && h > 20) {
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
      }
    });
    this._resizeObs.observe(this.mountEl);
  }

  /* ========================================================================
     LEAF SPAWNING, AI CLASSIFICATION & PER-SETUP PHYSICS
     ======================================================================== */
  _makeLeafObj(trueLot, x, y, z, laneIdx = 1) {
    const mesh = new this.THREE.Mesh(this.leafGeometry, this.leafMaterials[trueLot]);
    mesh.castShadow = true;
    mesh.position.set(x, y, z);
    mesh.rotation.y = (Math.random() - 0.5) * 0.35;
    this.scene.add(mesh);
    const baseUnif = trueLot === 'lot1' ? 86 : trueLot === 'lot2' ? 68 : 46;
    const uniformity = Math.max(25, Math.min(98, Math.round(baseUnif + (Math.random() - 0.5) * 18)));
    return {
      id: this.nextLeafId++,
      trueLot,
      uniformity,
      mesh,
      laneIdx,
      phase: 'travel',
      irTriggered: false,
      captured: false,
      targetRoute: null,
      slideSpeed: 2.2,
      animProgress: 0,
      animStart: null,
      targetSlot: null
    };
  }

  _classifyLeaf(leaf) {
    this.cameraFlashUntil = this.simTime + 0.16;
    this.stats.scanned++;
    if (this.processMode === 'learning') {
      this.trainingSamples[this.trainTarget] = Math.min(20, (this.trainingSamples[this.trainTarget] || 0) + 1);
      this._drawPipCapture(leaf, `TRAIN → ${this.trainTarget.toUpperCase()}`, 0.96);
      this._log(`[AI TRAIN] Sample #${this.trainingSamples[this.trainTarget]} saved for ${this.trainTarget.toUpperCase()}`, 'ok');
      this._emitState();
      return null;
    }
    const conf = 0.93;
    let route = leaf.trueLot;
    try {
      route = this.config.routeLeafFn(leaf.trueLot, conf, leaf.uniformity);
    } catch (_) {
      route = leaf.trueLot;
    }
    this._drawPipCapture(leaf, route ? route.toUpperCase() : 'REJECT', conf);
    this._emitState();
    return route;
  }

  _spawnLeaf(forceImmediate = false) {
    if (!this.hopperQueue.length) return;
    const minGap = this.setupId === 'modular_multilane' ? 0.42 : Math.max(0.45, this.config.SINGULATOR_GAP_MS / 1000);
    if (!forceImmediate && this.beltClock - this.lastFeedBeltTime < minGap) return;

    const trueLot = this.hopperQueue.shift();
    this.lastFeedBeltTime = this.beltClock;

    if (this.setupId === 'gravity_chute') {
      const y = this._gravitySlideY(-5.3) + 0.08;
      this.leaves.push(this._makeLeafObj(trueLot, -5.3, y, (Math.random() - 0.5) * 0.45));
    } else if (this.setupId === 'pneumatic_airjet') {
      this.leaves.push(this._makeLeafObj(trueLot, -5.4, 1.65, (Math.random() - 0.5) * 0.65));
    } else if (this.setupId === 'modular_multilane') {
      const laneIdx = this.laneCursor % 3;
      this.laneCursor++;
      const laneZ = [-1.7, 0.0, 1.7][laneIdx];
      this.leaves.push(this._makeLeafObj(trueLot, -5.6, 1.65, laneZ + (Math.random() - 0.5) * 0.22, laneIdx));
    }
  }

  _populateVacuumTable() {
    if (this.tableLeaves.length >= 6 || !this.hopperQueue.length) return;
    const slots = [
      [-3.8, -1.1], [-2.1, -1.1], [-0.4, -1.1],
      [-3.8, 1.05], [-2.1, 1.05], [-0.4, 1.05]
    ];
    for (const [sx, sz] of slots) {
      if (!this.hopperQueue.length || this.tableLeaves.length >= 6) break;
      const occupied = this.tableLeaves.some((l) => Math.hypot(l.mesh.position.x - sx, l.mesh.position.z - sz) < 0.7);
      if (occupied) continue;
      const trueLot = this.hopperQueue.shift();
      const leaf = this._makeLeafObj(trueLot, sx, 1.46, sz);
      this.tableLeaves.push(leaf);
    }
    if (this.gantry) this.gantry.tableScanned = false;
  }

  _depositLeaf(leaf, slotKey) {
    const T = this.THREE;
    const box = this.boxes[slotKey];
    const slot3D = this.boxSlots3D[slotKey];
    this.scene.remove(leaf.mesh);
    leaf.phase = 'done';
    if (!box || !slot3D) return;

    if (!box.present || box.leaves.length >= box.capacity) {
      this.stats.spilled++;
      const sp = new T.Mesh(this.leafGeometry, this.leafMaterials[leaf.trueLot]);
      sp.scale.set(0.85, 1, 0.85);
      sp.position.set(slot3D.x + (Math.random() - 0.5) * 1.2, 0.09, slot3D.z + 1.0);
      this.scene.add(sp);
      this.spilledLeaves.push(sp);
      this._emitState();
      return;
    }

    box.leaves.push(leaf.trueLot);
    if (slotKey === 'reject') {
      if (this.processMode === 'sorting') this.stats.rejected++;
    } else if (slotKey === leaf.trueLot) {
      box.correct++;
      this.stats.sortedCorrect++;
    } else {
      box.wrong++;
      this.stats.sortedWrong++;
    }

    const idx = box.leaves.length - 1;
    const stacked = new T.Mesh(this.leafGeometry, this.leafMaterials[leaf.trueLot]);
    stacked.scale.set(0.82, 1, 0.82);
    stacked.position.set(((idx % 3) - 1) * 0.28, 0.16 + Math.floor(idx / 3) * 0.08, ((idx % 2) - 0.5) * 0.3);
    stacked.rotation.y = (idx * 1.1) % Math.PI;
    slot3D.fillGroup.add(stacked);
    this._emitState();
  }

  _stepGravityChute(dt) {
    this.beltClock += dt;
    if (this.hopperQueue.length > 0) this._spawnLeaf(false);

    // Smooth trapdoor servo motion
    for (const td of this.trapdoors) {
      const diff = td.targetOpen - td.currentOpen;
      td.currentOpen += Math.sign(diff) * Math.min(Math.abs(diff), 4.5 * dt);
      td.pivot.rotation.z = td.baseAngle - td.currentOpen * 1.15;
    }

    let beamHit = false;
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const leaf = this.leaves[i];
      const pos = leaf.mesh.position;

      if (leaf.phase === 'travel') {
        leaf.slideSpeed = Math.min(4.4, leaf.slideSpeed + 0.85 * dt);
        pos.x += leaf.slideSpeed * dt;
        pos.y = this._gravitySlideY(pos.x) + 0.08;
        leaf.mesh.rotation.z = -0.28;

        if (Math.abs(pos.x - -3.7) < 0.42) {
          beamHit = true;
          if (!leaf.irTriggered) {
            leaf.irTriggered = true;
            this._spawnWirePulse('ir_to_pi', 0xc084fc, `IR Sensor → Pi 5 (Leaf #${leaf.id} sliding)`, 0.22);
          }
        }
        if (!leaf.captured && pos.x >= -2.8) {
          leaf.captured = true;
          this._spawnWirePulse('cam_to_pi', 0xf59e0b, 'Camera V3 → Pi 5 (CSI-2 Slide Capture)', 0.22);
          this._spawnWirePulse('psu5v_to_led', 0xfef08a, null, 0.2);
          leaf.targetRoute = this._classifyLeaf(leaf);
          if (leaf.targetRoute === 'lot1' || leaf.targetRoute === 'lot2') {
            const tdIdx = leaf.targetRoute === 'lot1' ? 0 : 1;
            const td = this.trapdoors[tdIdx];
            const dist = Math.max(0.2, td.xCenter - pos.x);
            const openIn = Math.max(0.05, dist / Math.max(2.6, leaf.slideSpeed) - 0.16);
            this.scheduledActions.push({
              at: this.simTime + openIn,
              fn: () => {
                td.targetOpen = 1;
                this._spawnWirePulse(
                  tdIdx === 0 ? 'pi_to_trap0' : 'pi_to_trap1',
                  LOT_COLORS[leaf.targetRoute].hex,
                  `Pi 5 GPIO${tdIdx === 0 ? 12 : 13} → Trapdoor ${tdIdx + 1} OPEN (${leaf.targetRoute.toUpperCase()})`,
                  0.24
                );
                this._spawnWirePulse('psu5v_to_traps', 0xef4444, null, 0.2);
              }
            });
            this.scheduledActions.push({
              at: this.simTime + openIn + 0.58,
              fn: () => { td.targetOpen = 0; }
            });
          }
        }

        // Check if dropping through an open trapdoor
        for (const td of this.trapdoors) {
          if (td.currentOpen > 0.45 && Math.abs(pos.x - td.xCenter) < 0.55) {
            leaf.phase = 'fall';
            leaf.targetSlot = td.lotKey;
            leaf.animProgress = 0;
            leaf.animStart = pos.clone();
            break;
          }
        }
        // Reached end of slide -> Lot 3 bin (or Reject in learning mode)
        if (leaf.phase === 'travel' && pos.x >= 5.35) {
          leaf.phase = 'fall';
          leaf.targetSlot = this.processMode === 'learning' ? 'reject' : (leaf.targetRoute === 'lot3' ? 'lot3' : 'reject');
          leaf.animProgress = 0;
          leaf.animStart = pos.clone();
        }
      } else if (leaf.phase === 'fall') {
        const slot = this.boxSlots3D[leaf.targetSlot];
        leaf.animProgress += dt * 2.2;
        const p = Math.min(1, leaf.animProgress);
        pos.x = this.THREE.MathUtils.lerp(leaf.animStart.x, slot.x, p);
        pos.z = this.THREE.MathUtils.lerp(leaf.animStart.z, slot.z, p);
        pos.y = this.THREE.MathUtils.lerp(leaf.animStart.y, 0.35, p * p);
        if (p >= 1) {
          this._depositLeaf(leaf, leaf.targetSlot);
          this.leaves.splice(i, 1);
        }
      }
    }
    this.irBeamBroken = beamHit;
  }

  _stepPneumaticAirJet(dt) {
    const beltSpeed = (this.config.BELT_SPEED_CM_S || 42) / 10;
    this.beltClock += dt;
    if (this.beltTexture) this.beltTexture.offset.x -= beltSpeed * dt * 0.65;
    if (this.hopperQueue.length > 0) this._spawnLeaf(false);

    // Update air blast cone opacity
    for (const nf of this.nozzleFlashes) {
      const firing = this.simTime < nf.activeUntil;
      nf.cone.material.opacity = firing ? 0.55 : 0.0;
      nf.solCap.material.emissiveIntensity = firing ? 1.4 : 0.35;
    }

    let beamHit = false;
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const leaf = this.leaves[i];
      const pos = leaf.mesh.position;

      if (leaf.phase === 'travel') {
        pos.x += beltSpeed * dt;
        if (Math.abs(pos.x - -3.4) < 0.45) {
          beamHit = true;
          if (!leaf.irTriggered) {
            leaf.irTriggered = true;
            this._spawnWirePulse('ir_to_pi', 0xc084fc, `IP65 IR Sensor → Pi 5 (Leaf #${leaf.id})`, 0.2);
          }
        }
        if (!leaf.captured && pos.x >= -2.8) {
          leaf.captured = true;
          this._spawnWirePulse('cam_to_pi', 0xf59e0b, 'Global Shutter Cam → Pi 5 (0% Blur Frame)', 0.2);
          leaf.targetRoute = this._classifyLeaf(leaf);

          if (leaf.targetRoute && ['lot1', 'lot2', 'lot3'].includes(leaf.targetRoute)) {
            const idx = ['lot1', 'lot2', 'lot3'].indexOf(leaf.targetRoute);
            const nf = this.nozzleFlashes[idx];
            const delay = Math.max(0.05, (nf.xPos - pos.x) / beltSpeed - 0.05);
            this._spawnWirePulse('pi_to_mosfet', 0x38bdf8, `Pi 5 → 24V MOSFET (Queue Air-Jet ${idx + 1})`, 0.2);
            this.scheduledActions.push({
              at: this.simTime + delay,
              fn: () => {
                nf.activeUntil = this.simTime + 0.28;
                this._spawnWirePulse(
                  `mosfet_to_sol${idx}`,
                  LOT_COLORS[leaf.targetRoute].hex,
                  `24V MOSFET → Solenoid ${idx + 1} (3-BAR AIR BLAST · ${leaf.targetRoute.toUpperCase()})`,
                  0.22
                );
                this._spawnWirePulse('air_hose_main', 0x67e8f9, null, 0.22);
              }
            });
          }
        }

        // Check if blown sideways by active compressed-air blast!
        for (const nf of this.nozzleFlashes) {
          if (this.simTime < nf.activeUntil && Math.abs(pos.x - nf.xPos) < 0.65) {
            leaf.phase = 'blown';
            leaf.targetSlot = nf.lotKey;
            leaf.animProgress = 0;
            leaf.animStart = pos.clone();
            break;
          }
        }

        if (leaf.phase === 'travel' && pos.x >= 7.3) {
          leaf.phase = 'blown';
          leaf.targetSlot = 'reject';
          leaf.animProgress = 0;
          leaf.animStart = pos.clone();
        }
      } else if (leaf.phase === 'blown') {
        const slot = this.boxSlots3D[leaf.targetSlot];
        leaf.animProgress += dt * 2.5;
        const p = Math.min(1, leaf.animProgress);
        pos.x = this.THREE.MathUtils.lerp(leaf.animStart.x, slot.x, p);
        pos.z = this.THREE.MathUtils.lerp(leaf.animStart.z, slot.z, p);
        pos.y = 1.65 + Math.sin(p * Math.PI) * 0.45 - p * 1.25;
        leaf.mesh.rotation.x = p * 0.7;
        if (p >= 1) {
          this._depositLeaf(leaf, leaf.targetSlot);
          this.leaves.splice(i, 1);
        }
      }
    }
    this.irBeamBroken = beamHit;
  }

  _stepVacuumGantry(dt) {
    const g = this.gantry;
    if (!g) return;
    if (this.tableLeaves.length === 0 && this.hopperQueue.length > 0 && g.phase === 'idle') {
      this._populateVacuumTable();
    }

    const moveSpeed = 5.4;
    const moveTo = (tx, tz) => {
      const dx = tx - g.x;
      const dz = tz - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.06) {
        g.x = tx;
        g.z = tz;
        return true;
      }
      const step = Math.min(dist, moveSpeed * dt);
      g.x += (dx / dist) * step;
      g.z += (dz / dist) * step;
      return false;
    };

    if (g.phase === 'idle') {
      if (this.tableLeaves.length > 0) {
        if (!g.tableScanned) {
          g.phase = 'scanning';
          g.timer = 0.42;
          this.cameraFlashUntil = this.simTime + 0.22;
          this._spawnWirePulse('cam_to_pi', 0xf59e0b, `Pi Cam V3 Wide → Pi 5 (Static Multi-Leaf Photo: ${this.tableLeaves.length} leaves)`, 0.3);
          this._log(`[VISION] Static backlit snapshot captured ${this.tableLeaves.length} flat leaves (0% motion blur)`, 'ws');
        } else {
          const nextLeaf = this.tableLeaves.shift();
          g.activeLeaf = nextLeaf;
          const route = this._classifyLeaf(nextLeaf);
          g.targetSlot = route && this.boxSlots3D[route] ? route : 'reject';
          g.phase = 'to_leaf';
          this._spawnWirePulse('pi_to_grbl', 0x38bdf8, `Pi 5 → GRBL USB (G0 X${nextLeaf.mesh.position.x.toFixed(1)} Y${nextLeaf.mesh.position.z.toFixed(1)})`, 0.24);
          this._spawnWirePulse('grbl_to_gantry', 0xc084fc, null, 0.28);
        }
      }
    } else if (g.phase === 'scanning') {
      g.timer -= dt;
      if (g.timer <= 0) {
        g.tableScanned = true;
        g.phase = 'idle';
      }
    } else if (g.phase === 'to_leaf' && g.activeLeaf) {
      const lx = g.activeLeaf.mesh.position.x;
      const lz = g.activeLeaf.mesh.position.z;
      if (moveTo(lx, lz)) {
        g.phase = 'lowering';
      }
    } else if (g.phase === 'lowering') {
      g.zLift = Math.max(-0.76, g.zLift - 2.6 * dt);
      if (g.zLift <= -0.76) {
        g.vacGlow.material.opacity = 0.85;
        this._spawnWirePulse('pi_to_vac', 0x2dd4bf, `Pi 5 → 12V Vacuum Pump ON (Grip Leaf #${g.activeLeaf.id})`, 0.22);
        this._spawnWirePulse('vac_hose', 0x10b981, null, 0.24);
        g.phase = 'lifting';
      }
    } else if (g.phase === 'lifting') {
      g.zLift = Math.min(0, g.zLift + 2.6 * dt);
      if (g.activeLeaf) {
        g.activeLeaf.mesh.position.set(g.x, 2.25 + g.zLift, g.z);
      }
      if (g.zLift >= 0) {
        g.phase = 'to_bin';
        const slot = this.boxSlots3D[g.targetSlot];
        this._spawnWirePulse('pi_to_grbl', 0x38bdf8, `Pi 5 → GRBL (Carry to ${g.targetSlot.toUpperCase()} Crate)`, 0.24);
        this._spawnWirePulse('grbl_to_gantry', 0xc084fc, null, 0.26);
      }
    } else if (g.phase === 'to_bin') {
      const slot = this.boxSlots3D[g.targetSlot];
      if (g.activeLeaf) {
        g.activeLeaf.mesh.position.set(g.x, 2.25, g.z);
      }
      if (moveTo(slot.x, slot.z)) {
        g.phase = 'dropping';
        g.timer = 0.22;
        g.vacGlow.material.opacity = 0.0;
        this._spawnWirePulse('pi_to_vac', 0xef4444, `Pi 5 → 3-Way Vent Valve RELEASE (${g.targetSlot.toUpperCase()})`, 0.22);
      }
    } else if (g.phase === 'dropping') {
      g.timer -= dt;
      if (g.activeLeaf) {
        g.activeLeaf.mesh.position.y = Math.max(0.45, g.activeLeaf.mesh.position.y - 5.2 * dt);
      }
      if (g.timer <= 0) {
        if (g.activeLeaf) {
          this._depositLeaf(g.activeLeaf, g.targetSlot);
          g.activeLeaf = null;
        }
        g.phase = 'idle';
      }
    }

    g.bridgeGroup.position.x = g.x;
    g.carriageGroup.position.z = g.z;
    g.plungerGroup.position.y = g.zLift;
  }

  _stepModularMultiLane(dt) {
    const beltSpeed = (this.config.BELT_SPEED_CM_S || 42) / 10;
    this.beltClock += dt;
    if (this.beltTexture) this.beltTexture.offset.x -= beltSpeed * dt * 0.65;
    if (this.hopperQueue.length > 0) this._spawnLeaf(false);

    for (const nf of this.nozzleFlashes) {
      nf.cone.material.opacity = this.simTime < nf.activeUntil ? 0.55 : 0.0;
    }

    let beamHit = false;
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const leaf = this.leaves[i];
      const pos = leaf.mesh.position;

      if (leaf.phase === 'travel') {
        pos.x += beltSpeed * dt;
        if (Math.abs(pos.x - -3.4) < 0.42) {
          beamHit = true;
          if (!leaf.irTriggered) {
            leaf.irTriggered = true;
            this._spawnWirePulse('ir_to_pi', 0xc084fc, `Lane ${leaf.laneIdx + 1} IR → Pi 5 + Hailo-8L`, 0.18);
          }
        }
        if (!leaf.captured && pos.x >= -2.6) {
          leaf.captured = true;
          this._spawnWirePulse('cam_to_pi', 0xf59e0b, `Wide Cam → Hailo-8L NPU (Lane ${leaf.laneIdx + 1} Graded)`, 0.18);
          leaf.targetRoute = this._classifyLeaf(leaf);

          if (leaf.targetRoute && ['lot1', 'lot2', 'lot3'].includes(leaf.targetRoute)) {
            const bIdx = ['lot1', 'lot2', 'lot3'].indexOf(leaf.targetRoute);
            const nf = this.nozzleFlashes.find((n) => n.bankIdx === bIdx && n.laneIdx === leaf.laneIdx);
            if (nf) {
              const delay = Math.max(0.05, (nf.xPos - pos.x) / beltSpeed - 0.05);
              this._spawnWirePulse('pi_to_din', 0x38bdf8, `Pi 5 → 24V DIN Bank (Lot ${bIdx + 1} · Lane ${leaf.laneIdx + 1})`, 0.18);
              this.scheduledActions.push({
                at: this.simTime + delay,
                fn: () => {
                  nf.activeUntil = this.simTime + 0.25;
                  this._spawnWirePulse(
                    `din_to_bank${bIdx}`,
                    LOT_COLORS[leaf.targetRoute].hex,
                    `DIN 24V → Bank ${bIdx + 1} Nozzle L${leaf.laneIdx + 1} (EJECT)`,
                    0.22
                  );
                }
              });
            }
          }
        }

        // Eject leaf when matching bank + lane nozzle fires
        for (const nf of this.nozzleFlashes) {
          if (nf.laneIdx === leaf.laneIdx && this.simTime < nf.activeUntil && Math.abs(pos.x - nf.xPos) < 0.65) {
            leaf.phase = 'ejected';
            leaf.targetSlot = nf.lotKey;
            leaf.animProgress = 0;
            leaf.animStart = pos.clone();
            break;
          }
        }

        if (leaf.phase === 'travel' && pos.x >= 7.5) {
          leaf.phase = 'ejected';
          leaf.targetSlot = 'reject';
          leaf.animProgress = 0;
          leaf.animStart = pos.clone();
        }
      } else if (leaf.phase === 'ejected') {
        const slot = this.boxSlots3D[leaf.targetSlot];
        leaf.animProgress += dt * 2.4;
        const p = Math.min(1, leaf.animProgress);
        pos.x = this.THREE.MathUtils.lerp(leaf.animStart.x, slot.x, p);
        pos.z = this.THREE.MathUtils.lerp(leaf.animStart.z, slot.z, p);
        pos.y = 1.65 + Math.sin(p * Math.PI) * 0.35 - p * 1.28;
        if (p >= 1) {
          this._depositLeaf(leaf, leaf.targetSlot);
          this.leaves.splice(i, 1);
        }
      }
    }
    this.irBeamBroken = beamHit;
  }

  /* ========================================================================
     MAIN ANIMATION LOOP & PIP RENDERING
     ======================================================================== */
  _animate(now) {
    if (this.disposed) return;
    this._rafId = requestAnimationFrame((ts) => this._animate(ts));
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastRafTs) / 1000));
    this._lastRafTs = now;
    if (!this.active) return;

    if (this.camAnim) {
      this.camAnim.progress = Math.min(1, this.camAnim.progress + dt * 2.8);
      const t = 1 - Math.pow(1 - this.camAnim.progress, 3);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, t);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, t);
      if (this.camAnim.progress >= 1) this.camAnim = null;
    }
    this.controls.update();

    if (this.running) {
      this.simTime += dt;
      const rem = [];
      for (const act of this.scheduledActions) {
        if (this.simTime >= act.at) act.fn();
        else rem.push(act);
      }
      this.scheduledActions = rem;

      if (this.setupId === 'gravity_chute') this._stepGravityChute(dt);
      else if (this.setupId === 'pneumatic_airjet') this._stepPneumaticAirJet(dt);
      else if (this.setupId === 'vacuum_gantry') this._stepVacuumGantry(dt);
      else if (this.setupId === 'modular_multilane') this._stepModularMultiLane(dt);
    }

    // Animate 3D wire signal pulses
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        this.scene.remove(p.mesh);
        this.pulses.splice(i, 1);
      } else {
        const u = p.reverse ? 1 - p.t : p.t;
        p.mesh.position.copy(p.curve.getPointAt(Math.max(0, Math.min(1, u))));
      }
    }
    Object.values(this.wireRegistry).forEach((w) => {
      if (w.mesh?.material) {
        w.mesh.material.emissiveIntensity = this.simTime < w.glowUntil ? 1.4 : 0.24;
      }
    });

    // Subtle emissive pulse on highlighted parts
    if (this.highlightedParts.size > 0) {
      const pulse = 0.55 + Math.sin(now * 0.006) * 0.3;
      this.highlightedParts.forEach((partId) => {
        (this.partMeshes[partId] || []).forEach((e) => {
          if (e.mesh.material?.emissive) e.mesh.material.emissiveIntensity = pulse;
        });
      });
    }

    if (this.flashLight) this.flashLight.intensity = this.simTime < this.cameraFlashUntil ? 6.0 : 0;
    this.irBeamMeshes.forEach((m) => m.material.color.setHex(this.irBeamBroken ? 0xfef08a : 0xef4444));

    this.renderer.render(this.scene, this.camera);
  }

  drawPipStandby() {
    if (!this.pipCtx) return;
    const ctx = this.pipCtx;
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, 160, 112);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 20, 76, 72);
    if (this.cb.onPipUpdate) this.cb.onPipUpdate('STANDBY', this.meta.shortLabel, '');
  }

  _drawPipCapture(leaf, label, conf) {
    if (!this.pipCtx) return;
    const ctx = this.pipCtx;
    ctx.fillStyle = this.setupId === 'vacuum_gantry' ? '#1e293b' : '#11161f';
    ctx.fillRect(0, 0, 160, 112);
    const col = LOT_COLORS[leaf.trueLot] || LOT_COLORS.lot1;
    ctx.fillStyle = col.leafBase;
    ctx.beginPath();
    ctx.ellipse(80, 56, 34, 16, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col.css;
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 20, 76, 72);
    if (this.cb.onPipUpdate) this.cb.onPipUpdate(label, `${Math.round(conf * 100)}% · U${leaf.uniformity}%`, leaf.trueLot);
  }

  _log(message, level = 'info') {
    if (this.cb.onLog) this.cb.onLog(message, level);
  }

  _emitState() {
    if (!this.cb.onStateChange) return;
    const totalSorted = this.stats.sortedCorrect + this.stats.sortedWrong;
    const purity = totalSorted > 0 ? Math.round((this.stats.sortedCorrect / totalSorted) * 100) : null;
    const gapCm = this.setupId === 'vacuum_gantry' ? 0 : Math.round(this.config.BELT_SPEED_CM_S * (this.config.SINGULATOR_GAP_MS / 1000));
    this.cb.onStateChange({
      running: this.running,
      processMode: this.processMode,
      trainTarget: this.trainTarget,
      trainingSamples: { ...this.trainingSamples },
      hopperCount: this.hopperQueue.length + this.tableLeaves.length,
      beltSpeedCmS: this.setupId === 'gravity_chute' ? 32 : this.setupId === 'vacuum_gantry' ? 0 : this.config.BELT_SPEED_CM_S,
      gapCm,
      purity,
      stats: { ...this.stats },
      boxes: {
        lot1: { present: this.boxes.lot1.present, count: this.boxes.lot1.leaves.length, capacity: this.boxes.lot1.capacity },
        lot2: { present: this.boxes.lot2.present, count: this.boxes.lot2.leaves.length, capacity: this.boxes.lot2.capacity },
        lot3: { present: this.boxes.lot3.present, count: this.boxes.lot3.leaves.length, capacity: this.boxes.lot3.capacity },
        reject: { present: this.boxes.reject.present, count: this.boxes.reject.leaves.length, capacity: this.boxes.reject.capacity }
      }
    });
  }
}
