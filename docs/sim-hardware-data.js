/**
 * LeafSort Vision — Hardware BOM (Model Names + Amazon & Official Links),
 * Raspberry Pi 5 Setup Guide, Interactive SVG Wiring Diagram, and Full Pi Python Code.
 */

export const HARDWARE_BOM = [
  {
    id: 'pi5',
    shortName: 'Raspberry Pi 5 + Cooler',
    category: 'Brain & Vision',
    model: 'Raspberry Pi 5 (4GB or 8GB) + Official 27W USB-C PSU + Active Cooler',
    qty: '1 kit',
    role: 'Runs Chromium (leaf-sorter-web) + pi_sorter_server.py WebSocket/GPIO daemon locally with zero lag.',
    pins: 'CAM/DISP 0 (CSI), GPIO 2/3 (I2C), GPIO 17 (IR), GPIO 18/13/23/24/25/5/6 (Motors), 27W USB-C',
    estCost: '~€95',
    wireColor: '#22c55e',
    cameraFocus: { pos: [-1.8, 3.8, -5.6], target: [-2.4, 1.65, -2.55] },
    amazonUrl: 'https://www.amazon.com/s?k=Raspberry+Pi+5+8GB+Starter+Kit+27W+PSU+Active+Cooler',
    vendorLabel: 'RaspberryPi.com',
    vendorUrl: 'https://www.raspberrypi.com/products/raspberry-pi-5/'
  },
  {
    id: 'camera',
    shortName: 'Pi Camera Module 3',
    category: 'Brain & Vision',
    model: 'Raspberry Pi Camera Module 3 (12MP Sony IMX708 Autofocus)',
    qty: '1',
    role: 'Overhead top-down inspection camera inside the LED hood. Sharp color fidelity for Virginie/Burley leaf grading.',
    pins: '15-pin MIPI CSI-2 connector -> 22-to-15p FPC ribbon -> Pi 5 CAM/DISP 0',
    estCost: '~€28',
    wireColor: '#f59e0b',
    cameraFocus: { pos: [-1.4, 4.9, 3.2], target: [-2.8, 3.4, 0.0] },
    amazonUrl: 'https://www.amazon.com/s?k=Raspberry+Pi+Camera+Module+3+IMX708',
    vendorLabel: 'RaspberryPi.com',
    vendorUrl: 'https://www.raspberrypi.com/products/camera-module-3/'
  },
  {
    id: 'csi_cable',
    shortName: 'Pi 5 CSI Ribbon Cable',
    category: 'Brain & Vision',
    model: 'Official Raspberry Pi 5 CSI Camera Cable (22-pin to 15-pin FPC, 300mm or 500mm)',
    qty: '1',
    role: 'REQUIRED for Pi 5: Pi 5 uses a narrower 22-pin CSI port than Camera Module 3’s 15-pin connector.',
    pins: 'Camera 15-pin CSI <-> Pi 5 22-pin CAM/DISP 0 (high-speed MIPI image bus)',
    estCost: '~€5',
    wireColor: '#fbbf24',
    cameraFocus: { pos: [-4.6, 4.6, -4.1], target: [-2.65, 2.7, -1.4] },
    amazonUrl: 'https://www.amazon.com/s?k=Raspberry+Pi+5+Camera+Cable+22+pin+to+15+pin+300mm',
    vendorLabel: 'Pi 5 CSI Docs',
    vendorUrl: 'https://www.raspberrypi.com/documentation/accessories/camera.html'
  },
  {
    id: 'pca9685',
    shortName: 'PCA9685 Servo Driver',
    category: 'Sorting Actuators',
    model: 'Adafruit PCA9685 16-Channel 12-bit PWM Servo Driver (I2C, 0x40)',
    qty: '1',
    role: 'Hardware-timed jitter-free PWM over I2C (GPIO 2/3) to control all 3 diverter servos cleanly.',
    pins: 'VCC=3.3V, SDA=GPIO2, SCL=GPIO3, V+=5V 6A Ext PSU, Ch0/1/2 -> Servos 1/2/3',
    estCost: '~€15',
    wireColor: '#38bdf8',
    cameraFocus: { pos: [-0.4, 3.6, -5.2], target: [-1.18, 1.62, -2.63] },
    amazonUrl: 'https://www.amazon.com/s?k=PCA9685+16+Channel+12-bit+PWM+Servo+Driver+I2C',
    vendorLabel: 'Adafruit #815',
    vendorUrl: 'https://www.adafruit.com/product/815'
  },
  {
    id: 'servos',
    shortName: '3× MG996R Servo Gates',
    category: 'Sorting Actuators',
    model: 'MG996R Metal-Gear High-Torque Servo (180°, 10–13 kg·cm) + 25T Aluminum Horns',
    qty: '3 (pack of 4)',
    role: 'Swings the 3 angled acrylic/aluminum diverter sweeper paddles across the conveyor for Lot 1, Lot 2 & Lot 3.',
    pins: 'PCA9685 Ch0 (Lot 1 @ 32 cm), Ch1 (Lot 2 @ 58 cm), Ch2 (Lot 3 @ 84 cm) · 50Hz PWM',
    estCost: '~€22',
    wireColor: '#10b981',
    cameraFocus: { pos: [3.2, 5.4, 5.8], target: [3.0, 1.8, -0.4] },
    amazonUrl: 'https://www.amazon.com/s?k=MG996R+Metal+Gear+Digital+Servo+180+Degree+4+Pack',
    vendorLabel: 'Servo Spec',
    vendorUrl: 'https://www.amazon.com/s?k=25T+Aluminum+Servo+Horn+Arm+MG996R'
  },
  {
    id: 'tb6612',
    shortName: 'TB6612FNG Motor Driver',
    category: 'Conveyor & Singulator',
    model: 'Pololu / SparkFun TB6612FNG Dual DC Motor Driver (3.3V Logic, MOSFET)',
    qty: '1',
    role: 'Drives 2 DC motors via 3.3V Pi GPIO PWM: Channel A = Main Belt, Channel B = Slow Singulator Feeder (cooler than L298N).',
    pins: 'PWMA=GPIO18, AIN1/2=GPIO23/24, PWMB=GPIO13, BIN1/2=GPIO5/6, STBY=GPIO25, VM=12V',
    estCost: '~€9',
    wireColor: '#f87171',
    cameraFocus: { pos: [0.8, 3.6, -5.2], target: [-0.18, 1.62, -2.63] },
    amazonUrl: 'https://www.amazon.com/s?k=TB6612FNG+Dual+Motor+Driver+Module+3.3V',
    vendorLabel: 'Pololu #713',
    vendorUrl: 'https://www.pololu.com/product/713'
  },
  {
    id: 'motors',
    shortName: '2× 12V DC Gear Motors',
    category: 'Conveyor & Singulator',
    model: 'JGY-370 / JGA25-370 12V DC Metal Gear Motors (1× 60 RPM Main + 1× 25 RPM Feeder)',
    qty: '2',
    role: 'High-torque low-RPM motors: 2.2× speed ratio between Slow Feeder and Fast Main Belt pulls leaves apart 1-by-1.',
    pins: 'Main Motor -> TB6612 AO1/AO2 (12V PWM) · Feeder Motor -> TB6612 BO1/BO2 (12V PWM)',
    estCost: '~€24',
    wireColor: '#2dd4bf',
    cameraFocus: { pos: [4.5, 4.6, -6.4], target: [1.5, 1.7, -1.6] },
    amazonUrl: 'https://www.amazon.com/s?k=JGA25-370+12V+DC+Gear+Motor+High+Torque',
    vendorLabel: 'Vib Motor (Opt.)',
    vendorUrl: 'https://www.amazon.com/s?k=12V+DC+Mini+Vibration+Motor+Eccentric+Feeder'
  },
  {
    id: 'conveyor',
    shortName: '12V PVC Conveyor + Flap',
    category: 'Conveyor & Singulator',
    model: 'DIY 12V Desktop Matte-Black PVC Conveyor Kit (or 2020 Aluminum Frame + 3mm Silicone Flap)',
    qty: '1',
    role: 'Matte-black PVC belt maximizes contrast behind golden/brown tobacco leaves; 3mm silicone flap holds stacked leaves back.',
    pins: 'Mechanical chassis: 122 cm Main Belt + 20 cm Slow Cleated Feeder + 3mm Silicone Retard Flap',
    estCost: '~€55',
    wireColor: '#94a3b8',
    cameraFocus: { pos: [0.5, 9.6, 14.5], target: [0.4, 1.4, 0.2] },
    amazonUrl: 'https://www.amazon.com/s?k=DIY+Mini+Conveyor+Belt+12V+PVC+Speed+Adjustable',
    vendorLabel: 'Silicone Flap',
    vendorUrl: 'https://www.amazon.com/s?k=3mm+Silicone+Rubber+Sheet+Strip+Food+Grade'
  },
  {
    id: 'ir_sensor',
    shortName: '5mm IR Break-Beam Sensor',
    category: 'Sensor & Lighting',
    model: 'Adafruit 5mm IR Break-Beam Sensor (Product #2168) or DFRobot SEN0503',
    qty: '1 pair',
    role: 'Placed 5 cm before camera lens on GPIO 17. Detects leaf leading edge in <2 ms to trigger exact centered capture.',
    pins: 'Emitter: 5V + GND · Receiver: 5V + GND + Signal (White/Yellow) -> Pi GPIO 17 (pull-up)',
    estCost: '~€7',
    wireColor: '#c084fc',
    cameraFocus: { pos: [-4.6, 3.8, 3.6], target: [-3.3, 1.8, 0.0] },
    amazonUrl: 'https://www.amazon.com/s?k=5mm+IR+Break+Beam+Sensor+Arduino+Raspberry+Pi',
    vendorLabel: 'Adafruit #2168',
    vendorUrl: 'https://www.adafruit.com/product/2168'
  },
  {
    id: 'led_hood',
    shortName: '5500K COB LED Hood',
    category: 'Sensor & Lighting',
    model: '12V High-CRI 95+ 5500K Daylight COB LED Strip (1m cut inside hood)',
    qty: '1 roll',
    role: 'Eliminates shadows & room color shifts inside the inspection hood so Virginie/Burley color grading stays consistent.',
    pins: '12V+ & GND directly from 12V 5A PSU (always-on uniform daylight illumination)',
    estCost: '~€14',
    wireColor: '#fef08a',
    cameraFocus: { pos: [-1.1, 4.7, 4.6], target: [-2.8, 2.5, 0.0] },
    amazonUrl: 'https://www.amazon.com/s?k=12V+COB+LED+Strip+CRI+95+5500K+Daylight',
    vendorLabel: 'Diffuser Hood',
    vendorUrl: 'https://www.amazon.com/s?k=Black+Acrylic+Sheet+3mm+Enclosure+DIY'
  },
  {
    id: 'psu_5v',
    shortName: '5V 6A Servo PSU + Cap',
    category: 'Power & Wiring',
    model: '5V 6A DC Switching PSU (Dedicated Servo V+ Rail) + 1000µF 10V Capacitor',
    qty: '1',
    role: 'Powers the 3 MG996R servos via PCA9685 V+ terminal. NEVER power servos from Raspberry Pi 5V pins!',
    pins: '+5V -> PCA9685 V+ terminal (with 1000µF buffer cap) · GND -> WAGO Common Star GND',
    estCost: '~€16',
    wireColor: '#ef4444',
    cameraFocus: { pos: [-4.4, 3.6, -5.6], target: [-4.2, 1.5, -2.55] },
    amazonUrl: 'https://www.amazon.com/s?k=5V+6A+Power+Supply+Adapter+DC+Barrel+Terminal',
    vendorLabel: 'Capacitors',
    vendorUrl: 'https://www.amazon.com/s?k=1000uF+10V+Electrolytic+Capacitor+Assortment'
  },
  {
    id: 'psu_12v',
    shortName: '12V 5A PSU + WAGO Bus',
    category: 'Power & Wiring',
    model: '12V 5A (60W) DC Power Supply + Dupont Jumpers + WAGO 221 Lever Connectors',
    qty: '1 set',
    role: 'Powers TB6612FNG VM (conveyor & feeder motors) and 12V LED hood strip. Share Common GND with Pi & 5V rail!',
    pins: '+12V -> TB6612FNG VM + LED Hood · GND -> WAGO 221 Star Ground linking Pi + 5V + 12V',
    estCost: '~€20',
    wireColor: '#f97316',
    cameraFocus: { pos: [2.4, 3.6, -5.6], target: [1.4, 1.5, -2.55] },
    amazonUrl: 'https://www.amazon.com/s?k=12V+5A+60W+Power+Supply+5.5x2.1mm+Female+Adapter',
    vendorLabel: 'WAGO + Wires',
    vendorUrl: 'https://www.amazon.com/s?k=WAGO+221+Lever+Nuts+Dupont+Jumper+Wire+Kit'
  }
];

export const WIRING_PIN_TABLE = [
  { group: 'i2c', piPin: 'Pin 1 (3.3V)', gpio: '3V3 Power', target: 'PCA9685 VCC & TB6612FNG VCC', color: 'Orange', notes: 'Logic supply ONLY (never servo V+!)' },
  { group: 'i2c', piPin: 'Pin 3 (GPIO 2)', gpio: 'I2C1 SDA', target: 'PCA9685 SDA', color: 'Blue', notes: 'Enable I2C in raspi-config (address 0x40)' },
  { group: 'i2c', piPin: 'Pin 5 (GPIO 3)', gpio: 'I2C1 SCL', target: 'PCA9685 SCL', color: 'Yellow', notes: 'I2C clock line to servo driver' },
  { group: 'i2c', piPin: 'PCA9685 Ch 0 / 1 / 2', gpio: 'PWM Out', target: 'MG996R Servos 1 (Lot 1), 2 (Lot 2), 3 (Lot 3)', color: 'Signal/Red/Brown', notes: 'Ch0=Lot 1, Ch1=Lot 2, Ch2=Lot 3' },
  { group: 'sensor', piPin: 'Pin 11 (GPIO 17)', gpio: 'BCM 17', target: 'IR Receiver Signal (White/Yellow)', color: 'Purple', notes: 'Internal pull-up enabled; goes LOW when leaf breaks beam' },
  { group: 'sensor', piPin: 'Pin 2 (5V) & Pin 6', gpio: '5V / GND', target: 'IR Emitter + Receiver Power (25 mA)', color: 'Red / Black', notes: 'Low current (<30mA), safe from Pi 5V rail (3.3V pull-up on signal!)' },
  { group: 'sensor', piPin: 'CAM/DISP 0 (22-pin)', gpio: 'MIPI CSI-2', target: 'Raspberry Pi Camera Module 3', color: 'FPC Ribbon', notes: 'Use Pi 5 22-pin to 15-pin CSI camera cable' },
  { group: 'motors', piPin: 'Pin 12 (GPIO 18)', gpio: 'BCM 18 (PWM0)', target: 'TB6612FNG PWMA (Main Belt Speed)', color: 'Cyan', notes: 'Hardware PWM sets BELT_SPEED_CM_S' },
  { group: 'motors', piPin: 'Pin 16 / 18 (GPIO 23/24)', gpio: 'BCM 23 / 24', target: 'TB6612FNG AIN1 / AIN2 (Main Dir)', color: 'Green', notes: 'AIN1=HIGH, AIN2=LOW -> forward belt' },
  { group: 'motors', piPin: 'Pin 33 (GPIO 13)', gpio: 'BCM 13 (PWM1)', target: 'TB6612FNG PWMB (Singulator Feeder)', color: 'Teal', notes: 'Runs slower (FEED_SPEED_RATIO) to space leaves' },
  { group: 'motors', piPin: 'Pin 22 / 29 / 31', gpio: 'BCM 25 / 5 / 6', target: 'TB6612FNG STBY / BIN1 / BIN2', color: 'White', notes: 'STBY=HIGH enables both H-bridges' },
  { group: 'power', piPin: 'External 5V 6A PSU', gpio: '5V Rail', target: 'PCA9685 V+ Screw Terminal (+ 1000µF Cap)', color: 'Red (18 AWG)', notes: 'Dedicated servo power prevents Pi brownout' },
  { group: 'power', piPin: 'External 12V 5A PSU', gpio: '12V Rail', target: 'TB6612FNG VM + 5500K COB LED Strip', color: 'Red (18 AWG)', notes: 'Powers 12V gearmotors & inspection hood lighting' },
  { group: 'power', piPin: 'Pin 9 / 14 / 20 (GND)', gpio: 'Common GND', target: 'Star Ground Bus (Pi + 5V PSU− + 12V PSU− + PCA9685 + TB6612)', color: 'Black (18 AWG)', notes: 'CRITICAL: All grounds MUST connect together!' }
];

export function renderSetupGuideHTML() {
  return `
    <div class="guide-grid">
      <article class="guide-card" style="grid-column: 1 / -1;">
        <h2>How <code>leaf-sorter-web</code> Connects to &amp; Controls Your Sorting Rig (Option 1: Raspberry Pi 5)</h2>
        <p>
          Your existing web app (<strong>LeafSort Vision</strong>, running TensorFlow.js MobileNet v2 + KNN) handles the AI vision &amp; lot training in the browser, while a lightweight Python daemon (<code>pi_sorter_server.py</code>) on your <strong>Raspberry Pi 5</strong> reads the IR break-beam sensor, drives the conveyor/singulator motors, and fires the exact MG996R servo diverter gate over I2C (PCA9685).
        </p>
        <div class="arch-flow" aria-label="System connection flow">
          <div class="arch-node">
            <strong>1. IR Sensor (GPIO 17)</strong>
            <span>Detects single leaf entering lightbox hood (&lt;2 ms)</span>
          </div>
          <span class="arch-arrow" aria-hidden="true">→</span>
          <div class="arch-node">
            <strong>2. Pi Camera Module 3</strong>
            <span>Captures top-down leaf under 5500K CRI-95 LEDs</span>
          </div>
          <span class="arch-arrow" aria-hidden="true">→</span>
          <div class="arch-node">
            <strong>3. leaf-sorter-web (AI)</strong>
            <span>Classifies LOT 1 / 2 / 3 via MobileNet v2 + KNN</span>
          </div>
          <span class="arch-arrow" aria-hidden="true">→</span>
          <div class="arch-node">
            <strong>4. WebSocket (:8765)</strong>
            <span>Sends JSON verdict <code>{"cmd":"sort","lot":"lot1"}</code></span>
          </div>
          <span class="arch-arrow" aria-hidden="true">→</span>
          <div class="arch-node">
            <strong>5. Pi 5 → PCA9685 → Servos</strong>
            <span>Computes travel delay <code>d / v</code> &amp; sweeps Gate 1/2/3</span>
          </div>
        </div>
      </article>

      <article class="guide-card">
        <h3>Connection Path A · Single-Box Pi Kiosk (Recommended)</h3>
        <p>
          Open <code>https://avalet.github.io/leaf-sorter-web/</code> directly in Chromium on your Raspberry Pi 5 (connected to a small HDMI monitor or VNC). Expose the Pi Camera Module 3 as a webcam (or plug in a USB webcam), expand <strong>Raspberry Pi Hardware Bridge</strong> in Tab 1, and connect to <code>ws://localhost:8765</code>.
        </p>
        <p>
          <strong>Why this works cleanly with HTTPS:</strong> Modern browsers allow secure <code>https://</code> pages (like GitHub Pages) to open local <code>ws://localhost:8765</code> WebSockets without extra SSL certificates!
        </p>
      </article>

      <article class="guide-card">
        <h3>Connection Path B · Phone Camera over Wi-Fi</h3>
        <p>
          Want to use your phone's high-resolution camera mounted above the conveyor? Run the included local HTTPS server (<code>npm start</code>) on your Raspberry Pi, scan the QR code on your phone, train Lot 1 / 2 / 3, and either:
        </p>
        <ul class="step-list">
          <li>Connect the Tab 1 bridge to <code>wss://&lt;pi-ip&gt;:8765</code> (TLS WebSocket on the same LAN), <strong>OR</strong></li>
          <li>Click <strong>Export</strong> in Tab 1 to download <code>leafsort-tobacco.json</code> and drop it straight onto the Pi so the Pi runs completely headless without your phone!</li>
        </ul>
      </article>

      <article class="guide-card" style="grid-column: 1 / -1;">
        <h3>Step-by-Step Raspberry Pi 5 Setup Commands</h3>
        <ol class="step-list">
          <li>
            <strong>Flash OS &amp; Enable I2C + Camera:</strong> Flash <em>Raspberry Pi OS (64-bit Desktop)</em> onto a 32GB+ A2 microSD card using Raspberry Pi Imager. Connect your Pi Camera Module 3 using the <strong>22-pin to 15-pin Pi 5 CSI cable</strong> into <code>CAM/DISP 0</code>, boot up, and enable I2C:
            <div class="cmd-block" data-copy-block>sudo raspi-config nonint do_i2c 0
rpicam-hello -t 3000   # Verify Pi Camera Module 3 image appears<button type="button" class="copy-mini-btn" data-copy-cmd>Copy</button></div>
          </li>
          <li>
            <strong>Install System Libraries &amp; Verify PCA9685 on I2C Bus:</strong> Install Python GPIO/I2C tools and confirm your PCA9685 board shows up at address <code>0x40</code>:
            <div class="cmd-block" data-copy-block>sudo apt update && sudo apt install -y python3-venv python3-pip i2c-tools python3-libcamera python3-picamera2
sudo i2cdetect -y 1    # Expect "40" in the grid (PCA9685 default address)<button type="button" class="copy-mini-btn" data-copy-cmd>Copy</button></div>
          </li>
          <li>
            <strong>Create Python Environment &amp; Install Dependencies:</strong> Clone this repo (or copy <code>pi_sorter_server.py</code> from the <em>Full Pi Python Code</em> sub-tab) and install packages:
            <div class="cmd-block" data-copy-block>git clone https://github.com/avalet/leaf-sorter-web.git
cd leaf-sorter-web/raspberry-pi
python3 -m venv --system-site-packages .venv
source .venv/bin/activate
pip install -r requirements.txt<button type="button" class="copy-mini-btn" data-copy-cmd>Copy</button></div>
          </li>
          <li>
            <strong>Launch the Hardware Daemon &amp; Pair with LeafSort Vision:</strong> Start <code>pi_sorter_server.py</code>, then open <code>https://avalet.github.io/leaf-sorter-web/</code> in Chromium on the Pi and click <strong>Connect Pi</strong> in Tab 1!
            <div class="cmd-block" data-copy-block>python3 pi_sorter_server.py
# Listening on ws://0.0.0.0:8765 — ready for leaf-sorter-web verdicts!<button type="button" class="copy-mini-btn" data-copy-cmd>Copy</button></div>
          </li>
        </ol>
      </article>
    </div>
  `;
}

export function renderBomHTML() {
  const rows = HARDWARE_BOM.map(
    (item) => `
      <tr>
        <td>
          ${item.imageUrl ? `<img class="bom-thumb" src="${item.imageUrl}" alt="${item.shortName}" loading="lazy" />` : ''}
          <span class="badge-chip">${item.category}</span>
        </td>
        <td>
          <span class="bom-model">${item.model}</span>
          <span class="bom-note">${item.role}</span>
        </td>
        <td>${item.qty}</td>
        <td style="white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:700;">${item.estCost}</td>
        <td>
          <div class="buy-links">
            <a class="buy-link amazon" href="${item.amazonUrl}" target="_blank" rel="noopener noreferrer">Amazon ↗</a>
            <a class="buy-link vendor" href="${item.vendorUrl}" target="_blank" rel="noopener noreferrer">${item.vendorLabel} ↗</a>
          </div>
        </td>
      </tr>
    `
  ).join('');

  return `
    <div class="bom-table-wrap">
      <table class="bom-table">
        <caption>Option 1 Complete Hardware Bill of Materials (Raspberry Pi 5 + Camera Module 3 + Singulator &amp; 3-Gate Sorter)</caption>
        <thead>
          <tr>
            <th scope="col">Subsystem</th>
            <th scope="col">Exact Model Name &amp; Purpose</th>
            <th scope="col">Qty</th>
            <th scope="col">Est.</th>
            <th scope="col">Buy / Spec Links</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div class="bom-summary-bar">
        <span><strong>Estimated Total Prototype Cost:</strong> ~€260–€335 (excluding crates / 3D-printed brackets)</span>
        <span class="muted">Tip: Amazon links open model-exact searches so they work reliably across regional stores (IE / UK / EU / US).</span>
      </div>
    </div>
  `;
}

export function renderWiringDiagramHTML() {
  const tableRows = WIRING_PIN_TABLE.map(
    (r) => `
      <tr data-wire-row="${r.group}">
        <td><strong>${r.piPin}</strong></td>
        <td><code>${r.gpio}</code></td>
        <td>${r.target}</td>
        <td>${r.color}</td>
        <td class="muted">${r.notes}</td>
      </tr>
    `
  ).join('');

  return `
    <div class="wiring-shell">
      <div class="safety-callout">
        <strong>CRITICAL ELECTRICAL SAFETY:</strong> Never power the 3× MG996R servos from the Raspberry Pi's 5V GPIO pin (stall spikes reach 3–4A and will brown out or damage the Pi!). Feed servos from the dedicated <strong>5V 6A PSU</strong> into the PCA9685 <code>V+</code> screw terminal, power the PCA9685 logic <code>VCC</code> from Pi <strong>3.3V (Pin 1)</strong>, and tie <strong>ALL Grounds (Pi GND + 5V PSU− + 12V PSU−)</strong> to a single common star ground!
      </div>

      <div class="wiring-filters" role="group" aria-label="Highlight wiring subsystem">
        <button type="button" class="wire-filter-btn active" data-wire-filter="all">Show All Wires</button>
        <button type="button" class="wire-filter-btn" data-wire-filter="i2c">I2C + PCA9685 + 3 Servos</button>
        <button type="button" class="wire-filter-btn" data-wire-filter="motors">TB6612FNG + Conveyor/Feeder Motors</button>
        <button type="button" class="wire-filter-btn" data-wire-filter="sensor">IR Break-Beam + Pi Camera V3</button>
        <button type="button" class="wire-filter-btn" data-wire-filter="power">5V / 12V Power Rails + Common GND</button>
      </div>

      <div class="wiring-svg-card">
        <svg role="img" viewBox="0 0 1060 620" xmlns="http://www.w3.org/2000/svg" id="wiringSvg">
          <title>Raspberry Pi 5 Leaf Sorter Wiring Diagram showing Pi GPIO pins connected to PCA9685 I2C servo driver, 3 MG996R diverter servos, TB6612FNG dual motor driver, 12V conveyor and singulator motors, 5mm IR break-beam sensor, Pi Camera Module 3, and dual 5V/12V power rails with common ground.</title>
          <defs>
            <marker id="arrowCyan" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/>
            </marker>
          </defs>

          <!-- Background Grid -->
          <rect width="1060" height="620" rx="12" fill="#090d14"/>

          <!-- ================== RASPBERRY PI 5 BOARD ================== -->
          <g id="node-pi">
            <rect x="30" y="90" width="250" height="390" rx="14" fill="#143a24" stroke="#22c55e" stroke-width="2"/>
            <text x="50" y="122" fill="#ecfdf5" font-size="17" font-weight="700" font-family="sans-serif">RASPBERRY PI 5</text>
            <text x="50" y="142" fill="#86efac" font-size="11" font-family="monospace">27W USB-C PSU · Chromium + Python</text>

            <!-- CSI Port -->
            <rect x="50" y="156" width="120" height="30" rx="5" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
            <text x="60" y="175" fill="#fde68a" font-size="11" font-weight="700" font-family="monospace">CAM/DISP 0 (22p)</text>

            <!-- 40-Pin GPIO Pinout Strip -->
            <rect x="180" y="155" width="88" height="305" rx="6" fill="#0f172a" stroke="#475569"/>
            <text x="224" y="172" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="700" font-family="monospace">GPIO HEADER</text>

            <!-- Individual labeled pins -->
            <g font-size="10" font-family="monospace" font-weight="700">
              <circle cx="256" cy="192" r="4" fill="#fb923c"/><text x="247" y="196" text-anchor="end" fill="#fed7aa">P1 3.3V</text>
              <circle cx="256" cy="214" r="4" fill="#ef4444"/><text x="247" y="218" text-anchor="end" fill="#fecaca">P2 5V</text>
              <circle cx="256" cy="236" r="4" fill="#38bdf8"/><text x="247" y="240" text-anchor="end" fill="#bae6fd">P3 GPIO2 SDA</text>
              <circle cx="256" cy="258" r="4" fill="#facc15"/><text x="247" y="262" text-anchor="end" fill="#fef08a">P5 GPIO3 SCL</text>
              <circle cx="256" cy="280" r="4" fill="#c084fc"/><text x="247" y="284" text-anchor="end" fill="#e9d5ff">P11 GPIO17 IR</text>
              <circle cx="256" cy="306" r="4" fill="#22d3ee"/><text x="247" y="310" text-anchor="end" fill="#a5f3fc">P12 GPIO18 PWMA</text>
              <circle cx="256" cy="328" r="4" fill="#4ade80"/><text x="247" y="332" text-anchor="end" fill="#bbf7d0">P16/18 AIN1/2</text>
              <circle cx="256" cy="350" r="4" fill="#2dd4bf"/><text x="247" y="354" text-anchor="end" fill="#99f6e4">P33 GPIO13 PWMB</text>
              <circle cx="256" cy="372" r="4" fill="#e2e8f0"/><text x="247" y="376" text-anchor="end" fill="#f1f5f9">P22/29/31 STBY/B</text>
              <circle cx="256" cy="436" r="5" fill="#94a3b8" stroke="#fff"/><text x="247" y="440" text-anchor="end" fill="#cbd5e1">P6/9/14 GND</text>
            </g>
          </g>

          <!-- ================== PI CAMERA MODULE 3 ================== -->
          <g class="wire-group" data-wire-group="sensor">
            <rect x="40" y="16" width="230" height="52" rx="9" fill="#172554" stroke="#f59e0b" stroke-width="1.8"/>
            <text x="155" y="38" text-anchor="middle" fill="#fef3c7" font-size="13" font-weight="700" font-family="sans-serif">Pi Camera Module 3 (IMX708)</text>
            <text x="155" y="55" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">Mounted Overhead in 5500K LED Hood</text>
            <!-- CSI Ribbon -->
            <path d="M 110 68 L 110 156" stroke="#f59e0b" stroke-width="5" stroke-dasharray="6 3"/>
            <text x="120" y="83" fill="#fde68a" font-size="10" font-family="monospace">22-to-15p CSI FPC</text>
          </g>

          <!-- ================== IR BREAK-BEAM SENSOR ================== -->
          <g class="wire-group" data-wire-group="sensor">
            <rect x="385" y="20" width="250" height="72" rx="10" fill="#1f1635" stroke="#c084fc" stroke-width="1.8"/>
            <text x="510" y="44" text-anchor="middle" fill="#f3e8ff" font-size="13" font-weight="700" font-family="sans-serif">5mm IR Break-Beam Sensor</text>
            <text x="510" y="62" text-anchor="middle" fill="#d8b4fe" font-size="10.5" font-family="monospace">Adafruit #2168 · 5 cm before Lens</text>
            <text x="510" y="79" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">Emitter (5V/GND) · Receiver (Signal->GPIO17)</text>
            <!-- IR Signal Wire -->
            <path d="M 260 280 L 320 280 L 320 56 L 385 56" fill="none" stroke="#c084fc" stroke-width="2.4"/>
            <!-- 5V low-current power to IR -->
            <path d="M 260 214 L 306 214 L 306 42 L 385 42" fill="none" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="5 3"/>
          </g>

          <!-- ================== PCA9685 + 3 SERVOS ================== -->
          <g class="wire-group" data-wire-group="i2c">
            <rect x="385" y="128" width="250" height="148" rx="10" fill="#172554" stroke="#38bdf8" stroke-width="2"/>
            <text x="510" y="152" text-anchor="middle" fill="#e0f2fe" font-size="14" font-weight="700" font-family="sans-serif">PCA9685 16-Ch PWM Driver</text>
            <text x="510" y="170" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-family="monospace">I2C Address: 0x40 · 50 Hz Servo PWM</text>
            <text x="398" y="198" fill="#fed7aa" font-size="10.5" font-family="monospace">VCC (3.3V Logic)</text>
            <text x="398" y="218" fill="#bae6fd" font-size="10.5" font-family="monospace">SDA / SCL (I2C)</text>
            <text x="398" y="242" fill="#fca5a5" font-size="10.5" font-family="monospace">V+ Term (5V 6A Ext)</text>
            <text x="398" y="262" fill="#cbd5e1" font-size="10.5" font-family="monospace">GND (Common Star)</text>

            <!-- I2C + 3.3V wires from Pi -->
            <path d="M 260 192 L 385 192" fill="none" stroke="#fb923c" stroke-width="2.2"/>
            <path d="M 260 236 L 340 236 L 340 212 L 385 212" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
            <path d="M 260 258 L 352 258 L 352 222 L 385 222" fill="none" stroke="#facc15" stroke-width="2.4"/>

            <!-- 3x MG996R Servos -->
            <g transform="translate(745, 76)">
              <rect x="0" y="0" width="280" height="58" rx="9" fill="#0d261f" stroke="#10b981" stroke-width="2"/>
              <text x="14" y="24" fill="#6ee7b7" font-size="13" font-weight="700" font-family="sans-serif">MG996R Servo 1 · Gate 1 (LOT 1)</text>
              <text x="14" y="43" fill="#94a3b8" font-size="10.5" font-family="monospace">PCA9685 Channel 0 · 32 cm from camera</text>
            </g>
            <g transform="translate(745, 148)">
              <rect x="0" y="0" width="280" height="58" rx="9" fill="#291d0a" stroke="#f59e0b" stroke-width="2"/>
              <text x="14" y="24" fill="#fcd34d" font-size="13" font-weight="700" font-family="sans-serif">MG996R Servo 2 · Gate 2 (LOT 2)</text>
              <text x="14" y="43" fill="#94a3b8" font-size="10.5" font-family="monospace">PCA9685 Channel 1 · 58 cm from camera</text>
            </g>
            <g transform="translate(745, 220)">
              <rect x="0" y="0" width="280" height="58" rx="9" fill="#2c1014" stroke="#ef4444" stroke-width="2"/>
              <text x="14" y="24" fill="#fca5a5" font-size="13" font-weight="700" font-family="sans-serif">MG996R Servo 3 · Gate 3 (LOT 3)</text>
              <text x="14" y="43" fill="#94a3b8" font-size="10.5" font-family="monospace">PCA9685 Channel 2 · 84 cm from camera</text>
            </g>

            <!-- Servo 3-wire leads -->
            <path d="M 635 160 L 685 160 L 685 105 L 745 105" fill="none" stroke="#10b981" stroke-width="2.6"/>
            <path d="M 635 180 L 745 180" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
            <path d="M 635 200 L 685 200 L 685 248 L 745 248" fill="none" stroke="#ef4444" stroke-width="2.6"/>
          </g>

          <!-- ================== TB6612FNG + 12V MOTORS ================== -->
          <g class="wire-group" data-wire-group="motors">
            <rect x="385" y="302" width="250" height="145" rx="10" fill="#2b1215" stroke="#f87171" stroke-width="2"/>
            <text x="510" y="326" text-anchor="middle" fill="#fee2e2" font-size="14" font-weight="700" font-family="sans-serif">TB6612FNG Dual Motor Driver</text>
            <text x="510" y="344" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace">3.3V Logic · 12V Motor Supply (VM)</text>
            <text x="398" y="370" fill="#a5f3fc" font-size="10.5" font-family="monospace">PWMA / AIN1 / AIN2 -> Ch A</text>
            <text x="398" y="392" fill="#99f6e4" font-size="10.5" font-family="monospace">PWMB / BIN1 / BIN2 / STBY -> Ch B</text>
            <text x="398" y="416" fill="#fed7aa" font-size="10.5" font-family="monospace">VCC (3.3V) · VM (12V 5A Ext)</text>
            <text x="398" y="434" fill="#cbd5e1" font-size="10.5" font-family="monospace">GND (Common Star)</text>

            <!-- GPIO Motor Control Wires -->
            <path d="M 260 306 L 348 306 L 348 364 L 385 364" fill="none" stroke="#22d3ee" stroke-width="2.2"/>
            <path d="M 260 328 L 336 328 L 336 374 L 385 374" fill="none" stroke="#4ade80" stroke-width="2.2"/>
            <path d="M 260 350 L 324 350 L 324 388 L 385 388" fill="none" stroke="#2dd4bf" stroke-width="2.2"/>
            <path d="M 260 372 L 312 372 L 312 398 L 385 398" fill="none" stroke="#e2e8f0" stroke-width="2"/>
            <!-- 3.3V logic tap -->
            <path d="M 365 192 L 365 412 L 385 412" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-dasharray="4 3"/>

            <!-- Motor A & Motor B boxes -->
            <g transform="translate(745, 304)">
              <rect x="0" y="0" width="280" height="62" rx="9" fill="#0f2336" stroke="#38bdf8" stroke-width="2"/>
              <text x="14" y="24" fill="#bae6fd" font-size="13" font-weight="700" font-family="sans-serif">Motor A · Main Conveyor Belt (12V)</text>
              <text x="14" y="44" fill="#94a3b8" font-size="10.5" font-family="monospace">JGA25-370 60 RPM -> TB6612 AO1 / AO2</text>
            </g>
            <g transform="translate(745, 382)">
              <rect x="0" y="0" width="280" height="62" rx="9" fill="#0f282a" stroke="#2dd4bf" stroke-width="2"/>
              <text x="14" y="24" fill="#99f6e4" font-size="13" font-weight="700" font-family="sans-serif">Motor B · Slow Singulator Belt (12V)</text>
              <text x="14" y="44" fill="#94a3b8" font-size="10.5" font-family="monospace">JGA25-370 25 RPM -> TB6612 BO1 / BO2</text>
            </g>

            <path d="M 635 344 L 745 344" fill="none" stroke="#38bdf8" stroke-width="3"/>
            <path d="M 635 412 L 745 412" fill="none" stroke="#2dd4bf" stroke-width="3"/>
          </g>

          <!-- ================== POWER RAILS + COMMON STAR GND + 12V LED HOOD ================== -->
          <g class="wire-group" data-wire-group="power">
            <!-- 5V 6A PSU -->
            <rect x="30" y="510" width="250" height="82" rx="10" fill="#2a1215" stroke="#ef4444" stroke-width="2"/>
            <text x="155" y="535" text-anchor="middle" fill="#fecaca" font-size="13" font-weight="700" font-family="sans-serif">5V 6A DC Servo PSU</text>
            <text x="155" y="554" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace">+5V -> PCA9685 V+ (+1000µF Cap)</text>
            <text x="155" y="574" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">GND -> Common Star Ground Bus</text>

            <!-- 12V 5A PSU -->
            <rect x="385" y="510" width="250" height="82" rx="10" fill="#2a190c" stroke="#f97316" stroke-width="2"/>
            <text x="510" y="535" text-anchor="middle" fill="#ffedd5" font-size="13" font-weight="700" font-family="sans-serif">12V 5A DC Motor &amp; LED PSU</text>
            <text x="510" y="554" text-anchor="middle" fill="#fdba74" font-size="10.5" font-family="monospace">+12V -> TB6612 VM &amp; 5500K LED Hood</text>
            <text x="510" y="574" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">GND -> Common Star Ground Bus</text>

            <!-- 12V COB LED Strip -->
            <rect x="745" y="510" width="280" height="82" rx="10" fill="#1e293b" stroke="#fef08a" stroke-width="2"/>
            <text x="885" y="537" text-anchor="middle" fill="#fef9c3" font-size="13" font-weight="700" font-family="sans-serif">5500K CRI-95+ COB LED Hood</text>
            <text x="885" y="558" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">12V DC Direct · Consistent Color Light</text>
            <text x="885" y="576" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">Mounted inside opaque inspection box</text>

            <!-- 5V Red Power Wire to PCA9685 V+ -->
            <path d="M 280 532 L 368 532 L 368 242 L 385 242" fill="none" stroke="#ef4444" stroke-width="3.2"/>
            <!-- 12V Orange Power Wire to TB6612 VM & LED Hood -->
            <path d="M 635 535 L 745 535" fill="none" stroke="#f97316" stroke-width="3.2"/>
            <path d="M 670 535 L 670 422 L 635 422" fill="none" stroke="#f97316" stroke-width="3.2"/>

            <!-- COMMON STAR GROUND BUS (thick light-gray dashed rail) -->
            <path d="M 260 436 L 296 436 L 296 575 L 745 575" fill="none" stroke="#94a3b8" stroke-width="3.2"/>
            <path d="M 280 575 L 296 575" fill="none" stroke="#94a3b8" stroke-width="3.2"/>
            <path d="M 510 510 L 510 478 L 296 478" fill="none" stroke="#94a3b8" stroke-width="2.4" stroke-dasharray="6 3"/>
            <path d="M 398 262 L 376 262 L 376 478" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-dasharray="6 3"/>
            <path d="M 398 434 L 376 434" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-dasharray="6 3"/>
            <rect x="440" y="466" width="166" height="22" rx="6" fill="#0f172a" stroke="#94a3b8"/>
            <text x="523" y="481" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="700" font-family="monospace">COMMON STAR GND BUS</text>
          </g>
        </svg>
      </div>

      <div class="bom-table-wrap">
        <table class="bom-table">
          <caption>Pin-to-Pin Raspberry Pi 5 Wiring Reference Table</caption>
          <thead>
            <tr>
              <th scope="col">Source / Pi Pin</th>
              <th scope="col">Signal / GPIO</th>
              <th scope="col">Connects To</th>
              <th scope="col">Suggested Color</th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function generateFullPiServerCode(liveConfigSnippet) {
  return `#!/usr/bin/env python3
"""
LeafSort Vision — Raspberry Pi 5 Automated Tobacco Leaf Sorter Server
Connects https://avalet.github.io/leaf-sorter-web/ (via WebSocket :8765)
to your physical Conveyor Belt, Singulator Feeder, IR Break-Beam Sensor,
and 3× MG996R Servo Diverter Gates via PCA9685 + TB6612FNG.

Hardware Setup:
  - Raspberry Pi 5 (64-bit OS, I2C enabled) + Pi Camera Module 3 (CSI 0)
  - PCA9685 16-Ch Servo Driver (I2C 0x40, external 5V 6A PSU on V+)
  - 3× MG996R Servos on PCA9685 channels 0 (Lot 1), 1 (Lot 2), 2 (Lot 3)
  - TB6612FNG Dual DC Motor Driver (Main Belt Ch A + Slow Singulator Ch B)
  - 5mm IR Break-Beam Sensor on GPIO 17 (5 cm upstream of camera center)

Run:
  python3 pi_sorter_server.py
"""

import asyncio
import json
import logging
import time
import websockets

try:
    from adafruit_servokit import ServoKit
    from gpiozero import Button, DigitalOutputDevice, PWMOutputDevice
    HARDWARE_AVAILABLE = True
except ImportError:
    HARDWARE_AVAILABLE = False

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("leafsort-pi")

# ============================================================================
# LIVE TUNABLE PARAMETERS & ROUTING LOGIC (Synced with 3D Simulator Editor)
# ============================================================================
${liveConfigSnippet.trim()}

# ============================================================================
# GPIO PIN MAP (Matches Wiring Diagram)
# ============================================================================
WS_HOST = "0.0.0.0"
WS_PORT = 8765

PIN_IR_SENSOR = 17      # Pin 11 — IR Break-Beam Receiver (active LOW)
PIN_MAIN_PWM = 18       # Pin 12 — TB6612FNG PWMA (Main Conveyor Belt)
PIN_MAIN_IN1 = 23       # Pin 16 — TB6612FNG AIN1
PIN_MAIN_IN2 = 24       # Pin 18 — TB6612FNG AIN2
PIN_FEED_PWM = 13       # Pin 33 — TB6612FNG PWMB (Slow Singulator Feeder)
PIN_FEED_IN1 = 5        # Pin 29 — TB6612FNG BIN1
PIN_FEED_IN2 = 6        # Pin 31 — TB6612FNG BIN2
PIN_MOTOR_STBY = 25     # Pin 22 — TB6612FNG STBY (HIGH = motors enabled)

MAX_BELT_CM_S = 60.0    # Measured belt speed at 100% PWM duty cycle


class BeltClock:
    """Tracks cumulative running belt seconds so Stop & Snap pauses never desync gates."""

    def __init__(self):
        self._accumulated_s = 0.0
        self._running_since = None

    def set_moving(self, moving: bool):
        now = time.monotonic()
        if moving and self._running_since is None:
            self._running_since = now
        elif not moving and self._running_since is not None:
            self._accumulated_s += now - self._running_since
            self._running_since = None

    def now(self) -> float:
        if self._running_since is None:
            return self._accumulated_s
        return self._accumulated_s + (time.monotonic() - self._running_since)

    async def sleep_belt(self, duration_s: float):
        if duration_s <= 0:
            return
        target = self.now() + duration_s
        while self.now() < target:
            remaining = target - self.now()
            await asyncio.sleep(min(0.01, max(0.004, remaining)))


class SorterHardware:
    def __init__(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop
        self.clients = set()
        self.belt_running = False
        self.belt_paused_for_snap = False
        self.belt_clock = BeltClock()
        self._snap_lock = asyncio.Lock()
        self.mode = "sorting"  # "learning" or "sorting"

        if HARDWARE_AVAILABLE:
            self.kit = ServoKit(channels=16)
            for ch in LOT_TO_CHANNEL.values():
                self.kit.servo[ch].set_pulse_width_range(500, 2500)
                self.kit.servo[ch].angle = GATE_REST_ANGLE

            self.stby = DigitalOutputDevice(PIN_MOTOR_STBY, initial_value=True)
            self.main_in1 = DigitalOutputDevice(PIN_MAIN_IN1, initial_value=True)
            self.main_in2 = DigitalOutputDevice(PIN_MAIN_IN2, initial_value=False)
            self.main_pwm = PWMOutputDevice(PIN_MAIN_PWM, frequency=1000, initial_value=0.0)

            self.feed_in1 = DigitalOutputDevice(PIN_FEED_IN1, initial_value=True)
            self.feed_in2 = DigitalOutputDevice(PIN_FEED_IN2, initial_value=False)
            self.feed_pwm = PWMOutputDevice(PIN_FEED_PWM, frequency=1000, initial_value=0.0)

            self.ir_sensor = Button(PIN_IR_SENSOR, pull_up=True, bounce_time=0.04)
            self.ir_sensor.when_pressed = self._on_ir_beam_broken
            log.info("Hardware initialized: PCA9685 + TB6612FNG + IR GPIO%d", PIN_IR_SENSOR)
        else:
            self.kit = None
            log.warning("Running in DRY-RUN mode (gpiozero/servokit not installed on this host)")

    def _apply_motor_outputs(self):
        moving = self.belt_running and not self.belt_paused_for_snap
        self.belt_clock.set_moving(moving)
        main_duty = min(1.0, max(0.0, BELT_SPEED_CM_S / MAX_BELT_CM_S)) if moving else 0.0
        feed_duty = min(1.0, main_duty * FEED_SPEED_RATIO) if moving else 0.0
        if HARDWARE_AVAILABLE:
            self.main_pwm.value = main_duty
            self.feed_pwm.value = feed_duty
        log.info(
            "Motors %s (main=%.0f%%, singulator=%.0f%%, belt_clk=%.2fs)",
            "MOVING" if moving else ("SNAP-HOLD" if self.belt_paused_for_snap else "STOPPED"),
            main_duty * 100,
            feed_duty * 100,
            self.belt_clock.now(),
        )

    def set_belt_running(self, running: bool):
        self.belt_running = running
        if not running:
            self.belt_paused_for_snap = False
        self._apply_motor_outputs()

    def _on_ir_beam_broken(self):
        """Called by gpiozero interrupt thread when a leaf breaks the IR beam."""
        log.info("[IR] Leaf leading edge detected -> waiting %dms belt-time for lens center", CAPTURE_DELAY_MS)
        asyncio.run_coroutine_threadsafe(self._notify_capture_ready(), self.loop)

    async def _notify_capture_ready(self):
        await self.belt_clock.sleep_belt(CAPTURE_DELAY_MS / 1000.0)
        if MODE_PAUSE_ON_CAPTURE and self.belt_running:
            async with self._snap_lock:
                self.belt_paused_for_snap = True
                self._apply_motor_outputs()
                await asyncio.sleep(STOP_SETTLE_MS / 1000.0)
                await self.broadcast({"event": "ir_trigger", "paused": True, "belt_clock": round(self.belt_clock.now(), 4), "ts": int(time.time() * 1000)})
                await asyncio.sleep(SNAP_HOLD_MS / 1000.0)
                self.belt_paused_for_snap = False
                self._apply_motor_outputs()
        else:
            await self.broadcast({"event": "ir_trigger", "paused": False, "belt_clock": round(self.belt_clock.now(), 4), "ts": int(time.time() * 1000)})

    async def broadcast(self, payload: dict):
        if not self.clients:
            return
        msg = json.dumps(payload)
        await asyncio.gather(*(ws.send(msg) for ws in list(self.clients)), return_exceptions=True)

    async def fire_diverter_gate(self, lot_key: str, manual_test: bool = False):
        if self.mode == "learning" and not manual_test:
            log.info("[LEARN] Gates locked retracted — leaf glides to Return Box")
            return

        ch = LOT_TO_CHANNEL.get(lot_key)
        if ch is None:
            log.info("[SORT] No gate mapped for %s -> Reject Bin", lot_key)
            return

        if manual_test:
            delay_s = 0.0
        else:
            dist_cm = float(GATE_POSITIONS_CM.get(lot_key, 32.0))
            travel_s = dist_cm / max(1.0, float(BELT_SPEED_CM_S))
            lead_s = 0.14  # Start swinging servo slightly ahead of leaf arrival
            delay_s = max(0.0, travel_s - lead_s + (GATE_TIMING_OFFSET_MS / 1000.0))

        sync_belt = bool(globals().get("SYNC_GATES_TO_BELT_CLOCK", True))
        log.info("[PCA9685] Scheduled Ch%d (%s) in %.0fms (%s), hold %dms @ %d°", ch, lot_key, delay_s * 1000, "BeltClock-SYNC" if sync_belt else "wall-clock", GATE_HOLD_MS, GATE_OPEN_ANGLE)
        if sync_belt and not manual_test:
            await self.belt_clock.sleep_belt(delay_s)
        else:
            await asyncio.sleep(delay_s)

        if HARDWARE_AVAILABLE:
            self.kit.servo[ch].angle = GATE_OPEN_ANGLE
        if sync_belt and not manual_test:
            await self.belt_clock.sleep_belt(GATE_HOLD_MS / 1000.0)
        else:
            await asyncio.sleep(GATE_HOLD_MS / 1000.0)
        if HARDWARE_AVAILABLE:
            self.kit.servo[ch].angle = GATE_REST_ANGLE

    async def handle_message(self, raw: str):
        data = json.loads(raw)
        cmd = data.get("cmd")

        if cmd == "hello":
            log.info("Browser connected: %s", data.get("client"))
        elif cmd == "set_mode":
            self.mode = data.get("mode", "sorting")
            log.info("Mode switched to %s", self.mode)
        elif cmd == "set_belt":
            self.set_belt_running(bool(data.get("running", False)))
        elif cmd == "train_sample":
            log.info("[TRAIN] Sample logged by LeafSort Vision for %s", data.get("lot"))
        elif cmd == "sort":
            lot = data.get("lot")
            conf = float(data.get("confidence", 0.0))
            unif = float(data.get("uniformity", 80.0))
            manual = bool(data.get("manual_test", False))
            target = lot if manual else route_leaf(lot, conf, unif)
            if target:
                asyncio.create_task(self.fire_diverter_gate(target, manual_test=manual))
            else:
                log.info("[REJECT] %s (conf=%.2f, unif=%.0f%%) -> End Reject Bin", lot, conf, unif)


async def main():
    loop = asyncio.get_running_loop()
    hw = SorterHardware(loop)

    async def ws_handler(websocket):
        hw.clients.add(websocket)
        log.info("WebSocket client joined (%d active)", len(hw.clients))
        try:
            async for message in websocket:
                await hw.handle_message(message)
        finally:
            hw.clients.discard(websocket)
            log.info("WebSocket client left (%d active)", len(hw.clients))

    log.info("LeafSort Vision Pi Server listening on ws://%s:%d", WS_HOST, WS_PORT)
    async with websockets.serve(ws_handler, WS_HOST, WS_PORT):
        await asyncio.Future()  # run forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        log.info("Shutting down safely...")
`;
}

export const PI_REQUIREMENTS_TXT = `websockets>=12.0
gpiozero>=2.0.1
lgpio>=0.2.2.0
adafruit-circuitpython-servokit>=1.3.18
adafruit-blinka>=8.47.0
`;

export const PI_SYSTEMD_SERVICE = `[Unit]
Description=LeafSort Vision Raspberry Pi Sorter WebSocket Server
After=network-online.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/leaf-sorter-web/raspberry-pi
ExecStart=/home/pi/leaf-sorter-web/raspberry-pi/.venv/bin/python pi_sorter_server.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
`;


/* ============================================================================
   5 SORTING SETUPS COMPARISON (BASELINE + 4 ALTERNATIVE ARCHITECTURES)
   ============================================================================ */

export const ALTERNATIVE_SETUPS = [
  {
    id: 'baseline_conveyor',
    badge: 'Current 3D Sim · Balanced',
    tagColor: '#38bdf8',
    name: 'Setup 1 · Pi 5 + 3-Servo Belt Conveyor & Singulator',
    tagline: 'Balanced desktop-to-barn prototype using off-the-shelf hobby & maker electronics.',
    estCost: '€260 – €335',
    partCount: '12 parts',
    throughput: '40 – 65 leaves/min',
    fragility: 'Good (soft silicone paddle bumper)',
    scalability: 'Medium (good for 1–2 operators, up to 35 cm leaves)',
    bestFor: 'First working prototype & proving your AI model on real cured leaves.',
    pros: [
      'Uses cheap, widely available parts (MG996R servos, PCA9685, TB6612FNG).',
      'Supports both Continuous Flow and Synchronized Stop & Snap modes.',
      'Full interactive 3D twin & live Python code already built in Tab 1.'
    ],
    cons: [
      'Servo paddle arms can catch or tear very dry, brittle 55 cm tobacco leaves.',
      'Narrow desktop PVC belts need to be widened for full-size Virginie/Burley leaves.'
    ],
    scalingNotes: 'Upgrade to a 45 cm wide matte-black belt + 24V NEMA-17 stepper drive when moving from tabletop testing to full-size cured leaves.',
    svg: `
      <svg viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Baseline 3-servo conveyor diagram">
        <rect width="460" height="170" rx="10" fill="#090d14"/>
        <rect x="20" y="54" width="66" height="44" rx="6" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5"/>
        <text x="53" y="80" text-anchor="middle" fill="#bae6fd" font-size="10" font-weight="700" font-family="sans-serif">Hopper</text>
        <rect x="92" y="72" width="320" height="24" rx="10" fill="#161b22" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="135" y="26" width="66" height="40" rx="6" fill="#172554" stroke="#10b981" stroke-width="1.5"/>
        <text x="168" y="45" text-anchor="middle" fill="#6ee7b7" font-size="9.5" font-weight="700" font-family="sans-serif">Pi Cam V3</text>
        <text x="168" y="58" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">5500K LED</text>
        <line x1="126" y1="68" x2="126" y2="100" stroke="#c084fc" stroke-width="2" stroke-dasharray="3 2"/>
        <line x1="230" y1="74" x2="255" y2="106" stroke="#10b981" stroke-width="4" stroke-linecap="round"/>
        <line x1="295" y1="74" x2="320" y2="106" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
        <line x1="360" y1="74" x2="385" y2="106" stroke="#ef4444" stroke-width="4" stroke-linecap="round"/>
        <rect x="225" y="118" width="54" height="32" rx="6" fill="#0d261f" stroke="#10b981"/>
        <text x="252" y="138" text-anchor="middle" fill="#6ee7b7" font-size="10" font-weight="700">LOT 1</text>
        <rect x="290" y="118" width="54" height="32" rx="6" fill="#291d0a" stroke="#f59e0b"/>
        <text x="317" y="138" text-anchor="middle" fill="#fcd34d" font-size="10" font-weight="700">LOT 2</text>
        <rect x="355" y="118" width="54" height="32" rx="6" fill="#2c1014" stroke="#ef4444"/>
        <text x="382" y="138" text-anchor="middle" fill="#fca5a5" font-size="10" font-weight="700">LOT 3</text>
        <text x="230" y="162" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">Slow Feeder → IR → Camera → 3× MG996R Paddles</text>
      </svg>
    `,
    parts: [
      { name: 'Raspberry Pi 5 + Camera V3 + CSI Cable', cost: '~€128', url: 'https://www.amazon.com/s?k=Raspberry+Pi+5+Camera+Module+3' },
      { name: 'PCA9685 + 3× MG996R Servos', cost: '~€37', url: 'https://www.amazon.com/s?k=PCA9685+MG996R+Servo' },
      { name: 'TB6612FNG + 2× 12V JGA25-370 Gear Motors + PVC Belt', cost: '~€88', url: 'https://www.amazon.com/s?k=DIY+Mini+Conveyor+Belt+12V+PVC' },
      { name: 'IR Break-Beam + 5500K LED Strip + 5V/12V PSUs', cost: '~€57', url: 'https://www.amazon.com/s?k=5mm+IR+Break+Beam+Sensor+12V+COB+LED' }
    ]
  },
  {
    id: 'gravity_chute',
    badge: 'Alternative 1 · Fewest Parts & Lowest Cost',
    tagColor: '#10b981',
    name: 'Setup 2 · Gravity Slide Chute + 2 Servo Trapdoors',
    tagline: 'Zero conveyor belt, zero DC motors, zero motor driver — gravity slides each leaf past the camera and through 2 hinged floor trapdoors.',
    estCost: '€165 – €210',
    partCount: '7 parts (42% fewer!)',
    throughput: '20 – 35 leaves/min',
    fragility: 'Very Good (smooth slick polycarbonate chute)',
    scalability: 'Low-Medium (easy to widen chute, but hand-fed 1 leaf at a time)',
    bestFor: 'Fastest weekend build with minimum wiring, zero belt tracking headaches, and lowest cost.',
    pros: [
      'Eliminates conveyor belt, 2× DC gearmotors, TB6612FNG driver, and 12V motor PSU!',
      'Only 2 servos needed for 3 Lots (Trap 1 opens → Lot 1; Trap 2 opens → Lot 2; both closed → drops off end to Lot 3).',
      'Trivial to build wider (50 cm acrylic sheet) for huge tobacco leaves with just wood or 2020 framing.'
    ],
    cons: [
      'Requires hand-feeding (or a simple drop slot) one leaf at a time.',
      'Slide speed varies slightly with leaf dryness/friction — requires an optional lower IR beam before Trap 1 for rock-solid timing.'
    ],
    scalingNotes: 'To improve accuracy on varied leaf weights, add a second €7 IR break-beam right above Trapdoor 1 so the Pi knows the exact slide speed of each individual leaf!',
    svg: `
      <svg viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Gravity chute 2-trapdoor diagram">
        <rect width="460" height="170" rx="10" fill="#090d14"/>
        <text x="48" y="28" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="700">Hand Feed</text>
        <path d="M 35 38 L 415 112" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/>
        <rect x="98" y="14" width="68" height="32" rx="6" fill="#172554" stroke="#10b981" stroke-width="1.5"/>
        <text x="132" y="34" text-anchor="middle" fill="#6ee7b7" font-size="9.5" font-weight="700">Pi Cam V3</text>
        <line x1="90" y1="40" x2="90" y2="62" stroke="#c084fc" stroke-width="2" stroke-dasharray="3 2"/>
        <!-- Trapdoor 1 -->
        <line x1="190" y1="68" x2="220" y2="104" stroke="#10b981" stroke-width="4" stroke-linecap="round"/>
        <text x="200" y="60" fill="#6ee7b7" font-size="8.5" font-family="monospace">Trap 1</text>
        <!-- Trapdoor 2 -->
        <line x1="295" y1="88" x2="325" y2="124" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
        <text x="304" y="80" fill="#fcd34d" font-size="8.5" font-family="monospace">Trap 2</text>
        <!-- 3 Bins -->
        <rect x="180" y="122" width="62" height="30" rx="6" fill="#0d261f" stroke="#10b981"/>
        <text x="211" y="141" text-anchor="middle" fill="#6ee7b7" font-size="10" font-weight="700">LOT 1</text>
        <rect x="282" y="122" width="62" height="30" rx="6" fill="#291d0a" stroke="#f59e0b"/>
        <text x="313" y="141" text-anchor="middle" fill="#fcd34d" font-size="10" font-weight="700">LOT 2</text>
        <rect x="382" y="122" width="62" height="30" rx="6" fill="#2c1014" stroke="#ef4444"/>
        <text x="413" y="141" text-anchor="middle" fill="#fca5a5" font-size="10" font-weight="700">LOT 3</text>
        <text x="230" y="164" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">30° Smooth Polycarbonate Slide · ZERO Motors · Only 2 Servos</text>
      </svg>
    `,
    parts: [
      { name: 'Raspberry Pi 5 (4GB) + Pi Camera Module 3 + CSI Cable', cost: '~€115', url: 'https://www.amazon.com/s?k=Raspberry+Pi+5+4GB+Camera+Module+3' },
      { name: 'Clear Smooth Polycarbonate / Acrylic Sheet (120×50 cm, 4mm)', cost: '~€28', url: 'https://www.amazon.com/s?k=Polycarbonate+Sheet+4mm+Clear+Panel' },
      { name: '2× MG996R Servos + 5V 4A PSU (Direct Pi Hardware PWM — no PCA9685 needed!)', cost: '~€24', url: 'https://www.amazon.com/s?k=MG996R+Servo+2+Pack+5V+4A+Power+Supply' },
      { name: '5mm IR Break-Beam Sensor + 5V USB COB Daylight LED Bar', cost: '~€16', url: 'https://www.amazon.com/s?k=5mm+IR+Break+Beam+Sensor+5V+COB+LED+5500K' }
    ]
  },
  {
    id: 'pneumatic_airjet',
    badge: 'Alternative 2 · High Speed & Non-Contact',
    tagColor: '#f59e0b',
    name: 'Setup 3 · Pneumatic Air-Jet Sorter (Farm Compressor Powered)',
    tagline: 'Replaces mechanical servo paddles with 3× fast-acting 24V solenoid air valves & flat air-knife nozzles that blow leaves gently into side bins.',
    estCost: '€580 – €760',
    partCount: '11 parts',
    throughput: '120 – 200 leaves/min',
    fragility: 'Excellent (100% non-contact puff — never snags or tears dry leaves)',
    scalability: 'High (handles full-size 60 cm Virginie/Burley leaves at barn speed)',
    bestFor: 'Real farm harvest volumes where you already have a workshop air compressor.',
    pros: [
      'Zero mechanical arms touching brittle cured tobacco leaves — eliminates tearing & jams.',
      'Solenoid response time is ~15 ms (10× faster than an MG996R servo!), enabling 3× faster belt speed.',
      'Scales effortlessly to wider 60 cm belts just by adding a second parallel nozzle per lot.'
    ],
    cons: [
      'Requires a standard farm air compressor (regulated down to 2.5–4 bar with a water/oil trap filter).',
      'Audible air-puff noise during sorting; needs 24V PSU + MOSFET driver board.'
    ],
    scalingNotes: 'Use a pressure regulator (2–3 bar) + flat fan nozzles (not pinpoint jets!) so the air lifts the whole leaf evenly into a mesh-backed deceleration bin.',
    svg: `
      <svg viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pneumatic air-jet sorter diagram">
        <rect width="460" height="170" rx="10" fill="#090d14"/>
        <rect x="20" y="72" width="415" height="26" rx="10" fill="#161b22" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="52" y="24" width="70" height="40" rx="6" fill="#172554" stroke="#38bdf8" stroke-width="1.5"/>
        <text x="87" y="43" text-anchor="middle" fill="#bae6fd" font-size="9.5" font-weight="700">Global Cam</text>
        <text x="87" y="56" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">LED Tunnel</text>
        <!-- Air Manifold Bar -->
        <rect x="175" y="16" width="215" height="16" rx="4" fill="#334155" stroke="#f59e0b" stroke-width="1.5"/>
        <text x="282" y="28" text-anchor="middle" fill="#fde68a" font-size="8.5" font-weight="700" font-family="monospace">3-BAR AIR MANIFOLD + 24V SOLENOIDS</text>
        <!-- Air Jets -->
        <path d="M 210 32 L 210 68 M 202 58 L 210 70 L 218 58" stroke="#10b981" stroke-width="2.2" fill="none"/>
        <path d="M 282 32 L 282 68 M 274 58 L 282 70 L 290 58" stroke="#f59e0b" stroke-width="2.2" fill="none"/>
        <path d="M 354 32 L 354 68 M 346 58 L 354 70 L 362 58" stroke="#ef4444" stroke-width="2.2" fill="none"/>
        <!-- Bins -->
        <rect x="180" y="114" width="60" height="32" rx="6" fill="#0d261f" stroke="#10b981"/>
        <text x="210" y="134" text-anchor="middle" fill="#6ee7b7" font-size="10" font-weight="700">LOT 1</text>
        <rect x="252" y="114" width="60" height="32" rx="6" fill="#291d0a" stroke="#f59e0b"/>
        <text x="282" y="134" text-anchor="middle" fill="#fcd34d" font-size="10" font-weight="700">LOT 2</text>
        <rect x="324" y="114" width="60" height="32" rx="6" fill="#2c1014" stroke="#ef4444"/>
        <text x="354" y="134" text-anchor="middle" fill="#fca5a5" font-size="10" font-weight="700">LOT 3</text>
        <text x="230" y="162" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">Non-Contact Flat Air-Knife Nozzles · 15ms Response · 60cm Wide Belt</text>
      </svg>
    `,
    parts: [
      { name: 'Raspberry Pi 5 + Global Shutter Camera (or Pi Cam V3) + LED Hood', cost: '~€160', url: 'https://www.amazon.com/s?k=Raspberry+Pi+Global+Shutter+Camera' },
      { name: '3× 24V Fast-Acting Pneumatic Solenoid Valves (1/4" NPT) + Manifold', cost: '~€75', url: 'https://www.amazon.com/s?k=24V+Pneumatic+Solenoid+Valve+1%2F4+Manifold+3+Station' },
      { name: '3× Flat Fan Air Blow-Off Nozzles + Pressure Regulator & Filter', cost: '~€55', url: 'https://www.amazon.com/s?k=Flat+Fan+Air+Jet+Blow+Off+Nozzle+1%2F4+NPT' },
      { name: '4-Channel Opto-Isolated MOSFET Driver Board + 24V 5A PSU', cost: '~€38', url: 'https://www.amazon.com/s?k=4+Channel+MOSFET+Trigger+Switch+Driver+Module+24V' },
      { name: 'Wide 50–60 cm Matte-Black Industrial PVC Conveyor Frame + 24V Motor', cost: '~€290', url: 'https://www.amazon.com/s?k=Small+PVC+Conveyor+Belt+Machine+Stainless+Steel' }
    ]
  },
  {
    id: 'vacuum_gantry',
    badge: 'Alternative 3 · Zero-Damage Flat Table',
    tagColor: '#c084fc',
    name: 'Setup 4 · Overhead Vacuum Pick-and-Place Inspection Table',
    tagline: 'Leaves lie completely flat on a backlit table; one static Stop-&-Snap photo grades multiple leaves at once, and a soft silicone vacuum cup lifts each into its crate.',
    estCost: '€410 – €520',
    partCount: '10 parts',
    throughput: '15 – 25 leaves/min',
    fragility: 'Best Possible (zero sliding friction — ideal for ultra-delicate Grade 1 leaves)',
    scalability: 'Medium (easy to enlarge table bed to 1.2m × 0.8m using 2040 extrusion rails)',
    bestFor: 'Ultra-fragile leaves, large irregular leaves, or when you want to spread 6–8 leaves flat at once without a singulator.',
    pros: [
      'No singulator needed! Operator lays a handful of leaves flat on the table — AI detects every leaf bounding box in one static zero-blur photo.',
      'Backlit matte table reveals holes, tears, and mold spots instantly by silhouette contrast.',
      'Soft silicone bellows suction cup lifts dry leaves gently without bending stems or tearing edges.'
    ],
    cons: [
      'Slower leaves/min than a continuous belt conveyor.',
      'Requires calibrating XY stepper gantry homing switches (GRBL / Klipper controller).'
    ],
    scalingNotes: 'An off-the-shelf large-format laser engraver XY frame (e.g. 80×80 cm belt gantry without the laser) gives you a ready-made mechanical XY robot for ~€140!',
    svg: `
      <svg viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Overhead vacuum gantry table diagram">
        <rect width="460" height="170" rx="10" fill="#090d14"/>
        <!-- Overhead Gantry Rail -->
        <rect x="28" y="20" width="404" height="10" rx="4" fill="#475569" stroke="#c084fc" stroke-width="1.5"/>
        <rect x="132" y="16" width="44" height="18" rx="4" fill="#1f1635" stroke="#c084fc" stroke-width="1.5"/>
        <line x1="154" y1="34" x2="154" y2="74" stroke="#cbd5e1" stroke-width="3"/>
        <path d="M 142 74 L 166 74 L 160 84 L 148 84 Z" fill="#c084fc"/>
        <text x="230" y="14" text-anchor="middle" fill="#e9d5ff" font-size="8.5" font-weight="700" font-family="monospace">XY BELT GANTRY + SILICONE VACUUM CUP</text>
        <!-- Backlit Flat Table -->
        <rect x="34" y="96" width="210" height="22" rx="6" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5"/>
        <ellipse cx="82" cy="94" rx="22" ry="6" fill="#dfb334"/>
        <ellipse cx="154" cy="94" rx="22" ry="6" fill="#b97a28"/>
        <ellipse cx="212" cy="94" rx="18" ry="6" fill="#6b3b1e"/>
        <text x="139" y="111" text-anchor="middle" fill="#bae6fd" font-size="9" font-weight="700">Flat Backlit Inspection Table</text>
        <!-- Drop Crates -->
        <rect x="266" y="106" width="52" height="36" rx="6" fill="#0d261f" stroke="#10b981"/>
        <text x="292" y="128" text-anchor="middle" fill="#6ee7b7" font-size="9.5" font-weight="700">LOT 1</text>
        <rect x="326" y="106" width="52" height="36" rx="6" fill="#291d0a" stroke="#f59e0b"/>
        <text x="352" y="128" text-anchor="middle" fill="#fcd34d" font-size="9.5" font-weight="700">LOT 2</text>
        <rect x="386" y="106" width="52" height="36" rx="6" fill="#2c1014" stroke="#ef4444"/>
        <text x="412" y="128" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700">LOT 3</text>
        <text x="230" y="162" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">1 Static Multi-Leaf Photo → Zero Singulator → Gentle Vacuum Pick &amp; Drop</text>
      </svg>
    `,
    parts: [
      { name: 'Raspberry Pi 5 + Pi Camera Module 3 Wide (covers full table)', cost: '~€128', url: 'https://www.amazon.com/s?k=Raspberry+Pi+Camera+Module+3+Wide' },
      { name: 'Large XY Aluminum Belt Gantry Frame Kit (NEMA 17 + GRBL Controller)', cost: '~€165', url: 'https://www.amazon.com/s?k=CoreXY+Aluminum+Gantry+Frame+NEMA+17+GRBL' },
      { name: '12V Micro Diaphragm Vacuum Pump + 3-Way Solenoid Release Valve', cost: '~€36', url: 'https://www.amazon.com/s?k=12V+Mini+Vacuum+Pump+Solenoid+Valve+Silicone+Suction+Cup' },
      { name: 'Soft Silicone Bellows Suction Cups (30mm) + Thin LED Lightbox Panel', cost: '~€58', url: 'https://www.amazon.com/s?k=Silicone+Bellows+Vacuum+Suction+Cup+30mm' }
    ]
  },
  {
    id: 'modular_multilane',
    badge: 'Alternative 4 · Built to Scale Big (Cooperative / Barn)',
    tagColor: '#ef4444',
    name: 'Setup 5 · Modular Multi-Lane Wide-Belt Line (Jetson / Hailo AI)',
    tagline: 'One wide-angle Global Shutter camera scans 3 parallel lanes simultaneously on an expandable 1m wide conveyor with modular DIN-rail ejector banks.',
    estCost: '€950 – €1,450',
    partCount: '12 industrial modules',
    throughput: '250 – 400+ leaves/min',
    fragility: 'Excellent (wide gentle belt + pneumatic/stepper drop chutes)',
    scalability: 'Industrial (snap on extra lanes or extra Lot 4/5/6 stations without adding cameras)',
    bestFor: 'Full-scale French tobacco farm / cooperative sorting tons of cured leaves per season.',
    pros: [
      'Scales throughput 4×–6× with ONE computer + ONE Global Shutter camera covering 3 parallel lanes!',
      'Easy to add extra quality grades later (e.g., Lot 1A / 1B / 2 / 3 / Green / Reject) by bolting on another ejector module.',
      '24V DIN-rail industrial wiring + IP65 dust-sealed enclosure survives dusty curing barns.'
    ],
    cons: [
      'Higher initial budget (~€1k+) and requires 24V industrial enclosure assembly.',
      'Needs a custom fine-tuned YOLOv8/MobileNet ONNX model exported for Jetson / Hailo-8L.'
    ],
    scalingNotes: 'Start with 1 active lane on a 90 cm frame, and simply bolt on Lane 2 & Lane 3 diverter manifolds when harvest volume grows — zero software rewrite required!',
    svg: `
      <svg viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Modular multi-lane wide belt diagram">
        <rect width="460" height="170" rx="10" fill="#090d14"/>
        <!-- 3 Parallel Lanes (Top-Down View) -->
        <rect x="20" y="24" width="350" height="114" rx="10" fill="#161b22" stroke="#94a3b8" stroke-width="1.5"/>
        <line x1="20" y1="62" x2="370" y2="62" stroke="#334155" stroke-dasharray="5 4"/>
        <line x1="20" y1="100" x2="370" y2="100" stroke="#334155" stroke-dasharray="5 4"/>
        <text x="52" y="47" fill="#94a3b8" font-size="9" font-family="monospace">LANE 1</text>
        <text x="52" y="85" fill="#94a3b8" font-size="9" font-family="monospace">LANE 2</text>
        <text x="52" y="123" fill="#94a3b8" font-size="9" font-family="monospace">LANE 3</text>
        <!-- Wide Vision Bar -->
        <rect x="115" y="18" width="24" height="126" rx="5" fill="#172554" stroke="#38bdf8" stroke-width="1.8"/>
        <text x="127" y="84" text-anchor="middle" fill="#bae6fd" font-size="8.5" font-weight="700" transform="rotate(-90 127 84)">1× WIDE CAM</text>
        <!-- Modular Ejector Banks -->
        <rect x="195" y="26" width="20" height="110" rx="4" fill="#0d261f" stroke="#10b981" stroke-width="1.5"/>
        <text x="205" y="84" text-anchor="middle" fill="#6ee7b7" font-size="8" font-weight="700" transform="rotate(-90 205 84)">LOT 1 BANK</text>
        <rect x="255" y="26" width="20" height="110" rx="4" fill="#291d0a" stroke="#f59e0b" stroke-width="1.5"/>
        <text x="265" y="84" text-anchor="middle" fill="#fcd34d" font-size="8" font-weight="700" transform="rotate(-90 265 84)">LOT 2 BANK</text>
        <rect x="315" y="26" width="20" height="110" rx="4" fill="#2c1014" stroke="#ef4444" stroke-width="1.5"/>
        <text x="325" y="84" text-anchor="middle" fill="#fca5a5" font-size="8" font-weight="700" transform="rotate(-90 325 84)">LOT 3 BANK</text>
        <!-- DIN Rail Control Box -->
        <rect x="382" y="34" width="66" height="94" rx="8" fill="#1e293b" stroke="#ef4444" stroke-width="1.5"/>
        <text x="415" y="66" text-anchor="middle" fill="#fecaca" font-size="9" font-weight="700">Pi 5 +</text>
        <text x="415" y="80" text-anchor="middle" fill="#fecaca" font-size="9" font-weight="700">Hailo-8L</text>
        <text x="415" y="98" text-anchor="middle" fill="#94a3b8" font-size="8" font-family="monospace">24V DIN</text>
        <text x="415" y="110" text-anchor="middle" fill="#94a3b8" font-size="8" font-family="monospace">IP65 Box</text>
        <text x="230" y="160" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">Top-Down View: 3 Parallel Lanes · Snap-On Ejector Banks · 300+ Leaves/Min</text>
      </svg>
    `,
    parts: [
      { name: 'Raspberry Pi 5 + Official Hailo-8L AI HAT+ (26 TOPS) or Jetson Orin Nano', cost: '~€220', url: 'https://www.amazon.com/s?k=Raspberry+Pi+AI+HAT+Hailo+8L' },
      { name: 'USB3 Industrial Global Shutter Camera + 6mm Wide C-Mount Lens', cost: '~€145', url: 'https://www.amazon.com/s?k=Global+Shutter+USB+Camera+Industrial+Low+Distortion' },
      { name: 'IP65 Dust-Proof Control Cabinet + 24V MeanWell DIN-Rail PSU + 16-Ch Relay/MOSFET', cost: '~€180', url: 'https://www.amazon.com/s?k=Mean+Well+24V+DIN+Rail+Power+Supply+IP65+Enclosure' },
      { name: 'Modular 90cm Wide Belt Frame + 9× Pneumatic Valve Manifold (3 Lanes × 3 Lots)', cost: '~€580', url: 'https://www.amazon.com/s?k=24V+Pneumatic+Solenoid+Valve+Manifold+8+Station' }
    ]
  }
];

export function renderAlternativeSetupsHTML() {
  const compareRows = ALTERNATIVE_SETUPS.map(
    (s) => `
      <tr>
        <td>
          <strong>${s.name.replace(/^Setup \d+ · /, '')}</strong>
          <div class="muted" style="font-size:0.72rem;margin-top:2px;">${s.badge}</div>
        </td>
        <td style="white-space:nowrap;font-weight:700;">${s.estCost}</td>
        <td>${s.partCount}</td>
        <td>${s.throughput}</td>
        <td>${s.fragility}</td>
        <td>${s.scalability}</td>
      </tr>
    `
  ).join('');

  const cards = ALTERNATIVE_SETUPS.map(
    (s) => `
      <article class="alt-setup-card" style="border-top: 3px solid ${s.tagColor};">
        <div class="alt-setup-head">
          <div>
            <span class="alt-badge" style="color:${s.tagColor};border-color:${s.tagColor}55;background:${s.tagColor}18;">${s.badge}</span>
            <h3>${s.name}</h3>
            <p class="alt-tagline">${s.tagline}</p>
          </div>
          <div class="alt-stats-pills">
            <span class="badge-chip">💰 ${s.estCost}</span>
            <span class="badge-chip">🧩 ${s.partCount}</span>
            <span class="badge-chip">⚡ ${s.throughput}</span>
            <button type="button" class="sim-action-btn primary" data-launch-setup="${s.id}">▶ Open 3D Simulation</button>
          </div>
        </div>

        <div class="alt-setup-body">
          <div class="alt-svg-wrap">${s.svg}</div>

          <div class="alt-details-col">
            <div class="alt-best-for"><strong>Best for:</strong> ${s.bestFor}</div>
            <div class="alt-pros-cons">
              <div>
                <span class="pc-title good">✓ Strengths</span>
                <ul>${s.pros.map((p) => `<li>${p}</li>`).join('')}</ul>
              </div>
              <div>
                <span class="pc-title warn">⚠ Trade-offs</span>
                <ul>${s.cons.map((c) => `<li>${c}</li>`).join('')}</ul>
              </div>
            </div>
            <div class="alt-scale-note"><strong>Scaling tip:</strong> ${s.scalingNotes}</div>
          </div>
        </div>

        <div class="alt-parts-strip">
          <span class="op-step-tag">Core Hardware Parts &amp; Buy Links:</span>
          <div class="alt-parts-grid">
            ${s.parts
              .map(
                (p) => `
              <a class="alt-part-chip" href="${p.url}" target="_blank" rel="noopener noreferrer">
                <span class="alt-part-name">${p.name}</span>
                <span class="alt-part-cost">${p.cost} ↗</span>
              </a>
            `
              )
              .join('')}
          </div>
        </div>
      </article>
    `
  ).join('');

  return `
    <div class="alt-setups-shell">
      <div class="guide-card">
        <h2>5 Tobacco Leaf Sorting Architectures — From Fewest Parts to Full Farm Scale</h2>
        <p class="muted">
          Every setup below runs the exact same <strong>LeafSort Vision</strong> AI grading app (Lot 1 / Lot 2 / Lot 3). Pick the mechanical setup that matches your budget, leaf fragility, and seasonal harvest volume.
        </p>
        <div class="bom-table-wrap" style="margin-top:10px;">
          <table class="bom-table">
            <thead>
              <tr>
                <th scope="col">Architecture</th>
                <th scope="col">Est. Cost</th>
                <th scope="col">Parts</th>
                <th scope="col">Throughput</th>
                <th scope="col">Dry-Leaf Safety</th>
                <th scope="col">Scalability</th>
              </tr>
            </thead>
            <tbody>
              ${compareRows}
            </tbody>
          </table>
        </div>
      </div>

      <div class="alt-cards-stack">
        ${cards}
      </div>
    </div>
  `;
}
