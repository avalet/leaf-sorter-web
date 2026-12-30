/**
 * LeafSort Vision — 3D Conveyor, Singulator, Vision Hood & Servo Diverter Engine
 * Built with Three.js (1 scene unit = 10 cm for physically exact timing calibration).
 *
 * Physical Layout along +X axis:
 *   x = -8.2 .. -5.2 : Vibratory Infeed Hopper + Slow Cleated Singulator Belt + Silicone Retard Flap
 *   x = -5.0 .. +7.2 : Main Matte-Black PVC Inspection & Sorting Conveyor (122 cm)
 *   x = -3.3         : IR Break-Beam Sensor (5 cm upstream of camera center)
 *   x = -2.8         : Vision Lightbox Hood + Overhead Raspberry Pi Camera Module 3 (0 cm reference)
 *   x = +0.4         : Diverter Gate 1 (MG996R Ch 0, 32 cm from camera) -> Chute 1 -> Box 1 (Lot 1)
 *   x = +3.0         : Diverter Gate 2 (MG996R Ch 1, 58 cm from camera) -> Chute 2 -> Box 2 (Lot 2)
 *   x = +5.6         : Diverter Gate 3 (MG996R Ch 2, 84 cm from camera) -> Chute 3 -> Box 3 (Lot 3)
 *   x = +7.2 .. +8.6 : Belt Exit Chute -> Return Box (Learning) / Reject Bin (Sorting)
 */

const UNIT_CM = 10; // 1 Three.js world unit = 10 cm
const BELT_TOP_Y = 1.62;
const MAIN_BELT_START_X = -5.0;
const MAIN_BELT_END_X = 7.2;
const IR_SENSOR_X = -3.3;
const CAMERA_X = -2.8;
const GATE_X = [0.4, 3.0, 5.6]; // 32 cm, 58 cm, 84 cm downstream of CAMERA_X

const LOT_COLORS = {
  lot1: { hex: 0x10b981, css: '#10b981', leafBase: '#dfb334', leafDark: '#b8891d', name: 'LOT 1' },
  lot2: { hex: 0xf59e0b, css: '#f59e0b', leafBase: '#b97a28', leafDark: '#855117', name: 'LOT 2' },
  lot3: { hex: 0xef4444, css: '#ef4444', leafBase: '#6b3b1e', leafDark: '#3f200e', name: 'LOT 3' },
  reject: { hex: 0x64748b, css: '#64748b', leafBase: '#887255', leafDark: '#4f3f2c', name: 'REJECT' }
};

const CAM_PRESETS = {
  overview: { pos: [0.5, 10.6, 16.5], target: [0.4, 1.2, 0.3] },
  singulator: { pos: [-7.2, 5.2, 6.2], target: [-5.6, 1.9, 0.0] },
  camera: { pos: [-2.4, 5.1, 5.4], target: [-2.8, 2.0, -0.3] },
  gates: { pos: [3.2, 6.2, 7.8], target: [3.0, 1.3, 1.1] },
  top: { pos: [0.4, 18.2, 0.01], target: [0.4, 1.2, 0.5] }
};

export class LeafSorter3D {
  constructor(mountEl, pipCanvas, callbacks = {}) {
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
    this.processMode = 'learning'; // 'learning' | 'sorting'
    this.trainTarget = 'lot1';

    // Live runtime configuration controlled by editable Python code
    this.config = {
      BELT_SPEED_CM_S: 26.0,
      FEED_SPEED_RATIO: 0.42,
      SINGULATOR_GAP_MS: 1350,
      CAPTURE_DELAY_MS: 190,
      MIN_CONFIDENCE: 0.72,
      GATE_POSITIONS_CM: { lot1: 32.0, lot2: 58.0, lot3: 84.0 },
      GATE_TIMING_OFFSET_MS: 0,
      GATE_HOLD_MS: 540,
      GATE_OPEN_ANGLE: 52,
      GATE_REST_ANGLE: 0,
      LOT_TO_CHANNEL: { lot1: 0, lot2: 1, lot3: 2 },
      MODE_PAUSE_ON_CAPTURE: false,
      routeLeafFn: (lot, conf, uniformity) => {
        if (conf < 0.72) return null;
        return lot;
      }
    };

    // AI training memory (samples gathered in Mode 1 or Quick-Trained)
    this.trainingSamples = { lot1: 0, lot2: 0, lot3: 0 };

    // Operator-managed queues & collection boxes
    this.hopperQueue = []; // array of trueLot ('lot1'|'lot2'|'lot3')
    this.hopperVisualMeshes = [];
    this.boxes = {
      lot1: { present: true, capacity: 12, leaves: [], correct: 0, wrong: 0 },
      lot2: { present: true, capacity: 12, leaves: [], correct: 0, wrong: 0 },
      lot3: { present: true, capacity: 12, leaves: [], correct: 0, wrong: 0 },
      reject: { present: true, capacity: 18, leaves: [], correct: 0, wrong: 0 }
    };

    // Dynamic simulation entities
    this.leaves = [];
    this.spilledLeaves = [];
    this.pulses = [];
    this.scheduledActions = [];
    this.simTime = 0;
    this.lastFeedTime = -10;
    this.pauseBeltUntil = 0;
    this.irBeamBroken = false;
    this.cameraFlashUntil = 0;
    this.nextLeafId = 1;

    // Telemetry counters
    this.stats = {
      scanned: 0,
      sortedCorrect: 0,
      sortedWrong: 0,
      rejected: 0,
      spilled: 0
    };

    // 3D object references
    this.beltTexture = null;
    this.feedBeltTexture = null;
    this.hopperGroup = null;
    this.hopperBasePos = null;
    this.irBeamMesh = null;
    this.flashLight = null;
    this.piLedWs = null;
    this.piLedI2c = null;
    this.gates = []; // [{ pivot, currentAngle, targetAngle, chIndex, xPos }]
    this.boxSlots3D = {}; // slotKey -> { group, crateMesh, floorPad, fillGroup, clickableMeshes }
    this.leafMaterials = {};
    this.leafGeometry = null;
    this.clickableTargets = [];
    this.hoveredSlot = null;
    this.camAnim = null;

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
    this.scene.fog = new THREE.Fog(0x0b1119, 24, 48);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    this.camera.position.set(...CAM_PRESETS.overview.pos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    // Remove loading state & mount canvas
    const loader = this.mountEl.querySelector('.sim-loading-state');
    if (loader) loader.remove();
    this.mountEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(...CAM_PRESETS.overview.target);
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 26;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._buildLighting();
    this._buildWorkshopFloor();
    this._buildLeafAssets();
    this._buildSingulatorAndHopper();
    this._buildMainConveyor();
    this._buildIRAndVisionHood();
    this._buildRaspberryPiAssembly();
    this._buildDiverterGatesAndChutes();
    this._buildCollectionBoxes();

    this._wirePointerInteraction();
    this._wireResize();
    this.drawPipStandby();
    this._emitState();

    this._lastRafTs = performance.now();
    this._animate(this._lastRafTs);
  }

  /* ------------------------------------------------------------------------
     3D SCENE CONSTRUCTION
     ------------------------------------------------------------------------ */
  _buildLighting() {
    const T = this.THREE;
    const hemi = new T.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.scene.add(hemi);

    const key = new T.DirectionalLight(0xfff7ed, 1.45);
    key.position.set(7, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 36;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new T.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-10, 8, -9);
    this.scene.add(rim);

    // 5500K Vision Hood Inspection Light
    const hoodLight = new T.PointLight(0xf8fafc, 2.2, 5.2, 1.6);
    hoodLight.position.set(CAMERA_X, BELT_TOP_Y + 1.55, 0);
    this.scene.add(hoodLight);

    // Camera capture strobe flash
    this.flashLight = new T.PointLight(0xffffff, 0, 5.5, 1.4);
    this.flashLight.position.set(CAMERA_X, BELT_TOP_Y + 1.35, 0);
    this.scene.add(this.flashLight);
  }

  _buildWorkshopFloor() {
    const T = this.THREE;
    const floorMat = new T.MeshStandardMaterial({
      color: 0x111824,
      roughness: 0.9,
      metalness: 0.08
    });
    const floor = new T.Mesh(new T.PlaneGeometry(46, 32), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle workbench mat under machine footprint
    const matGeo = new T.BoxGeometry(20.6, 0.06, 9.6);
    const matMesh = new T.Mesh(
      matGeo,
      new T.MeshStandardMaterial({ color: 0x18212f, roughness: 0.85, metalness: 0.12 })
    );
    matMesh.position.set(0.3, 0.03, 0.7);
    matMesh.receiveShadow = true;
    this.scene.add(matMesh);

    const grid = new T.GridHelper(32, 32, 0x253244, 0x182230);
    grid.position.y = 0.008;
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
      grad.addColorStop(0.55, '#d5a32a');
      grad.addColorStop(1, '#c38f1e');
    } else if (grade === 'lot2') {
      grad.addColorStop(0, '#c88d34');
      grad.addColorStop(0.5, '#a86b22');
      grad.addColorStop(1, '#8d5619');
    } else {
      grad.addColorStop(0, '#724122');
      grad.addColorStop(0.55, '#592f16');
      grad.addColorStop(1, '#3e1e0d');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);

    // Organic tobacco leaf speckles & veins
    if (grade === 'lot2' || grade === 'lot3') {
      const spots = grade === 'lot2' ? 14 : 30;
      for (let i = 0; i < spots; i++) {
        ctx.fillStyle = grade === 'lot2' ? 'rgba(84, 52, 16, 0.34)' : 'rgba(28, 12, 5, 0.52)';
        ctx.beginPath();
        ctx.arc((i * 37) % 120 + 4, (i * 23) % 54 + 5, grade === 'lot2' ? 3 + (i % 4) : 4 + (i % 6), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Central midrib & lateral veins
    ctx.strokeStyle = grade === 'lot1' ? 'rgba(255, 240, 180, 0.65)' : 'rgba(220, 180, 120, 0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(4, 32);
    ctx.lineTo(122, 32);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    for (let x = 22; x < 112; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 12, 10);
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 12, 54);
      ctx.stroke();
    }

    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  _buildLeafAssets() {
    const T = this.THREE;
    // Procedural curved lanceolate tobacco leaf mesh (~11 cm long x 6 cm wide)
    const shape = new T.Shape();
    shape.moveTo(-0.56, 0);
    shape.bezierCurveTo(-0.42, 0.27, 0.08, 0.34, 0.48, 0.12);
    shape.quadraticCurveTo(0.62, 0.03, 0.65, 0);
    shape.quadraticCurveTo(0.62, -0.03, 0.48, -0.12);
    shape.bezierCurveTo(0.08, -0.34, -0.42, -0.27, -0.56, 0);

    const extrude = new T.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: false,
      curveSegments: 10
    });
    extrude.rotateX(-Math.PI / 2);

    // Subtle organic wave/curl along leaf lamina
    const pos = extrude.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const curl = Math.sin(lx * 3.8) * 0.028 + Math.abs(lz) * 0.09;
      pos.setY(i, pos.getY(i) + curl);
    }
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

  _makeBeltTexture(labelText, isFeeder = false) {
    const T = this.THREE;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');

    ctx.fillStyle = isFeeder ? '#242b35' : '#161b22';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle belt grip ribs / chevron lines
    ctx.strokeStyle = isFeeder ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = isFeeder ? 4 : 2;
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (isFeeder ? 0 : 12), 64);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }

    if (labelText) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(labelText, 16, 114);
    }

    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(isFeeder ? 2.5 : 8, 1);
    return tex;
  }

  _makeLabelSprite(text, bgColor = '#141a22', borderColor = '#f59e0b', textColor = '#f8fafc') {
    const T = this.THREE;
    const font = 'bold 24px -apple-system, BlinkMacSystemFont, sans-serif';
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    ctx.font = font;
    const measuredW = Math.ceil(ctx.measureText(text).width);
    const w = Math.max(240, measuredW + 44);
    const h = 66;
    c.width = w;
    c.height = h;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1);

    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.SpriteMaterial({ map: tex, depthTest: false });
    const spr = new T.Sprite(mat);
    const worldH = 0.44;
    const worldW = (w / h) * worldH;
    spr.scale.set(worldW, worldH, 1);
    spr.renderOrder = 2;
    return spr;
  }

  _buildSingulatorAndHopper() {
    const T = this.THREE;
    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 });
    const darkAlu = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.45 });

    // Support frame for singulator stage
    const frameGroup = new T.Group();
    const legGeo = new T.BoxGeometry(0.14, 1.75, 0.14);
    [[-8.1, -1.1], [-8.1, 1.1], [-5.3, -1.1], [-5.3, 1.1]].forEach(([x, z]) => {
      const leg = new T.Mesh(legGeo, aluMat);
      leg.position.set(x, 0.88, z);
      leg.castShadow = true;
      frameGroup.add(leg);
    });
    this.scene.add(frameGroup);

    // Vibratory Infeed Hopper (tilted aluminum tray + side walls)
    this.hopperGroup = new T.Group();
    this.hopperGroup.position.set(-7.65, 2.38, 0);
    this.hopperBasePos = this.hopperGroup.position.clone();

    const hopperBed = new T.Mesh(
      new T.BoxGeometry(1.9, 0.1, 2.2),
      new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.45, roughness: 0.4 })
    );
    hopperBed.rotation.z = -0.26;
    hopperBed.castShadow = true;
    hopperBed.receiveShadow = true;
    this.hopperGroup.add(hopperBed);

    // Side & back walls of hopper
    const sideWallGeo = new T.BoxGeometry(1.95, 0.85, 0.08);
    [-1.12, 1.12].forEach((z) => {
      const wall = new T.Mesh(sideWallGeo, aluMat);
      wall.position.set(0, 0.4, z);
      wall.rotation.z = -0.26;
      wall.castShadow = true;
      this.hopperGroup.add(wall);
    });
    const backWall = new T.Mesh(new T.BoxGeometry(0.08, 0.88, 2.3), aluMat);
    backWall.position.set(-0.88, 0.62, 0);
    backWall.rotation.z = -0.26;
    this.hopperGroup.add(backWall);

    // Eccentric vibration motor cylinder underneath hopper
    const vibMotor = new T.Mesh(
      new T.CylinderGeometry(0.18, 0.18, 0.65, 14),
      new T.MeshStandardMaterial({ color: 0xd97706, metalness: 0.5, roughness: 0.35 })
    );
    vibMotor.rotation.x = Math.PI / 2;
    vibMotor.position.set(-0.2, -0.28, 0);
    this.hopperGroup.add(vibMotor);

    // Clickable hopper zone so clicking hopper in 3D pours a batch too
    const hopperHit = new T.Mesh(
      new T.BoxGeometry(2.1, 1.2, 2.4),
      new T.MeshBasicMaterial({ visible: false })
    );
    hopperHit.position.set(0, 0.45, 0);
    hopperHit.userData = { interactType: 'hopper', label: 'Click to pour leaves into Singulator Hopper' };
    this.hopperGroup.add(hopperHit);
    this.clickableTargets.push(hopperHit);

    const hopperLbl = this._makeLabelSprite('SINGULATOR HOPPER', '#111827', '#38bdf8', '#e0f2fe');
    hopperLbl.position.set(-0.1, 1.48, 0);
    this.hopperGroup.add(hopperLbl);

    this.scene.add(this.hopperGroup);

    // Slow Cleated Feeder Belt (x = -6.9 to -5.15, slightly elevated to drop onto faster main belt)
    this.feedBeltTexture = this._makeBeltTexture('SLOW FEED', true);
    const feedBelt = new T.Mesh(
      new T.BoxGeometry(1.9, 0.16, 2.05),
      new T.MeshStandardMaterial({ map: this.feedBeltTexture, roughness: 0.78 })
    );
    feedBelt.position.set(-6.05, 1.82, 0);
    feedBelt.receiveShadow = true;
    this.scene.add(feedBelt);

    // Singulator Retard Flap Arch (orange translucent silicone gate that holds stacked leaves back)
    const archMat = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 });
    [-1.08, 1.08].forEach((z) => {
      const post = new T.Mesh(new T.BoxGeometry(0.14, 0.75, 0.12), archMat);
      post.position.set(-5.65, 2.22, z);
      this.scene.add(post);
    });
    const crossbar = new T.Mesh(new T.BoxGeometry(0.16, 0.12, 2.28), darkAlu);
    crossbar.position.set(-5.65, 2.58, 0);
    this.scene.add(crossbar);

    const retardFlap = new T.Mesh(
      new T.BoxGeometry(0.06, 0.52, 1.98),
      new T.MeshPhysicalMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.68,
        roughness: 0.35
      })
    );
    retardFlap.position.set(-5.62, 2.26, 0);
    retardFlap.rotation.z = 0.14;
    this.scene.add(retardFlap);

    // Speed-up transfer roller between slow feeder and fast main belt
    const transferRoller = new T.Mesh(
      new T.CylinderGeometry(0.14, 0.14, 2.18, 16),
      new T.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.35, roughness: 0.45 })
    );
    transferRoller.rotation.x = Math.PI / 2;
    transferRoller.position.set(-5.08, 1.72, 0);
    this.scene.add(transferRoller);
  }

  _buildMainConveyor() {
    const T = this.THREE;
    const len = MAIN_BELT_END_X - MAIN_BELT_START_X; // 12.2 units (122 cm)
    const centerX = (MAIN_BELT_START_X + MAIN_BELT_END_X) / 2; // 1.1

    const aluMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 });
    const railDark = new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.45 });

    // 2020 Aluminum Extrusion Side Rails
    [-1.24, 1.24].forEach((z) => {
      const rail = new T.Mesh(new T.BoxGeometry(len + 0.3, 0.24, 0.12), aluMat);
      rail.position.set(centerX, BELT_TOP_Y - 0.14, z);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.scene.add(rail);
    });

    // Support legs
    const legGeo = new T.BoxGeometry(0.14, BELT_TOP_Y - 0.18, 0.14);
    [-4.8, -0.8, 3.2, 6.9].forEach((x) => {
      [-1.18, 1.18].forEach((z) => {
        const leg = new T.Mesh(legGeo, aluMat);
        leg.position.set(x, (BELT_TOP_Y - 0.18) / 2, z);
        leg.castShadow = true;
        this.scene.add(leg);
      });
      const brace = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 2.36), railDark);
      brace.position.set(x, 0.45, 0);
      this.scene.add(brace);
    });

    // Belt surface (matte black PVC for maximum contrast behind golden/brown tobacco leaves)
    this.beltTexture = this._makeBeltTexture('MATTE PVC CONVEYOR', false);
    const beltMesh = new T.Mesh(
      new T.BoxGeometry(len, 0.12, 2.28),
      new T.MeshStandardMaterial({ map: this.beltTexture, roughness: 0.86, metalness: 0.05 })
    );
    beltMesh.position.set(centerX, BELT_TOP_Y - 0.06, 0);
    beltMesh.receiveShadow = true;
    this.scene.add(beltMesh);

    // End Drive Rollers + 12V JGY-370 Gearmotor
    [MAIN_BELT_START_X, MAIN_BELT_END_X].forEach((x) => {
      const roller = new T.Mesh(
        new T.CylinderGeometry(0.16, 0.16, 2.4, 18),
        new T.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.28 })
      );
      roller.rotation.x = Math.PI / 2;
      roller.position.set(x, BELT_TOP_Y - 0.08, 0);
      this.scene.add(roller);
    });

    // 12V DC Gearmotor mounted on drive roller at x = MAIN_BELT_END_X, back side
    const gearMotor = new T.Mesh(
      new T.CylinderGeometry(0.24, 0.24, 0.85, 16),
      new T.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.3 })
    );
    gearMotor.rotation.x = Math.PI / 2;
    gearMotor.position.set(MAIN_BELT_END_X, BELT_TOP_Y - 0.08, -1.65);
    this.scene.add(gearMotor);

    // Exit slide chute at belt end toward Return/Reject Bin
    const exitChute = new T.Mesh(
      new T.BoxGeometry(1.3, 0.06, 2.0),
      new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.35 })
    );
    exitChute.position.set(MAIN_BELT_END_X + 0.68, BELT_TOP_Y - 0.42, 0);
    exitChute.rotation.z = -0.52;
    exitChute.receiveShadow = true;
    this.scene.add(exitChute);
  }

  _buildIRAndVisionHood() {
    const T = this.THREE;
    const postMat = new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 });

    // IR Break-Beam Emitter & Receiver at IR_SENSOR_X
    [-1.26, 1.26].forEach((z) => {
      const post = new T.Mesh(new T.BoxGeometry(0.16, 0.42, 0.16), postMat);
      post.position.set(IR_SENSOR_X, BELT_TOP_Y + 0.14, z);
      this.scene.add(post);
      const lens = new T.Mesh(
        new T.CylinderGeometry(0.05, 0.05, 0.08, 12),
        new T.MeshBasicMaterial({ color: 0xef4444 })
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(IR_SENSOR_X, BELT_TOP_Y + 0.14, z > 0 ? 1.17 : -1.17);
      this.scene.add(lens);
    });

    // Visible laser line representing the 5mm IR Break-Beam
    this.irBeamMesh = new T.Mesh(
      new T.CylinderGeometry(0.018, 0.018, 2.34, 8),
      new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.8 })
    );
    this.irBeamMesh.rotation.x = Math.PI / 2;
    this.irBeamMesh.position.set(IR_SENSOR_X, BELT_TOP_Y + 0.14, 0);
    this.scene.add(this.irBeamMesh);

    // Vision Lightbox Inspection Hood centered at CAMERA_X
    const hoodGroup = new T.Group();
    hoodGroup.position.set(CAMERA_X, BELT_TOP_Y, 0);

    const frameMat = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
    const glassMat = new T.MeshPhysicalMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      roughness: 0.15,
      metalness: 0.1
    });

    // 4 Corner posts of hood
    [[-0.9, -1.2], [-0.9, 1.2], [0.9, -1.2], [0.9, 1.2]].forEach(([x, z]) => {
      const col = new T.Mesh(new T.BoxGeometry(0.09, 2.0, 0.09), frameMat);
      col.position.set(x, 1.0, z);
      hoodGroup.add(col);
    });

    // Roof + side acrylic panels (open along X for belt passage)
    const roof = new T.Mesh(new T.BoxGeometry(1.9, 0.1, 2.5), frameMat);
    roof.position.set(0, 2.0, 0);
    roof.castShadow = true;
    hoodGroup.add(roof);

    [-1.2, 1.2].forEach((z) => {
      const pane = new T.Mesh(new T.BoxGeometry(1.82, 1.9, 0.05), glassMat);
      pane.position.set(0, 1.0, z);
      hoodGroup.add(pane);
    });

    // Dual 5500K CRI-95 LED Light Bars inside hood roof
    [-0.78, 0.78].forEach((z) => {
      const strip = new T.Mesh(
        new T.BoxGeometry(1.5, 0.06, 0.14),
        new T.MeshBasicMaterial({ color: 0xfefce8 })
      );
      strip.position.set(0, 1.9, z);
      hoodGroup.add(strip);
    });

    // Raspberry Pi Camera Module 3 PCB & lens mounted under center of hood roof
    const camPcb = new T.Mesh(
      new T.BoxGeometry(0.42, 0.06, 0.42),
      new T.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 })
    );
    camPcb.position.set(0, 1.88, 0);
    hoodGroup.add(camPcb);

    const camLens = new T.Mesh(
      new T.CylinderGeometry(0.11, 0.13, 0.18, 16),
      new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.6 })
    );
    camLens.position.set(0, 1.77, 0);
    hoodGroup.add(camLens);

    // Subtle green ROI reticle projected onto the belt under the camera
    const roiRing = new T.Mesh(
      new T.RingGeometry(0.56, 0.6, 4),
      new T.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55, side: T.DoubleSide })
    );
    roiRing.rotation.x = -Math.PI / 2;
    roiRing.rotation.z = Math.PI / 4;
    roiRing.position.set(0, 0.015, 0);
    hoodGroup.add(roiRing);

    const hoodLbl = this._makeLabelSprite('PI CAMERA V3 + LED HOOD', '#0f172a', '#10b981', '#d1fae5');
    hoodLbl.position.set(0, 2.55, 0);
    hoodGroup.add(hoodLbl);

    this.scene.add(hoodGroup);
  }

  _buildRaspberryPiAssembly() {
    const T = this.THREE;
    const ctrlGroup = new T.Group();
    ctrlGroup.position.set(-1.6, 1.48, -2.55);

    // Mounting tray
    const tray = new T.Mesh(
      new T.BoxGeometry(3.8, 0.1, 1.8),
      new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 })
    );
    tray.castShadow = true;
    ctrlGroup.add(tray);

    // Raspberry Pi 5 Green PCB
    const piBoard = new T.Mesh(
      new T.BoxGeometry(1.45, 0.07, 0.96),
      new T.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45 })
    );
    piBoard.position.set(-0.95, 0.1, 0);
    ctrlGroup.add(piBoard);

    // Silver Active Cooler heatsink
    const cooler = new T.Mesh(
      new T.BoxGeometry(0.52, 0.18, 0.52),
      new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 })
    );
    cooler.position.set(-1.02, 0.2, 0.05);
    ctrlGroup.add(cooler);

    // 40-pin GPIO Header
    const gpio = new T.Mesh(
      new T.BoxGeometry(0.95, 0.12, 0.14),
      new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    gpio.position.set(-0.95, 0.18, -0.36);
    ctrlGroup.add(gpio);

    // Status LEDs on Pi (Power green, WS link cyan, I2C TX amber)
    const ledGeo = new T.SphereGeometry(0.045, 10, 10);
    const pwrLed = new T.Mesh(ledGeo, new T.MeshBasicMaterial({ color: 0x22c55e }));
    pwrLed.position.set(-1.55, 0.16, 0.32);
    ctrlGroup.add(pwrLed);

    this.piLedWs = new T.Mesh(ledGeo, new T.MeshBasicMaterial({ color: 0x38bdf8 }));
    this.piLedWs.position.set(-1.38, 0.16, 0.32);
    ctrlGroup.add(this.piLedWs);

    this.piLedI2c = new T.Mesh(ledGeo, new T.MeshBasicMaterial({ color: 0x64748b }));
    this.piLedI2c.position.set(-1.21, 0.16, 0.32);
    ctrlGroup.add(this.piLedI2c);

    // Blue PCA9685 16-Channel PWM Servo Driver Board
    const pcaBoard = new T.Mesh(
      new T.BoxGeometry(1.05, 0.07, 0.65),
      new T.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 })
    );
    pcaBoard.position.set(0.42, 0.1, -0.08);
    ctrlGroup.add(pcaBoard);

    // Red TB6612FNG Dual Motor Driver Breakout
    const motorBoard = new T.Mesh(
      new T.BoxGeometry(0.62, 0.07, 0.56),
      new T.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 })
    );
    motorBoard.position.set(1.42, 0.1, -0.08);
    ctrlGroup.add(motorBoard);

    // CSI Camera Ribbon Cable from Hood to Pi 5
    const ribbonPts = [
      new T.Vector3(CAMERA_X, BELT_TOP_Y + 1.9, -0.2),
      new T.Vector3(CAMERA_X, BELT_TOP_Y + 1.9, -1.45),
      new T.Vector3(-2.55, 1.85, -2.1),
      new T.Vector3(-2.55, 1.62, -2.45)
    ];
    const ribbonCurve = new T.CatmullRomCurve3(ribbonPts);
    const ribbonMesh = new T.Mesh(
      new T.TubeGeometry(ribbonCurve, 20, 0.035, 6, false),
      new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
    );
    this.scene.add(ribbonMesh);

    // Signal Conduit Rail running from PCA9685 along back of conveyor to all 3 servos
    const conduit = new T.Mesh(
      new T.BoxGeometry(7.2, 0.07, 0.09),
      new T.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 })
    );
    conduit.position.set(2.2, 1.54, -1.68);
    this.scene.add(conduit);

    const piLbl = this._makeLabelSprite('RASPBERRY PI 5 + PCA9685', '#0f172a', '#38bdf8', '#bae6fd');
    piLbl.position.set(0, 1.05, 0);
    ctrlGroup.add(piLbl);

    this.scene.add(ctrlGroup);
  }

  _buildDiverterGatesAndChutes() {
    const T = this.THREE;
    const lotKeys = ['lot1', 'lot2', 'lot3'];
    this.gates = [];

    GATE_X.forEach((gx, idx) => {
      const lotKey = lotKeys[idx];
      const col = LOT_COLORS[lotKey].hex;

      // Servo Motor Housing (MG996R) mounted on back rail at upstream hinge (gx - 0.72, z = -1.36)
      const servoBody = new T.Mesh(
        new T.BoxGeometry(0.42, 0.44, 0.28),
        new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.35 })
      );
      servoBody.position.set(gx - 0.72, BELT_TOP_Y + 0.22, -1.36);
      servoBody.castShadow = true;
      this.scene.add(servoBody);

      // Colored status cap on servo
      const cap = new T.Mesh(
        new T.CylinderGeometry(0.11, 0.11, 0.12, 14),
        new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3 })
      );
      cap.position.set(gx - 0.72, BELT_TOP_Y + 0.48, -1.36);
      this.scene.add(cap);

      // Pivoting Aluminum Sweeper Paddle hinged upstream at (gx - 0.72, z = -1.16)
      // At 0° (REST): lies flush along back rail pointing toward +X.
      // At +52° (OPEN): swings diagonally downstream toward +Z front chute, guiding leaves smoothly off belt!
      const pivot = new T.Group();
      pivot.position.set(gx - 0.72, BELT_TOP_Y + 0.2, -1.16);

      const armLength = 2.42;
      const paddle = new T.Mesh(
        new T.BoxGeometry(armLength, 0.28, 0.08),
        new T.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.3 })
      );
      paddle.position.set(armLength / 2, 0, 0);
      paddle.castShadow = true;
      pivot.add(paddle);

      // Colored silicone bumper strip on front face of paddle
      const bumper = new T.Mesh(
        new T.BoxGeometry(armLength, 0.1, 0.1),
        new T.MeshStandardMaterial({ color: col, roughness: 0.5 })
      );
      bumper.position.set(armLength / 2, -0.09, 0.02);
      pivot.add(bumper);

      this.scene.add(pivot);

      this.gates.push({
        chIndex: idx,
        lotKey,
        xPos: gx,
        pivot,
        currentAngle: 0,
        targetAngle: 0
      });

      // Angled Side Slide Chute on front (+Z) side aligned with paddle sweep exit
      const chute = new T.Mesh(
        new T.BoxGeometry(1.55, 0.06, 1.5),
        new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.35 })
      );
      chute.position.set(gx + 0.25, BELT_TOP_Y - 0.44, 1.85);
      chute.rotation.x = 0.52;
      chute.receiveShadow = true;
      this.scene.add(chute);

      // Side guide rails on chute
      [-0.76, 0.76].forEach((dx) => {
        const lip = new T.Mesh(
          new T.BoxGeometry(0.06, 0.22, 1.52),
          new T.MeshStandardMaterial({ color: col, roughness: 0.45 })
        );
        lip.position.set(gx + 0.25 + dx, BELT_TOP_Y - 0.34, 1.85);
        lip.rotation.x = 0.52;
        this.scene.add(lip);
      });
    });
  }

  _buildCollectionBoxes() {
    const T = this.THREE;
    const slotConfigs = [
      { key: 'lot1', x: GATE_X[0] + 0.25, z: 3.15, label: 'BOX 1 · LOT 1', color: LOT_COLORS.lot1.hex, css: LOT_COLORS.lot1.css },
      { key: 'lot2', x: GATE_X[1] + 0.25, z: 3.15, label: 'BOX 2 · LOT 2', color: LOT_COLORS.lot2.hex, css: LOT_COLORS.lot2.css },
      { key: 'lot3', x: GATE_X[2] + 0.25, z: 3.15, label: 'BOX 3 · LOT 3', color: LOT_COLORS.lot3.hex, css: LOT_COLORS.lot3.css },
      { key: 'reject', x: MAIN_BELT_END_X + 1.65, z: 0.0, label: 'RETURN / REJECT', color: LOT_COLORS.reject.hex, css: LOT_COLORS.reject.css }
    ];

    slotConfigs.forEach((cfg) => {
      const slotGroup = new T.Group();
      slotGroup.position.set(cfg.x, 0.06, cfg.z);

      // Glowing floor target pad (always visible even when operator removes the box!)
      const pad = new T.Mesh(
        new T.BoxGeometry(1.9, 0.04, 1.75),
        new T.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.color,
          emissiveIntensity: 0.18,
          roughness: 0.7
        })
      );
      pad.position.y = 0.02;
      pad.receiveShadow = true;
      pad.userData = { interactType: 'box-slot', slotKey: cfg.key, label: `Click to Place/Empty ${cfg.label}` };
      slotGroup.add(pad);
      this.clickableTargets.push(pad);

      // Open-top industrial collection crate
      const crateGroup = new T.Group();
      const wallMat = new T.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.65,
        metalness: 0.15
      });
      const trimMat = new T.MeshStandardMaterial({ color: cfg.color, roughness: 0.45 });

      const bottom = new T.Mesh(new T.BoxGeometry(1.72, 0.08, 1.56), wallMat);
      bottom.position.y = 0.08;
      bottom.receiveShadow = true;
      crateGroup.add(bottom);

      // 4 walls
      const fBackGeo = new T.BoxGeometry(1.72, 0.85, 0.08);
      const lRightGeo = new T.BoxGeometry(0.08, 0.85, 1.56);
      [
        [fBackGeo, 0, 0.5, 0.74],
        [fBackGeo, 0, 0.5, -0.74],
        [lRightGeo, -0.82, 0.5, 0],
        [lRightGeo, 0.82, 0.5, 0]
      ].forEach(([geo, wx, wy, wz]) => {
        const w = new T.Mesh(geo, wallMat);
        w.position.set(wx, wy, wz);
        w.castShadow = true;
        w.receiveShadow = true;
        crateGroup.add(w);
      });

      // Colored top rim
      const rimFront = new T.Mesh(new T.BoxGeometry(1.78, 0.1, 0.12), trimMat);
      rimFront.position.set(0, 0.94, 0.74);
      crateGroup.add(rimFront);
      const rimBack = new T.Mesh(new T.BoxGeometry(1.78, 0.1, 0.12), trimMat);
      rimBack.position.set(0, 0.94, -0.74);
      crateGroup.add(rimBack);

      // Click hit target for crate
      const crateHit = new T.Mesh(
        new T.BoxGeometry(1.8, 1.0, 1.65),
        new T.MeshBasicMaterial({ visible: false })
      );
      crateHit.position.set(0, 0.52, 0);
      crateHit.userData = { interactType: 'box-slot', slotKey: cfg.key, label: `Click to swap/empty ${cfg.label}` };
      crateGroup.add(crateHit);
      this.clickableTargets.push(crateHit);

      // Group for stacked collected leaves inside this box
      const fillGroup = new T.Group();
      crateGroup.add(fillGroup);

      slotGroup.add(crateGroup);

      const lbl = this._makeLabelSprite(cfg.label, '#0f172a', cfg.css, '#f8fafc');
      lbl.position.set(0, 1.48, 0.65);
      slotGroup.add(lbl);

      this.scene.add(slotGroup);

      this.boxSlots3D[cfg.key] = {
        group: slotGroup,
        crateGroup,
        pad,
        fillGroup,
        x: cfg.x,
        z: cfg.z
      };
    });
  }

  /* ------------------------------------------------------------------------
     INTERACTION & CAMERA CONTROLS
     ------------------------------------------------------------------------ */
  _wirePointerInteraction() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
      this._isDragging = false;
    });

    dom.addEventListener('pointermove', (e) => {
      if (Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y) > 6) {
        this._isDragging = true;
      }
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableTargets, false);
      if (hits.length > 0) {
        const hitData = hits[0].object.userData;
        dom.style.cursor = 'pointer';
        if (this.cb.onHoverHint) this.cb.onHoverHint(hitData.label);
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
        const hitData = hits[0].object.userData;
        if (hitData.interactType === 'box-slot' && this.cb.onBoxClick3D) {
          this.cb.onBoxClick3D(hitData.slotKey);
        } else if (hitData.interactType === 'hopper' && this.cb.onHopperClick3D) {
          this.cb.onHopperClick3D();
        }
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

  setCameraPreset(presetName) {
    const preset = CAM_PRESETS[presetName];
    if (!preset || !this.camera || !this.controls) return;
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos: new this.THREE.Vector3(...preset.pos),
      startTarget: this.controls.target.clone(),
      endTarget: new this.THREE.Vector3(...preset.target),
      progress: 0
    };
  }

  /* ------------------------------------------------------------------------
     PUBLIC CONTROL API (CALLED BY SIM-CONTROLLER)
     ------------------------------------------------------------------------ */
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
    this._log(isRunning ? '[MOTOR] TB6612FNG ChA+ChB ON — Conveyor & Singulator running' : '[MOTOR] Conveyor belt PAUSED', 'ok');
    this._emitState();
  }

  setProcessMode(mode) {
    this.processMode = mode;
    // Clear scheduled gate triggers when switching mode
    this.scheduledActions = [];
    this.gates.forEach((g) => {
      g.targetAngle = this.config.GATE_REST_ANGLE;
    });
    this._log(
      mode === 'learning'
        ? '[MODE] Switched to Phase 1: AI Learning Process (gates locked retracted, exit to Return Box)'
        : '[MODE] Switched to Phase 2: AI Sorting Process (auto diverter gates enabled)',
      'ws'
    );
    this._emitState();
  }

  setTrainTarget(lotId) {
    this.trainTarget = lotId;
    this._log(`[AI] LeafSort Vision active training target -> ${lotId.toUpperCase()}`, 'ws');
    this._emitState();
  }

  quickTrainAI() {
    this.trainingSamples = { lot1: 10, lot2: 10, lot3: 10 };
    this._log('[AI] Quick-loaded 30 tobacco leaf MobileNet v2 embeddings (Lot 1/2/3 ready)', 'ok');
    this._emitState();
  }

  applyConfig(newCfg) {
    this.config = { ...this.config, ...newCfg };
    this._log(
      `[CFG] Live code applied: speed=${this.config.BELT_SPEED_CM_S}cm/s, gap=${this.config.SINGULATOR_GAP_MS}ms, offset=${this.config.GATE_TIMING_OFFSET_MS}ms`,
      'ok'
    );
    this._emitState();
  }

  loadCrate(crateType) {
    const batch = [];
    if (crateType === 'mixed') {
      const pool = ['lot1', 'lot2', 'lot3'];
      for (let i = 0; i < 15; i++) {
        batch.push(pool[i % 3]);
      }
      // Deterministic-feeling shuffle so mixed batch looks realistic
      for (let i = batch.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [batch[i], batch[j]] = [batch[j], batch[i]];
      }
    } else {
      for (let i = 0; i < 10; i++) batch.push(crateType);
    }

    this.hopperQueue.push(...batch);
    this._rebuildHopperVisuals();
    this._log(`[OP] Poured ${batch.length} ${crateType.toUpperCase()} leaves into Singulator Hopper (queue: ${this.hopperQueue.length})`, 'ok');

    // Auto-start conveyor when operator loads leaves so user gets immediate motion feedback
    if (!this.running) {
      this.running = true;
      this._log('[MOTOR] Auto-started conveyor belt for loaded batch', 'ok');
    }
    this._emitState();
  }

  dropSingleLeaf(grade) {
    const g = grade || (this.processMode === 'learning' ? this.trainTarget : ['lot1', 'lot2', 'lot3'][Math.floor(Math.random() * 3)]);
    this.hopperQueue.unshift(g);
    this._rebuildHopperVisuals();
    if (!this.running) this.running = true;
    this._spawnLeafFromHopper(true);
    this._emitState();
  }

  toggleBoxPresence(slotKey) {
    const box = this.boxes[slotKey];
    const slot3D = this.boxSlots3D[slotKey];
    if (!box || !slot3D) return;
    box.present = !box.present;
    slot3D.crateGroup.visible = box.present;
    this._log(
      box.present
        ? `[OP] Placed collection box at station ${slotKey.toUpperCase()}`
        : `[OP] Removed collection box at ${slotKey.toUpperCase()} — warning: leaves diverted here will spill!`,
      box.present ? 'ok' : 'warn'
    );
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
    this._log(`[OP] Swapped / emptied ${slotKey.toUpperCase()} box`, 'ok');
    this._emitState();
  }

  resetSimulation() {
    this.running = false;
    this.hopperQueue = [];
    this._rebuildHopperVisuals();
    this.leaves.forEach((l) => this.scene.remove(l.mesh));
    this.leaves = [];
    this.spilledLeaves.forEach((m) => this.scene.remove(m));
    this.spilledLeaves = [];
    this.pulses.forEach((p) => this.scene.remove(p.mesh));
    this.pulses = [];
    this.scheduledActions = [];
    this.gates.forEach((g) => {
      g.currentAngle = 0;
      g.targetAngle = 0;
      g.pivot.rotation.y = 0;
    });
    ['lot1', 'lot2', 'lot3', 'reject'].forEach((k) => this.emptyBox(k));
    this.stats = { scanned: 0, sortedCorrect: 0, sortedWrong: 0, rejected: 0, spilled: 0 };
    this.drawPipStandby();
    this._log('[SYS] Simulation reset — belt stopped & all boxes cleared', 'ws');
    this._emitState();
  }

  /* ------------------------------------------------------------------------
     HOPPER, LEAVES & SIGNAL PULSES
     ------------------------------------------------------------------------ */
  _rebuildHopperVisuals() {
    if (!this.hopperGroup || !this.leafGeometry) return;
    this.hopperVisualMeshes.forEach((m) => this.hopperGroup.remove(m));
    this.hopperVisualMeshes = [];

    const count = Math.min(18, this.hopperQueue.length);
    for (let i = 0; i < count; i++) {
      const grade = this.hopperQueue[i];
      const mesh = new this.THREE.Mesh(this.leafGeometry, this.leafMaterials[grade]);
      mesh.scale.set(0.85, 1, 0.85);
      mesh.position.set(
        -0.45 + (i % 3) * 0.28 + (Math.random() - 0.5) * 0.08,
        0.16 + Math.floor(i / 3) * 0.06,
        ((i % 5) - 2) * 0.26
      );
      mesh.rotation.y = (i * 0.7) % Math.PI;
      mesh.rotation.z = -0.24;
      this.hopperGroup.add(mesh);
      this.hopperVisualMeshes.push(mesh);
    }
  }

  _spawnLeafFromHopper(forceImmediate = false) {
    if (!this.hopperQueue.length || !this.leafGeometry) return;
    const gapSec = Math.max(0.18, this.config.SINGULATOR_GAP_MS / 1000);
    if (!forceImmediate && this.simTime - this.lastFeedTime < gapSec) return;

    const trueLot = this.hopperQueue.shift();
    this.lastFeedTime = this.simTime;
    this._rebuildHopperVisuals();

    const mesh = new this.THREE.Mesh(this.leafGeometry, this.leafMaterials[trueLot]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const lateralJitter = (Math.random() - 0.5) * 0.34;
    mesh.position.set(-6.75, 1.94, lateralJitter);
    mesh.rotation.y = (Math.random() - 0.5) * 0.35;
    this.scene.add(mesh);

    // Realistic tobacco leaf uniformity based on grade
    const baseUnif = trueLot === 'lot1' ? 86 : trueLot === 'lot2' ? 68 : 46;
    const uniformity = Math.max(25, Math.min(98, Math.round(baseUnif + (Math.random() - 0.5) * 20)));

    this.leaves.push({
      id: this.nextLeafId++,
      trueLot,
      uniformity,
      mesh,
      phase: 'feeder', // 'feeder' | 'belt' | 'chute' | 'exit' | 'done'
      irTriggered: false,
      captured: false,
      predictedLot: null,
      confidence: 0,
      chuteIndex: -1,
      chuteProgress: 0,
      chuteStart: null
    });
  }

  _spawnSignalPulse(startVec, endVec, colorHex, duration = 0.24) {
    const T = this.THREE;
    const mesh = new T.Mesh(
      new T.SphereGeometry(0.095, 10, 10),
      new T.MeshBasicMaterial({ color: colorHex })
    );
    mesh.position.copy(startVec);
    this.scene.add(mesh);
    this.pulses.push({
      mesh,
      start: startVec.clone(),
      end: endVec.clone(),
      t: 0,
      duration
    });
  }

  /* ------------------------------------------------------------------------
     VISION INSPECTION + PYTHON DECISION PIPELINE
     ------------------------------------------------------------------------ */
  _onIRTriggered(leaf) {
    leaf.irTriggered = true;
    this._log(`[IR] GPIO17 beam broken by Leaf #${leaf.id} — waiting ${this.config.CAPTURE_DELAY_MS}ms for camera center`, 'ws');

    // Visual pulse from IR sensor to Raspberry Pi 5
    this._spawnSignalPulse(
      new this.THREE.Vector3(IR_SENSOR_X, BELT_TOP_Y + 0.14, -1.26),
      new this.THREE.Vector3(-2.5, 1.65, -2.5),
      0xef4444,
      0.16
    );

    const captureAt = this.simTime + Math.max(0, this.config.CAPTURE_DELAY_MS / 1000);
    this.scheduledActions.push({
      at: captureAt,
      fn: () => this._captureAndInspectLeaf(leaf)
    });
  }

  _captureAndInspectLeaf(leaf) {
    if (leaf.phase !== 'belt') return;
    leaf.captured = true;
    this.cameraFlashUntil = this.simTime + 0.14;
    this.stats.scanned++;

    // Optional Stop-and-Snap mode pauses belt briefly while taking sharp photo
    if (this.config.MODE_PAUSE_ON_CAPTURE) {
      this.pauseBeltUntil = this.simTime + 0.26;
    }

    // Check physical capture quality!
    // 1) Framing offset from CAMERA_X (if CAPTURE_DELAY_MS was badly edited)
    const framingOffsetCm = Math.abs(leaf.mesh.position.x - CAMERA_X) * UNIT_CM;
    const offCenter = framingOffsetCm > 7.5;

    // 2) Double-leaf clumping (if SINGULATOR_GAP_MS is too short, another leaf is also inside the 16 cm camera ROI!)
    const overlapping = this.leaves.some(
      (other) => other.id !== leaf.id && other.phase === 'belt' && Math.abs(other.mesh.position.x - CAMERA_X) < 1.15
    );

    // 3) Motion blur (if BELT_SPEED_CM_S > 42 and not in stop-and-snap mode)
    const motionBlur = !this.config.MODE_PAUSE_ON_CAPTURE && this.config.BELT_SPEED_CM_S > 42;

    // Visual pulse from Pi Camera -> Raspberry Pi 5
    this._spawnSignalPulse(
      new this.THREE.Vector3(CAMERA_X, BELT_TOP_Y + 1.85, 0),
      new this.THREE.Vector3(-2.55, 1.65, -2.5),
      0x38bdf8,
      0.18
    );

    if (this.processMode === 'learning') {
      // PHASE 1: LEARNING PROCESS — capture MobileNet embedding into active trainTarget
      if (overlapping) {
        this._drawPipCapture(leaf, 'DOUBLE LEAF!', 0.42, { offCenter, overlapping, motionBlur });
        this._log(`[AI WARN] Leaf #${leaf.id} overlapped under lens! Increase SINGULATOR_GAP_MS for clean training data.`, 'warn');
      } else {
        this.trainingSamples[this.trainTarget] = Math.min(20, (this.trainingSamples[this.trainTarget] || 0) + 1);
        const mismatch = leaf.trueLot !== this.trainTarget;
        this._drawPipCapture(
          leaf,
          `SAVED → ${this.trainTarget.toUpperCase()}`,
          mismatch ? 0.61 : 0.96,
          { offCenter, overlapping, motionBlur, training: true }
        );
        this._log(
          mismatch
            ? `[AI WARN] Captured ${leaf.trueLot.toUpperCase()} leaf while labeled as ${this.trainTarget.toUpperCase()}! Switch Train Label.`
            : `[AI TRAIN] Added sample #${this.trainingSamples[this.trainTarget]} to ${this.trainTarget.toUpperCase()} (${leaf.uniformity}% uniformity)`,
          mismatch ? 'warn' : 'ok'
        );
      }
      this._emitState();
      return;
    }

    // PHASE 2: AI SORTING PROCESS
    // Accuracy depends on whether this lot was trained in Phase 1 + capture conditions!
    const trainedCount = this.trainingSamples[leaf.trueLot] || 0;
    const totalTrainedLots = ['lot1', 'lot2', 'lot3'].filter((k) => (this.trainingSamples[k] || 0) >= 3).length;

    let predictedLot = leaf.trueLot;
    let conf = 0.92 + (Math.random() - 0.5) * 0.08;

    if (totalTrainedLots === 0) {
      // Completely untrained model! Random low confidence
      predictedLot = ['lot1', 'lot2', 'lot3'][Math.floor(Math.random() * 3)];
      conf = 0.36 + Math.random() * 0.24;
    } else if (trainedCount < 3) {
      // This specific lot was never trained -> confuses it with one of the trained lots
      const trainedKeys = ['lot1', 'lot2', 'lot3'].filter((k) => (this.trainingSamples[k] || 0) >= 3);
      predictedLot = trainedKeys[Math.floor(Math.random() * trainedKeys.length)];
      conf = 0.52 + Math.random() * 0.22;
    }

    if (motionBlur) {
      conf -= 0.24;
      if (Math.random() < 0.25) predictedLot = ['lot1', 'lot2', 'lot3'][Math.floor(Math.random() * 3)];
    }
    if (overlapping) {
      conf -= 0.30;
    }
    if (offCenter) {
      conf -= 0.28;
    }
    conf = Math.max(0.18, Math.min(0.99, Number(conf.toFixed(2))));

    leaf.predictedLot = predictedLot;
    leaf.confidence = conf;

    // Run USER'S LIVE PYTHON route_leaf(lot, confidence, uniformity) function!
    let targetRoute = null;
    try {
      targetRoute = this.config.routeLeafFn(predictedLot, conf, leaf.uniformity);
    } catch (err) {
      this._log(`[PY ERR] route_leaf() raised: ${err.message}`, 'err');
      targetRoute = null;
    }

    const qualityTag = overlapping ? 'CLUMP!' : motionBlur ? 'BLUR!' : offCenter ? 'OFF-CTR!' : null;
    this._drawPipCapture(
      leaf,
      qualityTag ? `${qualityTag} ${predictedLot.toUpperCase()}` : (targetRoute ? targetRoute.toUpperCase() : 'REJECT'),
      conf,
      { offCenter, overlapping, motionBlur }
    );

    if (!targetRoute || !this.config.LOT_TO_CHANNEL || this.config.LOT_TO_CHANNEL[targetRoute] === undefined) {
      this._log(
        `[WS -> PI] Leaf #${leaf.id}: ${predictedLot.toUpperCase()} (${Math.round(conf * 100)}%, unif ${leaf.uniformity}%) -> REJECT BIN`,
        'warn'
      );
      this._emitState();
      return;
    }

    const channel = Number(this.config.LOT_TO_CHANNEL[targetRoute]);
    const gateObj = this.gates[channel];
    if (!gateObj) {
      this._log(`[PI WARN] Invalid servo channel ${channel} for ${targetRoute}`, 'err');
      return;
    }

    // Distance read directly from user's editable GATE_POSITIONS_CM!
    const distCm = Number(
      (this.config.GATE_POSITIONS_CM && this.config.GATE_POSITIONS_CM[targetRoute]) ??
      (gateObj.xPos - CAMERA_X) * UNIT_CM
    );
    const speedCmS = Math.max(2, this.config.BELT_SPEED_CM_S);
    const pauseExtraSec = this.config.MODE_PAUSE_ON_CAPTURE ? 0.26 : 0;
    const travelSec = distCm / speedCmS;
    const leadSec = 0.14; // open servo slightly ahead so paddle is positioned when leaf tip reaches it
    const offsetSec = (this.config.GATE_TIMING_OFFSET_MS || 0) / 1000;
    const openAt = this.simTime + Math.max(0.02, travelSec - leadSec + offsetSec + pauseExtraSec);
    const holdSec = Math.max(0.08, (this.config.GATE_HOLD_MS || 500) / 1000);

    this._log(
      `[WS -> PI] Leaf #${leaf.id} (${predictedLot.toUpperCase()} ${Math.round(conf * 100)}%) -> PCA9685 Ch${channel} in ${Math.round((openAt - this.simTime) * 1000)}ms (hold ${this.config.GATE_HOLD_MS}ms)`,
      'ws'
    );

    // Pulse Pi -> PCA9685
    this._spawnSignalPulse(
      new this.THREE.Vector3(-2.5, 1.62, -2.5),
      new this.THREE.Vector3(-1.18, 1.62, -2.58),
      LOT_COLORS[targetRoute]?.hex || 0xf59e0b,
      0.16
    );

    // Schedule Servo Open
    this.scheduledActions.push({
      at: openAt,
      fn: () => {
        gateObj.targetAngle = this.config.GATE_OPEN_ANGLE;
        if (this.piLedI2c) this.piLedI2c.material.color.setHex(0xf59e0b);
        this._spawnSignalPulse(
          new this.THREE.Vector3(-1.18, 1.62, -2.5),
          new this.THREE.Vector3(gateObj.xPos - 0.72, BELT_TOP_Y + 0.48, -1.36),
          LOT_COLORS[targetRoute]?.hex || 0xf59e0b,
          0.16
        );
      }
    });

    // Schedule Servo Close
    this.scheduledActions.push({
      at: openAt + holdSec,
      fn: () => {
        gateObj.targetAngle = this.config.GATE_REST_ANGLE;
        if (this.piLedI2c) this.piLedI2c.material.color.setHex(0x64748b);
      }
    });

    this._emitState();
  }

  /* ------------------------------------------------------------------------
     PICTURE-IN-PICTURE OVERHEAD CAMERA RENDERER
     ------------------------------------------------------------------------ */
  drawPipStandby() {
    if (!this.pipCtx) return;
    const ctx = this.pipCtx;
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, 160, 112);

    // Belt texture background
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let x = 0; x < 160; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 8, 56);
      ctx.lineTo(x, 112);
      ctx.stroke();
    }

    this._drawPipReticle(ctx, '#64748b');
    if (this.cb.onPipUpdate) this.cb.onPipUpdate('STANDBY', 'IR Ready', '');
  }

  _drawPipReticle(ctx, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const x = 44, y = 20, w = 72, h = 72, c = 12;
    ctx.beginPath();
    ctx.moveTo(x, y + c); ctx.lineTo(x, y); ctx.lineTo(x + c, y);
    ctx.moveTo(x + w - c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + c);
    ctx.moveTo(x, y + h - c); ctx.lineTo(x, y + h); ctx.lineTo(x + c, y + h);
    ctx.moveTo(x + w - c, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - c);
    ctx.stroke();
  }

  _drawPipCapture(leaf, label, conf, flags = {}) {
    if (!this.pipCtx) return;
    const ctx = this.pipCtx;
    ctx.fillStyle = '#11161f';
    ctx.fillRect(0, 0, 160, 112);

    // Subtle belt lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    for (let x = 0; x < 160; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 6, 56);
      ctx.lineTo(x, 112);
      ctx.stroke();
    }

    const offsetPx = Math.max(-46, Math.min(46, (leaf.mesh.position.x - CAMERA_X) * 28));
    const drawLeaf2D = (cx, cy, grade, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(leaf.mesh.rotation.y * 0.6);
      const col = LOT_COLORS[grade] || LOT_COLORS.lot1;
      ctx.fillStyle = col.leafBase;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col.leafDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();
      ctx.restore();
    };

    if (flags.motionBlur) {
      drawLeaf2D(80 + offsetPx - 10, 56, leaf.trueLot, 0.35);
      drawLeaf2D(80 + offsetPx + 10, 56, leaf.trueLot, 0.35);
    }
    drawLeaf2D(80 + offsetPx, 56, leaf.trueLot, 1);

    if (flags.overlapping) {
      drawLeaf2D(80 + offsetPx - 28, 44, 'lot2', 0.9);
    }

    const reticleColor = flags.overlapping || flags.motionBlur || flags.offCenter
      ? '#ef4444'
      : (LOT_COLORS[leaf.predictedLot || this.trainTarget]?.css || '#10b981');
    this._drawPipReticle(ctx, reticleColor);

    const cls = flags.overlapping || flags.motionBlur || flags.offCenter
      ? 'warn'
      : (leaf.predictedLot || this.trainTarget);
    if (this.cb.onPipUpdate) {
      this.cb.onPipUpdate(label, `${Math.round(conf * 100)}% · U${leaf.uniformity}%`, cls);
    }
  }

  /* ------------------------------------------------------------------------
     DEPOSITING LEAVES INTO BOXES OR SPILLING ON FLOOR
     ------------------------------------------------------------------------ */
  _depositLeaf(leaf, slotKey) {
    const T = this.THREE;
    const box = this.boxes[slotKey];
    const slot3D = this.boxSlots3D[slotKey];

    // Remove traveling mesh
    this.scene.remove(leaf.mesh);
    leaf.phase = 'done';

    const isSpill = !box.present || box.leaves.length >= box.capacity;
    if (isSpill) {
      this.stats.spilled++;
      const spillMesh = new T.Mesh(this.leafGeometry, this.leafMaterials[leaf.trueLot]);
      spillMesh.scale.set(0.9, 1, 0.9);
      spillMesh.position.set(
        slot3D.x + (Math.random() - 0.5) * 1.4,
        0.09,
        slot3D.z + (box.present ? 1.15 : (Math.random() - 0.5) * 1.2)
      );
      spillMesh.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(spillMesh);
      this.spilledLeaves.push(spillMesh);
      if (this.spilledLeaves.length > 35) {
        this.scene.remove(this.spilledLeaves.shift());
      }
      this._log(
        !box.present
          ? `[SPILL] Leaf #${leaf.id} fell on the floor! Place box at station ${slotKey.toUpperCase()}.`
          : `[FULL] ${slotKey.toUpperCase()} box is FULL (${box.capacity}/${box.capacity})! Empty/swap it.`,
        'err'
      );
      this._emitState();
      return;
    }

    // Store leaf neatly stacked inside the collection box
    box.leaves.push(leaf.trueLot);
    if (slotKey === 'reject') {
      if (this.processMode === 'sorting') this.stats.rejected++;
    } else if (slotKey === leaf.trueLot) {
      box.correct++;
      this.stats.sortedCorrect++;
    } else {
      box.wrong++;
      this.stats.sortedWrong++;
      this._log(
        `[MISROUTED] ${leaf.trueLot.toUpperCase()} leaf landed in ${slotKey.toUpperCase()} box! Check code/timing.`,
        'err'
      );
    }

    const idx = box.leaves.length - 1;
    const stacked = new T.Mesh(this.leafGeometry, this.leafMaterials[leaf.trueLot]);
    stacked.scale.set(0.84, 1, 0.84);
    stacked.position.set(
      ((idx % 3) - 1) * 0.28 + (Math.random() - 0.5) * 0.1,
      0.16 + Math.floor(idx / 3) * 0.085,
      ((idx % 2) - 0.5) * 0.34
    );
    stacked.rotation.y = (idx * 1.15) % Math.PI;
    slot3D.fillGroup.add(stacked);

    this._emitState();
  }

  /* ------------------------------------------------------------------------
     MAIN ANIMATION & PHYSICS LOOP
     ------------------------------------------------------------------------ */
  _animate(now) {
    if (this.disposed) return;
    this._rafId = requestAnimationFrame((ts) => this._animate(ts));
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastRafTs) / 1000));
    this._lastRafTs = now;

    if (!this.active) return;

    // Smooth camera preset transitions
    if (this.camAnim) {
      this.camAnim.progress = Math.min(1, this.camAnim.progress + dt * 2.8);
      const t = 1 - Math.pow(1 - this.camAnim.progress, 3);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, t);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, t);
      if (this.camAnim.progress >= 1) this.camAnim = null;
    }

    this.controls.update();

    if (this.running) {
      this._stepPhysics(dt);
    }

    // Update camera flash & IR beam visuals
    if (this.flashLight) {
      this.flashLight.intensity = this.simTime < this.cameraFlashUntil ? 5.5 : 0;
    }
    if (this.irBeamMesh) {
      this.irBeamMesh.material.color.setHex(this.irBeamBroken ? 0xfef08a : 0xef4444);
      this.irBeamMesh.scale.set(this.irBeamBroken ? 2.1 : 1, 1, this.irBeamBroken ? 2.1 : 1);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _stepPhysics(dt) {
    this.simTime += dt;

    // Run due scheduled actions (camera captures & servo actuations)
    const remaining = [];
    for (const act of this.scheduledActions) {
      if (this.simTime >= act.at) {
        act.fn();
      } else {
        remaining.push(act);
      }
    }
    this.scheduledActions = remaining;

    const beltPausedForSnap = this.simTime < this.pauseBeltUntil;
    const beltUnitsPerSec = beltPausedForSnap ? 0 : (this.config.BELT_SPEED_CM_S / UNIT_CM);
    const feedUnitsPerSec = beltUnitsPerSec * Math.max(0.15, Math.min(0.95, this.config.FEED_SPEED_RATIO || 0.42));

    // Animate conveyor belt textures
    if (this.beltTexture && beltUnitsPerSec > 0) {
      this.beltTexture.offset.x -= beltUnitsPerSec * dt * 0.65;
    }
    if (this.feedBeltTexture && feedUnitsPerSec > 0) {
      this.feedBeltTexture.offset.x -= feedUnitsPerSec * dt * 1.1;
    }

    // Vibrate infeed hopper subtly when feeding
    if (this.hopperGroup && this.hopperBasePos) {
      if (this.hopperQueue.length > 0 && !beltPausedForSnap) {
        this.hopperGroup.position.x = this.hopperBasePos.x + Math.sin(this.simTime * 52) * 0.022;
        this.hopperGroup.position.y = this.hopperBasePos.y + Math.cos(this.simTime * 68) * 0.012;
      } else {
        this.hopperGroup.position.copy(this.hopperBasePos);
      }
    }

    // Feed next leaf from singulator hopper according to SINGULATOR_GAP_MS
    if (!beltPausedForSnap && this.hopperQueue.length > 0) {
      this._spawnLeafFromHopper(false);
    }

    // Smooth MG996R servo kinematics (realistic ~0.16s per 60°)
    const servoSpeedDegPerSec = 360;
    for (const g of this.gates) {
      const diff = g.targetAngle - g.currentAngle;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), servoSpeedDegPerSec * dt);
      g.currentAngle += step;
      // Negative Y rotation swings the +X paddle forward across the belt (+Z) toward the front chute
      g.pivot.rotation.y = -this.THREE.MathUtils.degToRad(g.currentAngle);
    }

    // Move animated data signal pulses
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        this.scene.remove(p.mesh);
        this.pulses.splice(i, 1);
      } else {
        p.mesh.position.lerpVectors(p.start, p.end, p.t);
      }
    }

    // Advance leaves & physically test IR beam + Diverter Gate collisions!
    let beamHitNow = false;
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const leaf = this.leaves[i];
      const pos = leaf.mesh.position;

      if (leaf.phase === 'feeder') {
        pos.x += feedUnitsPerSec * dt;
        // Drop onto main faster conveyor at transfer roller x = -5.05
        if (pos.x >= -5.05) {
          leaf.phase = 'belt';
          pos.y = BELT_TOP_Y + 0.03;
        }
      } else if (leaf.phase === 'belt') {
        pos.x += beltUnitsPerSec * dt;
        pos.y = BELT_TOP_Y + 0.03;

        // Check IR Break-Beam crossing
        if (Math.abs(pos.x - IR_SENSOR_X) < 0.48) {
          beamHitNow = true;
          if (!leaf.irTriggered) {
            this._onIRTriggered(leaf);
          }
        }

        // Physical collision check against all 3 Servo Diverter Paddles!
        for (const g of this.gates) {
          if (g.currentAngle >= 26) {
            // Check if leaf intersects the angled paddle across belt centerline
            if (pos.x >= g.xPos - 0.35 && pos.x <= g.xPos + 0.62) {
              leaf.phase = 'chute';
              leaf.chuteIndex = g.chIndex;
              leaf.chuteProgress = 0;
              leaf.chuteStart = pos.clone();
              break;
            }
          }
        }

        // Reached end of main conveyor belt -> glide down exit chute into Return / Reject bin
        if (leaf.phase === 'belt' && pos.x >= MAIN_BELT_END_X) {
          leaf.phase = 'exit';
          leaf.chuteProgress = 0;
          leaf.chuteStart = pos.clone();
        }
      } else if (leaf.phase === 'chute') {
        const slotKey = ['lot1', 'lot2', 'lot3'][leaf.chuteIndex];
        const slot3D = this.boxSlots3D[slotKey];
        leaf.chuteProgress += dt * 1.95;
        const p = Math.min(1, leaf.chuteProgress);
        pos.x = this.THREE.MathUtils.lerp(leaf.chuteStart.x, slot3D.x, p);
        pos.z = this.THREE.MathUtils.lerp(leaf.chuteStart.z, slot3D.z, p);
        pos.y = p < 0.65
          ? this.THREE.MathUtils.lerp(BELT_TOP_Y + 0.03, 0.92, p / 0.65)
          : this.THREE.MathUtils.lerp(0.92, 0.35, (p - 0.65) / 0.35);
        leaf.mesh.rotation.x = p * 0.45;
        if (p >= 1) {
          this._depositLeaf(leaf, slotKey);
          this.leaves.splice(i, 1);
        }
      } else if (leaf.phase === 'exit') {
        const slot3D = this.boxSlots3D.reject;
        leaf.chuteProgress += dt * 1.85;
        const p = Math.min(1, leaf.chuteProgress);
        pos.x = this.THREE.MathUtils.lerp(leaf.chuteStart.x, slot3D.x, p);
        pos.z = this.THREE.MathUtils.lerp(leaf.chuteStart.z, slot3D.z, p);
        pos.y = p < 0.6
          ? this.THREE.MathUtils.lerp(BELT_TOP_Y + 0.03, 0.95, p / 0.6)
          : this.THREE.MathUtils.lerp(0.95, 0.35, (p - 0.6) / 0.4);
        leaf.mesh.rotation.z = -p * 0.5;
        if (p >= 1) {
          this._depositLeaf(leaf, 'reject');
          this.leaves.splice(i, 1);
        }
      }
    }
    this.irBeamBroken = beamHitNow;
  }

  _log(message, level = 'info') {
    if (this.cb.onLog) this.cb.onLog(message, level);
  }

  _emitState() {
    if (!this.cb.onStateChange) return;
    const totalSorted = this.stats.sortedCorrect + this.stats.sortedWrong;
    const purity = totalSorted > 0 ? Math.round((this.stats.sortedCorrect / totalSorted) * 100) : null;
    const gapCm = Math.round(this.config.BELT_SPEED_CM_S * (this.config.SINGULATOR_GAP_MS / 1000));

    this.cb.onStateChange({
      running: this.running,
      processMode: this.processMode,
      trainTarget: this.trainTarget,
      trainingSamples: { ...this.trainingSamples },
      hopperCount: this.hopperQueue.length,
      beltSpeedCmS: this.config.BELT_SPEED_CM_S,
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
