# LeafSort Vision

Mobile-first web object recognizer & custom **Lot 1 / Lot 2 / Lot 3** sorting prototype (built for grading cured tobacco leaves — Virginie / Burley — and testable immediately with everyday items).

**Live App (HTTPS for phone camera):** https://avalet.github.io/leaf-sorter-web/

## Features
- **Lot 1 / 2 / 3 Custom Sorter (On-Device ML):** Uses TensorFlow.js (`MobileNet v2` + `KNN Classifier`) directly in your phone browser. Hold to capture 15–20 angles per lot and classify live offline with confidence bars, center-crop ROI, live color & uniformity readout, haptic/audio feedback, session tally, and Save / Export / Import JSON models.
- **Instant Scan (Zero Training):** Uses `COCO-SSD` (live bounding boxes) + `MobileNet v2` (1,000+ ImageNet classes) with no training required.
- **Local Dev:** Run `npm install && npm start` for a local HTTPS + QR connect server.
