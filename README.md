# LeafSort Vision

Mobile-first web object recognizer, custom **Lot 1 / Lot 2 / Lot 3** sorting prototype (built for grading cured tobacco leaves — Virginie / Burley), and interactive **3D Automated Conveyor & Raspberry Pi Sorter Lab**.

**Live App (HTTPS for phone camera):** https://avalet.github.io/leaf-sorter-web/

## Features
- **Lot 1 / 2 / 3 Custom Sorter (On-Device ML):** Uses TensorFlow.js (`MobileNet v2` + `KNN Classifier`) directly in your phone or Raspberry Pi browser. Hold to capture 15–20 angles per lot and classify live offline with confidence bars, center-crop ROI, live color & uniformity readout, haptic/audio feedback, session tally, Save / Export / Import JSON models, and a built-in **Raspberry Pi WebSocket Hardware Bridge** (`ws://localhost:8765`).
- **Instant Scan (Zero Training):** Uses `COCO-SSD` (live bounding boxes) + `MobileNet v2` (1,000+ ImageNet classes) with no training required.
- **3D Sorter & Pi Lab (Interactive 3D Simulation + Hardware Blueprint):**
  - **Phase 1 — Learning Process (3D):** Simulates loading Lot 1 → Lot 2 → Lot 3 crates into a vibratory singulator hopper + silicone retard flap + speed-up transfer roller that separates leaves 1-by-1 for overhead Pi Camera scanning and AI training, with manual Return Box swapping.
  - **Phase 2 — AI Sorting Process (3D):** Simulates mixed-harvest separation, IR break-beam triggering, Pi Camera overhead classification (`leaf-sorter-web`), live WebSocket signal pulses to a 3D Raspberry Pi 5 + PCA9685 board, and 3 MG996R servo diverter gates guiding leaves into interactive Collection Boxes (with fill tracking and floor spills if a box is removed or full).
  - **Live Editable Raspberry Pi Python Code:** Edit belt speed, singulator gap, capture delay, gate timings, servo angles, chute mapping, and `route_leaf()` logic live while the 3D belt runs — plus quick experiment presets and a **Reset to Recommended Code** button.
  - **Complete Option 1 Hardware Blueprint:** Step-by-step Raspberry Pi 5 + Camera Module 3 setup guide, full Bill of Materials with model names and Amazon / vendor links, interactive filterable SVG wiring diagram, and downloadable `raspberry-pi/pi_sorter_server.py`.
- **Local Dev:** Run `npm install && npm start` for a local HTTPS + QR connect server.
