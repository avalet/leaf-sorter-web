#!/usr/bin/env python3
"""
LeafSort Vision — Raspberry Pi 5 Automated Tobacco Leaf Sorter Server
Connects https://avalet.github.io/leaf-sorter-web/ (via WebSocket :8765)
to your physical Conveyor Belt, Singulator Feeder, IR Break-Beam Sensor,
and 3× MG996R Servo Diverter Gates via PCA9685 + TB6612FNG.

Supports BOTH:
  - Continuous Flow (MODE_PAUSE_ON_CAPTURE = False)
  - Synchronized Stop & Snap (MODE_PAUSE_ON_CAPTURE = True) with BeltClock
    so downstream diverter gates freeze cleanly whenever the belt pauses!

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
# LIVE TUNABLE PARAMETERS & ROUTING LOGIC
# ============================================================================
BELT_SPEED_CM_S = 26.0          # Main PVC belt speed (8 - 75 cm/s)
FEED_SPEED_RATIO = 0.42         # Slow feeder ratio (< 1.0 pulls leaves apart)
SINGULATOR_GAP_MS = 1350        # Delay between leaves (ms) to prevent overlap

CAPTURE_DELAY_MS = 190          # 5 cm / 26 cm/s = ~192 ms to center leaf
MODE_PAUSE_ON_CAPTURE = False   # True = Synchronized Stop & Snap (zero blur)
STOP_SETTLE_MS = 120            # Wait after belt halts so leaf stops vibrating
SNAP_HOLD_MS = 140              # Hold still while camera captures & AI grades
SYNC_GATES_TO_BELT_CLOCK = True # Freeze gate countdown whenever belt stops!

GATE_POSITIONS_CM = {
    "lot1": 32.0,   # Distance from camera lens to Gate 1 (cm)
    "lot2": 58.0,   # Distance from camera lens to Gate 2 (cm)
    "lot3": 84.0,   # Distance from camera lens to Gate 3 (cm)
}
LOT_TO_CHANNEL = {
    "lot1": 0,      # MG996R Ch 0 -> Box 1 (Lot 1)
    "lot2": 1,      # MG996R Ch 1 -> Box 2 (Lot 2)
    "lot3": 2,      # MG996R Ch 2 -> Box 3 (Lot 3)
}
GATE_TIMING_OFFSET_MS = 0       # Calibration nudge (-700 to +700 ms)
GATE_HOLD_MS = 540              # Time paddle holds across belt (ms)
GATE_OPEN_ANGLE = 52            # Sweep angle across belt (deg, 0-80)
GATE_REST_ANGLE = 0             # Retracted angle flush with rail (deg)

MIN_CONFIDENCE = 0.72           # Below this -> Reject / Unsure bin


def route_leaf(lot, confidence, uniformity):
    if confidence < MIN_CONFIDENCE:
        return None
    if lot == "lot1" and uniformity < 55:
        return "lot2"
    return lot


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
        """Sleeps until the conveyor belt has actually moved for duration_s seconds."""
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
        # Advance leaf exactly to camera center using BeltClock
        await self.belt_clock.sleep_belt(CAPTURE_DELAY_MS / 1000.0)
        if MODE_PAUSE_ON_CAPTURE and self.belt_running:
            async with self._snap_lock:
                # 1. Halt both Main Belt & Singulator (freezes BeltClock!)
                self.belt_paused_for_snap = True
                self._apply_motor_outputs()
                # 2. Settle vibration before snapping still photo
                await asyncio.sleep(STOP_SETTLE_MS / 1000.0)
                await self.broadcast({
                    "event": "ir_trigger",
                    "paused": True,
                    "belt_clock": round(self.belt_clock.now(), 4),
                    "ts": int(time.time() * 1000),
                })
                # 3. Hold still while browser classifies frame
                await asyncio.sleep(SNAP_HOLD_MS / 1000.0)
                # 4. Resume belt & BeltClock in lockstep
                self.belt_paused_for_snap = False
                self._apply_motor_outputs()
        else:
            await self.broadcast({
                "event": "ir_trigger",
                "paused": False,
                "belt_clock": round(self.belt_clock.now(), 4),
                "ts": int(time.time() * 1000),
            })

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

        log.info(
            "[PCA9685] Scheduled Ch%d (%s) in %.0fms (%s), hold %dms @ %d°",
            ch,
            lot_key,
            delay_s * 1000,
            "BeltClock-SYNC" if SYNC_GATES_TO_BELT_CLOCK else "wall-clock",
            GATE_HOLD_MS,
            GATE_OPEN_ANGLE,
        )

        if SYNC_GATES_TO_BELT_CLOCK and not manual_test:
            await self.belt_clock.sleep_belt(delay_s)
        else:
            await asyncio.sleep(delay_s)

        if HARDWARE_AVAILABLE:
            self.kit.servo[ch].angle = GATE_OPEN_ANGLE

        if SYNC_GATES_TO_BELT_CLOCK and not manual_test:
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
