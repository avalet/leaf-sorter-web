/**
 * Safe Live Python Controller Parser & Evaluator for LeafSort Vision 3D Simulator
 * Parses real Raspberry Pi Python configuration constants & `def route_leaf(...)`
 * so the user can edit Python live during simulation and see immediate physical effects.
 */

export const RECOMMENDED_PYTHON_CODE = `# ============================================================
# LeafSort Vision — Raspberry Pi 5 Live Sorter Configuration
# Edit constants or route_leaf() below & click Apply Code Live!
# ============================================================

# 1. Conveyor & Singulator Speed / Leaf Spacing
BELT_SPEED_CM_S = 26.0        # Main PVC belt speed (8 - 75 cm/s)
FEED_SPEED_RATIO = 0.42       # Slow feeder ratio (< 1.0 pulls leaves apart)
SINGULATOR_GAP_MS = 1350      # Delay between leaves (ms) to prevent overlap

# 2. IR Break-Beam (GPIO 17) -> Camera Center Timing
CAPTURE_DELAY_MS = 190        # 5 cm / 26 cm/s = ~192 ms to center leaf
MODE_PAUSE_ON_CAPTURE = False # True = briefly pause belt for sharp photo

# 3. Servo Diverter Gates (PCA9685 I2C Channels 0, 1, 2)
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
GATE_TIMING_OFFSET_MS = 0     # Calibration nudge (-700 to +700 ms)
GATE_HOLD_MS = 540            # Time paddle holds across belt (ms)
GATE_OPEN_ANGLE = 52          # Sweep angle across belt (deg, 0-80)
GATE_REST_ANGLE = 0           # Retracted angle flush with rail (deg)

# 4. AI Sorting Decision Logic (runs on every leaf verdict)
MIN_CONFIDENCE = 0.72         # Below this -> Reject / Unsure bin

def route_leaf(lot, confidence, uniformity):
    if confidence < MIN_CONFIDENCE:
        return None
    if lot == "lot1" and uniformity < 55:
        return "lot2"
    return lot
`;

export const CODE_PRESETS = {
  recommended: RECOMMENDED_PYTHON_CODE,
  clumped: RECOMMENDED_PYTHON_CODE
    .replace('SINGULATOR_GAP_MS = 1350', 'SINGULATOR_GAP_MS = 340')
    .replace('FEED_SPEED_RATIO = 0.42', 'FEED_SPEED_RATIO = 0.90'),
  late_gate: RECOMMENDED_PYTHON_CODE
    .replace('GATE_TIMING_OFFSET_MS = 0', 'GATE_TIMING_OFFSET_MS = 440'),
  fast_blur: RECOMMENDED_PYTHON_CODE
    .replace('BELT_SPEED_CM_S = 26.0', 'BELT_SPEED_CM_S = 56.0')
    .replace('CAPTURE_DELAY_MS = 190', 'CAPTURE_DELAY_MS = 190'),
  stop_snap: RECOMMENDED_PYTHON_CODE
    .replace('MODE_PAUSE_ON_CAPTURE = False', 'MODE_PAUSE_ON_CAPTURE = True')
    .replace('BELT_SPEED_CM_S = 26.0', 'BELT_SPEED_CM_S = 34.0')
    .replace('CAPTURE_DELAY_MS = 190', 'CAPTURE_DELAY_MS = 145'),
  swapped: RECOMMENDED_PYTHON_CODE
    .replace('"lot1": 0,', '"lot1": 2,')
    .replace('"lot3": 2,', '"lot3": 0,')
};

function stripInlineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) return line.slice(0, i);
  }
  return line;
}

function parsePythonDict(dictText, keyName) {
  // Convert single quotes to double quotes & strip trailing commas before closing brace
  const jsonLike = dictText
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/,\s*}/g, '}');
  try {
    const obj = JSON.parse(jsonLike);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error(`${keyName} must be a Python dictionary`);
    }
    return obj;
  } catch (err) {
    throw new Error(`Invalid dictionary syntax in ${keyName}: ${err.message}`);
  }
}

function translatePyExpr(expr) {
  const cleaned = expr.trim();
  // Whitelist-check against unsafe JS injection tokens
  if (/\b(window|document|globalThis|fetch|eval|Function|constructor|prototype|__proto__|import|require)\b/.test(cleaned)) {
    throw new Error(`Disallowed identifier in expression: ${cleaned}`);
  }
  return cleaned
    .replace(/\bNone\b/g, 'null')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/\band\b/g, '&&')
    .replace(/\bor\b/g, '||')
    .replace(/\bnot\s+/g, '!')
    .replace(/==/g, '===')
    .replace(/!=/g, '!==');
}

function compileRouteLeaf(lines, startIdx, constants) {
  const bodyLines = [];
  let baseIndent = null;

  for (let i = startIdx + 1; i < lines.length; i++) {
    const raw = stripInlineComment(lines[i]).replace(/\s+$/, '');
    if (!raw.trim()) continue;
    const indent = raw.match(/^(\s*)/)[1].length;
    if (indent === 0) break; // exited function block
    if (baseIndent === null) baseIndent = indent;
    const trimmed = raw.trim();
    // Skip docstrings
    if (/^("""|''')/.test(trimmed)) continue;
    bodyLines.push({ indent, text: trimmed, lineNo: i + 1 });
  }

  if (bodyLines.length === 0) {
    throw new Error('route_leaf() has an empty body. Add at least `return lot`.');
  }

  const jsLines = [];
  const indentStack = [baseIndent];

  const closeToIndent = (targetIndent) => {
    while (indentStack.length > 1 && indentStack[indentStack.length - 1] > targetIndent) {
      indentStack.pop();
      jsLines.push('}');
    }
  };

  for (const item of bodyLines) {
    closeToIndent(item.indent);
    const t = item.text;

    if (/^if\s+(.+):$/.test(t)) {
      const cond = translatePyExpr(t.match(/^if\s+(.+):$/)[1]);
      jsLines.push(`if (${cond}) {`);
      indentStack.push(item.indent + 4);
    } else if (/^elif\s+(.+):$/.test(t)) {
      const cond = translatePyExpr(t.match(/^elif\s+(.+):$/)[1]);
      jsLines.push(`else if (${cond}) {`);
      indentStack.push(item.indent + 4);
    } else if (/^else\s*:$/.test(t)) {
      jsLines.push('else {');
      indentStack.push(item.indent + 4);
    } else if (/^return\b(.*)$/.test(t)) {
      const retExpr = t.replace(/^return\b/, '').trim();
      jsLines.push(`return ${retExpr ? translatePyExpr(retExpr) : 'null'};`);
    } else if (/^[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*.+$/.test(t)) {
      const [, varName, rhs] = t.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
      jsLines.push(`let ${varName} = ${translatePyExpr(rhs)};`);
    } else if (t === 'pass') {
      jsLines.push(';');
    } else {
      throw new Error(`Line ${item.lineNo}: Unsupported Python statement inside route_leaf(): "${t}"`);
    }
  }
  closeToIndent(baseIndent);
  jsLines.push('return null;');

  const constDecls = Object.entries(constants)
    .filter(([, v]) => typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string')
    .map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`)
    .join('\n');

  const fnSource = `"use strict";\n${constDecls}\n${jsLines.join('\n')}`;
  try {
    const fn = new Function('lot', 'confidence', 'uniformity', fnSource);
    // Smoke-test compiled function with sample inputs
    const testVal = fn('lot1', 0.92, 85);
    if (testVal !== null && testVal !== undefined && typeof testVal !== 'string') {
      throw new Error('route_leaf() must return "lot1", "lot2", "lot3", or None');
    }
    return fn;
  } catch (err) {
    throw new Error(`Error compiling route_leaf(): ${err.message}`);
  }
}

export function parseAndCompilePython(sourceText) {
  const lines = sourceText.replace(/\r\n/g, '\n').split('\n');
  const parsed = {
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
    MODE_PAUSE_ON_CAPTURE: false
  };

  let routeDefIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const stripped = stripInlineComment(lines[i]).trim();
    if (!stripped) continue;

    if (/^def\s+route_leaf\s*\(\s*lot\s*,\s*confidence\s*,\s*uniformity\s*\)\s*:$/.test(stripped)) {
      routeDefIdx = i;
      break;
    }

    const assignMatch = stripped.match(/^([A-Z0-9_]+)\s*=\s*(.+)$/);
    if (!assignMatch) continue;
    const [, key, rawVal] = assignMatch;
    let valStr = rawVal.trim();

    // Multi-line dictionary support
    if (valStr.startsWith('{') && !valStr.includes('}')) {
      let combined = valStr;
      while (i + 1 < lines.length && !combined.includes('}')) {
        i++;
        combined += ' ' + stripInlineComment(lines[i]).trim();
      }
      parsed[key] = parsePythonDict(combined, key);
    } else if (valStr.startsWith('{')) {
      parsed[key] = parsePythonDict(valStr, key);
    } else if (valStr === 'True' || valStr === 'False') {
      parsed[key] = valStr === 'True';
    } else if (/^-?\d+(\.\d+)?$/.test(valStr)) {
      parsed[key] = Number(valStr);
    } else if (/^["'].*["']$/.test(valStr)) {
      parsed[key] = valStr.slice(1, -1);
    } else {
      throw new Error(`Line ${i + 1}: Cannot parse value "${valStr}" for ${key}`);
    }
  }

  // Clamp physical bounds safely so rendering never breaks
  parsed.BELT_SPEED_CM_S = Math.max(5, Math.min(80, Number(parsed.BELT_SPEED_CM_S) || 26));
  parsed.FEED_SPEED_RATIO = Math.max(0.15, Math.min(1.0, Number(parsed.FEED_SPEED_RATIO) || 0.42));
  parsed.SINGULATOR_GAP_MS = Math.max(180, Math.min(5000, Number(parsed.SINGULATOR_GAP_MS) || 1350));
  parsed.CAPTURE_DELAY_MS = Math.max(0, Math.min(1500, Number(parsed.CAPTURE_DELAY_MS) || 190));
  parsed.MIN_CONFIDENCE = Math.max(0.05, Math.min(0.99, Number(parsed.MIN_CONFIDENCE) || 0.72));
  parsed.GATE_TIMING_OFFSET_MS = Math.max(-1500, Math.min(1500, Number(parsed.GATE_TIMING_OFFSET_MS) || 0));
  parsed.GATE_HOLD_MS = Math.max(80, Math.min(3500, Number(parsed.GATE_HOLD_MS) || 540));
  parsed.GATE_OPEN_ANGLE = Math.max(0, Math.min(85, Number(parsed.GATE_OPEN_ANGLE) || 52));
  parsed.GATE_REST_ANGLE = Math.max(0, Math.min(45, Number(parsed.GATE_REST_ANGLE) || 0));

  if (routeDefIdx >= 0) {
    parsed.routeLeafFn = compileRouteLeaf(lines, routeDefIdx, parsed);
  } else {
    parsed.routeLeafFn = (lot, conf) => (conf < parsed.MIN_CONFIDENCE ? null : lot);
  }

  return parsed;
}
