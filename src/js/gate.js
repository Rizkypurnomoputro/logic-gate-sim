/**
 * LogicLab EE-SIM v3.0 — Hybrid Electrical & Digital Component Library
 * Supports 3-state logic (0, 1, Z) + analog nodal telemetry (Voltage V, Current mA,
 * Power mW), 90° schematic rotation, IEEE symbols, and transparency-only animations.
 */

const LOGIC = {
  LOW: 0,
  HIGH: 1,
  Z: null,
};

const LED_COLORS = {
  RED: { hex: "#ef4444", rgba: "239, 68, 68", vf: 2.0 },
  GREEN: { hex: "#10b981", rgba: "16, 185, 129", vf: 2.2 },
  YELLOW: { hex: "#f59e0b", rgba: "245, 158, 11", vf: 2.1 },
  BLUE: { hex: "#38bdf8", rgba: "56, 189, 248", vf: 3.2 },
};

const COMPONENT_SPECS = {
  VCC: {
    name: "DC Power Supply",
    width: 68,
    height: 46,
    inputs: [],
    outputs: [{ name: "+V", rx: 34, ry: 0 }],
    isSource: true,
  },
  GND: {
    name: "Ground Reference (0V)",
    width: 56,
    height: 48,
    inputs: [{ name: "GND", rx: -28, ry: 0 }],
    outputs: [],
    isGround: true,
  },
  RESISTOR: {
    name: "Resistor (Ω)",
    width: 84,
    height: 40,
    inputs: [{ name: "P1", rx: -42, ry: 0 }],
    outputs: [{ name: "P2", rx: 42, ry: 0 }],
    isPassive: true,
  },
  LAMP: {
    name: "Indicator Lamp",
    width: 72,
    height: 54,
    inputs: [{ name: "IN", rx: -36, ry: 0 }],
    outputs: [{ name: "GND", rx: 36, ry: 0 }],
    isLoad: true,
  },
  LED: {
    name: "LED Diode",
    width: 74,
    height: 50,
    inputs: [{ name: "A (+)", rx: -37, ry: 0 }],
    outputs: [{ name: "K (−)", rx: 37, ry: 0 }],
    isLoad: true,
  },
  BUZZER: {
    name: "Piezo Buzzer",
    width: 72,
    height: 52,
    inputs: [{ name: "+", rx: -36, ry: 0 }],
    outputs: [{ name: "−", rx: 36, ry: 0 }],
    isLoad: true,
  },
  SWITCH: {
    name: "Toggle Switch",
    width: 72,
    height: 44,
    inputs: [{ name: "IN", rx: -36, ry: 0 }],
    outputs: [{ name: "OUT", rx: 36, ry: 0 }],
    isSource: true,
  },
  PUSH_BUTTON: {
    name: "Momentary Push Button",
    width: 74,
    height: 44,
    inputs: [{ name: "IN", rx: -37, ry: 0 }],
    outputs: [{ name: "OUT", rx: 37, ry: 0 }],
    isSource: true,
  },
  CLOCK: {
    name: "Clock Generator",
    width: 72,
    height: 46,
    inputs: [],
    outputs: [{ name: "CLK", rx: 36, ry: 0 }],
    isSource: true,
  },
  VOLTMETER: {
    name: "Digital Voltmeter",
    width: 76,
    height: 48,
    inputs: [{ name: "V+", rx: -38, ry: 0 }],
    outputs: [],
    isSink: true,
  },
  PROBE: {
    name: "Logic Probe",
    width: 58,
    height: 44,
    inputs: [{ name: "IN", rx: -29, ry: 0 }],
    outputs: [],
    isSink: true,
  },
  HEX_DISPLAY: {
    name: "4-Bit Hex Display",
    width: 76,
    height: 92,
    inputs: [
      { name: "D3", rx: -38, ry: -30 },
      { name: "D2", rx: -38, ry: -10 },
      { name: "D1", rx: -38, ry: 10 },
      { name: "D0", rx: -38, ry: 30 },
    ],
    outputs: [],
    isSink: true,
  },
  BUFFER: {
    name: "Buffer",
    width: 74,
    height: 48,
    inputs: [{ name: "A", rx: -37, ry: 0 }],
    outputs: [{ name: "Y", rx: 37, ry: 0 }],
  },
  NOT: {
    name: "NOT Inverter",
    width: 78,
    height: 48,
    inputs: [{ name: "A", rx: -39, ry: 0 }],
    outputs: [{ name: "Y", rx: 39, ry: 0 }],
  },
  AND: {
    name: "AND Gate",
    width: 82,
    height: 54,
    inputs: [
      { name: "A", rx: -41, ry: -14 },
      { name: "B", rx: -41, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 41, ry: 0 }],
  },
  NAND: {
    name: "NAND Gate",
    width: 88,
    height: 54,
    inputs: [
      { name: "A", rx: -44, ry: -14 },
      { name: "B", rx: -44, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 44, ry: 0 }],
  },
  OR: {
    name: "OR Gate",
    width: 82,
    height: 54,
    inputs: [
      { name: "A", rx: -41, ry: -14 },
      { name: "B", rx: -41, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 41, ry: 0 }],
  },
  NOR: {
    name: "NOR Gate",
    width: 88,
    height: 54,
    inputs: [
      { name: "A", rx: -44, ry: -14 },
      { name: "B", rx: -44, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 44, ry: 0 }],
  },
  XOR: {
    name: "XOR Gate",
    width: 86,
    height: 54,
    inputs: [
      { name: "A", rx: -43, ry: -14 },
      { name: "B", rx: -43, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 43, ry: 0 }],
  },
  XNOR: {
    name: "XNOR Gate",
    width: 92,
    height: 54,
    inputs: [
      { name: "A", rx: -46, ry: -14 },
      { name: "B", rx: -46, ry: 14 },
    ],
    outputs: [{ name: "Y", rx: 46, ry: 0 }],
  },
  D_FF: {
    name: "D Flip-Flop",
    width: 88,
    height: 76,
    inputs: [
      { name: "D", rx: -44, ry: -18 },
      { name: "CLK", rx: -44, ry: 18 },
    ],
    outputs: [
      { name: "Q", rx: 44, ry: -18 },
      { name: "Q̄", rx: 44, ry: 18 },
    ],
    isSequential: true,
  },
  SR_LATCH: {
    name: "SR Latch",
    width: 88,
    height: 76,
    inputs: [
      { name: "S", rx: -44, ry: -18 },
      { name: "R", rx: -44, ry: 18 },
    ],
    outputs: [
      { name: "Q", rx: 44, ry: -18 },
      { name: "Q̄", rx: 44, ry: 18 },
    ],
    isSequential: true,
  },
  MUX_2TO1: {
    name: "2:1 Multiplexer",
    width: 84,
    height: 84,
    inputs: [
      { name: "I0", rx: -42, ry: -22 },
      { name: "I1", rx: -42, ry: 4 },
      { name: "SEL", rx: -42, ry: 28 },
    ],
    outputs: [{ name: "Y", rx: 42, ry: 0 }],
  },
};

const HEX_SEGMENTS = [
  [1, 1, 1, 1, 1, 1, 0], // 0
  [0, 1, 1, 0, 0, 0, 0], // 1
  [1, 1, 0, 1, 1, 0, 1], // 2
  [1, 1, 1, 1, 0, 0, 1], // 3
  [0, 1, 1, 0, 0, 1, 1], // 4
  [1, 0, 1, 1, 0, 1, 1], // 5
  [1, 0, 1, 1, 1, 1, 1], // 6
  [1, 1, 1, 0, 0, 0, 0], // 7
  [1, 1, 1, 1, 1, 1, 1], // 8
  [1, 1, 1, 1, 0, 1, 1], // 9
  [1, 1, 1, 0, 1, 1, 1], // A
  [0, 0, 1, 1, 1, 1, 1], // B
  [1, 0, 0, 1, 1, 1, 0], // C
  [0, 1, 1, 1, 1, 0, 1], // D
  [1, 0, 0, 1, 1, 1, 1], // E
  [1, 0, 0, 0, 1, 1, 1], // F
];

function formatResistance(ohms) {
  if (ohms >= 1000) {
    const k = ohms / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}kΩ`;
  }
  return `${ohms}Ω`;
}

class Gate {
  constructor(id, type, x, y, label = "") {
    const spec = COMPONENT_SPECS[type];
    if (!spec) throw new Error(`Unknown component type: ${type}`);

    this.id = id;
    this.type = type;
    this.x = x;
    this.y = y;
    this.width = spec.width;
    this.height = spec.height;
    this.label = label;
    this.rotation = 0; // 0, 90, 180, 270 degrees

    this.inputs = spec.inputs.map((p) => ({
      name: p.name,
      rx: p.rx,
      ry: p.ry,
      value: LOGIC.Z,
      voltage: 0,
    }));

    this.outputs = spec.outputs.map((p) => ({
      name: p.name,
      rx: p.rx,
      ry: p.ry,
      value:
        type === "VCC"
          ? LOGIC.HIGH
          : type === "D_FF" || type === "SR_LATCH"
            ? p.name === "Q̄"
              ? LOGIC.HIGH
              : LOGIC.LOW
            : LOGIC.LOW,
      voltage: type === "VCC" ? 5.0 : 0,
    }));

    this.nextOutputs = this.outputs.map((o) => o.value);
    this.nextVoltages = this.outputs.map((o) => o.voltage);

    // Electrical & Component Parameters
    this.supplyVoltage = 5.0; // For VCC
    this.resistance = 220; // Ohms for RESISTOR
    this.ledColor = "RED"; // RED, GREEN, YELLOW, BLUE
    this.switchState = type === "VCC" ? LOGIC.HIGH : LOGIC.LOW;

    // Live electrical telemetry computed each tick
    this.telemetry = {
      voltageDrop: 0,
      currentMa: 0,
      powerMw: 0,
      brightness: 0, // 0..1 for Lamp/LED
      overcurrent: false,
      hasReturnPath: false,
    };

    // Sequential states
    this.clockTimerMs = 0;
    this.lastClk = LOGIC.LOW;
    this.qState = LOGIC.LOW;
    this.qBarState = LOGIC.HIGH;

    // Transparency-only animation states
    this.spawnAlpha = 0.05;
    this.pulseAlpha = 0;
    this.wavePhase = 0;
  }

  rotate90() {
    this.rotation = (this.rotation + 90) % 360;
  }

  rotateLocalPoint(rx, ry) {
    switch (this.rotation) {
      case 90:
        return { x: -ry, y: rx };
      case 180:
        return { x: -rx, y: -ry };
      case 270:
        return { x: ry, y: -rx };
      default:
        return { x: rx, y: ry };
    }
  }

  getPinWorldPos(isOutput, index) {
    const list = isOutput ? this.outputs : this.inputs;
    const pin = list[index];
    const rotated = this.rotateLocalPoint(pin.rx, pin.ry);
    return {
      x: this.x + rotated.x,
      y: this.y + rotated.y,
    };
  }

  containsPoint(wx, wy) {
    const isSwapped = this.rotation === 90 || this.rotation === 270;
    const hw = (isSwapped ? this.height : this.width) / 2;
    const hh = (isSwapped ? this.width : this.height) / 2;
    return (
      wx >= this.x - hw &&
      wx <= this.x + hw &&
      wy >= this.y - hh &&
      wy <= this.y + hh
    );
  }

  readInput(index) {
    const val = this.inputs[index] ? this.inputs[index].value : LOGIC.Z;
    return val === LOGIC.HIGH ? 1 : 0;
  }

  toggleSwitch() {
    if (this.type === "SWITCH") {
      this.switchState =
        this.switchState === LOGIC.HIGH ? LOGIC.LOW : LOGIC.HIGH;
      this.pulseAlpha = 0.65;
    }
  }

  setMomentary(pressed) {
    if (this.type === "PUSH_BUTTON") {
      const next = pressed ? LOGIC.HIGH : LOGIC.LOW;
      if (this.switchState !== next) {
        this.switchState = next;
        this.pulseAlpha = 0.65;
      }
    }
  }

  stepClock() {
    if (this.type === "CLOCK") {
      this.switchState =
        this.switchState === LOGIC.HIGH ? LOGIC.LOW : LOGIC.HIGH;
      this.outputs[0].value = this.switchState;
      this.outputs[0].voltage = this.switchState ? 5.0 : 0;
      this.nextOutputs[0] = this.switchState;
      this.nextVoltages[0] = this.outputs[0].voltage;
      this.pulseAlpha = 0.55;
    }
  }

  advanceClock(dtMs, freqHz) {
    if (this.type !== "CLOCK") return;
    const halfPeriodMs = 500 / Math.max(0.1, freqHz);
    this.clockTimerMs += dtMs;
    if (this.clockTimerMs >= halfPeriodMs) {
      this.clockTimerMs %= halfPeriodMs;
      this.stepClock();
    }
  }

  /**
   * Phase 1: Evaluate next digital logic state and analog voltage.
   */
  evaluate() {
    const in0 = this.inputs[0];
    const in0Connected = in0 && in0.value !== LOGIC.Z;
    const in0Voltage = in0Connected ? in0.voltage : 0;

    switch (this.type) {
      case "VCC":
        this.nextOutputs[0] = LOGIC.HIGH;
        this.nextVoltages[0] = this.supplyVoltage;
        break;

      case "CLOCK":
        this.nextOutputs[0] = this.switchState;
        this.nextVoltages[0] = this.switchState === LOGIC.HIGH ? 5.0 : 0;
        break;

      case "SWITCH":
      case "PUSH_BUTTON": {
        if (this.switchState === LOGIC.LOW) {
          // Open contact
          this.nextOutputs[0] = in0Connected ? LOGIC.Z : LOGIC.LOW;
          this.nextVoltages[0] = 0;
        } else {
          // Closed contact: pass upstream supply if connected, else act as 5V source
          if (in0Connected) {
            this.nextOutputs[0] = in0.value;
            this.nextVoltages[0] = in0Voltage;
          } else {
            this.nextOutputs[0] = LOGIC.HIGH;
            this.nextVoltages[0] = 5.0;
          }
        }
        break;
      }

      case "RESISTOR": {
        if (!in0Connected) {
          this.nextOutputs[0] = LOGIC.Z;
          this.nextVoltages[0] = 0;
        } else {
          // Voltage is refined by nodal solver in CircuitEngine; pass signal downstream
          this.nextOutputs[0] = in0.value;
          this.nextVoltages[0] = this.telemetry.outVoltage ?? in0Voltage;
        }
        break;
      }

      case "LAMP":
      case "LED":
      case "BUZZER": {
        // Pass through return path while exposing terminal voltage
        this.nextOutputs[0] = in0Connected ? in0.value : LOGIC.Z;
        this.nextVoltages[0] = 0;
        break;
      }

      case "BUFFER": {
        const out = this.readInput(0);
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "NOT": {
        const out = this.readInput(0) ? 0 : 1;
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "AND": {
        const out = this.readInput(0) & this.readInput(1);
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "NAND": {
        const out = this.readInput(0) & this.readInput(1) ? 0 : 1;
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "OR": {
        const out = this.readInput(0) | this.readInput(1);
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "NOR": {
        const out = this.readInput(0) | this.readInput(1) ? 0 : 1;
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "XOR": {
        const out = this.readInput(0) ^ this.readInput(1);
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "XNOR": {
        const out = this.readInput(0) ^ this.readInput(1) ? 0 : 1;
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      case "D_FF": {
        const d = this.readInput(0);
        const clk = this.readInput(1);
        if (this.lastClk === 0 && clk === 1) {
          this.qState = d;
          this.qBarState = d ? 0 : 1;
        }
        this.lastClk = clk;
        this.nextOutputs[0] = this.qState;
        this.nextOutputs[1] = this.qBarState;
        this.nextVoltages[0] = this.qState ? 5.0 : 0;
        this.nextVoltages[1] = this.qBarState ? 5.0 : 0;
        break;
      }

      case "SR_LATCH": {
        const s = this.readInput(0);
        const r = this.readInput(1);
        if (s === 1 && r === 0) {
          this.qState = 1;
          this.qBarState = 0;
        } else if (s === 0 && r === 1) {
          this.qState = 0;
          this.qBarState = 1;
        } else if (s === 1 && r === 1) {
          this.qState = 0;
          this.qBarState = 0;
        }
        this.nextOutputs[0] = this.qState;
        this.nextOutputs[1] = this.qBarState;
        this.nextVoltages[0] = this.qState ? 5.0 : 0;
        this.nextVoltages[1] = this.qBarState ? 5.0 : 0;
        break;
      }

      case "MUX_2TO1": {
        const i0 = this.readInput(0);
        const i1 = this.readInput(1);
        const sel = this.readInput(2);
        const out = sel ? i1 : i0;
        this.nextOutputs[0] = out;
        this.nextVoltages[0] = out ? 5.0 : 0;
        break;
      }

      default:
        break;
    }
  }

  commit() {
    let changed = false;
    for (let i = 0; i < this.outputs.length; i++) {
      if (this.outputs[i].value !== this.nextOutputs[i]) {
        this.outputs[i].value = this.nextOutputs[i];
        changed = true;
      }
      this.outputs[i].voltage = this.nextVoltages[i];
    }
    if (changed) {
      this.pulseAlpha = 0.55;
    }
    return changed;
  }

  updateAnimations(dtSec) {
    if (this.spawnAlpha < 1) {
      this.spawnAlpha = Math.min(1, this.spawnAlpha + dtSec * 7.0);
    }
    if (this.pulseAlpha > 0) {
      this.pulseAlpha = Math.max(0, this.pulseAlpha - dtSec * 2.5);
    }
    if (this.type === "BUZZER" && this.telemetry.brightness > 0.1) {
      this.wavePhase = (this.wavePhase + dtSec * 8) % (Math.PI * 2);
    }
  }

  draw(ctx, isSelected, hoveredPin) {
    ctx.save();
    ctx.globalAlpha = this.spawnAlpha;

    const isSwapped = this.rotation === 90 || this.rotation === 270;
    const boxW = isSwapped ? this.height : this.width;
    const boxH = isSwapped ? this.width : this.height;

    // Selection bounding box (transparency-only)
    if (isSelected) {
      ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(
        this.x - boxW / 2 - 7,
        this.y - boxH / 2 - 7,
        boxW + 14,
        boxH + 14,
        9,
      );
      ctx.fill();
      ctx.stroke();
    }

    // State transition pulse halo
    if (this.pulseAlpha > 0.01) {
      ctx.strokeStyle = `rgba(16, 185, 129, ${this.pulseAlpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(
        this.x - boxW / 2 - 4,
        this.y - boxH / 2 - 4,
        boxW + 8,
        boxH + 8,
        8,
      );
      ctx.stroke();
    }

    // Draw rotated schematic body
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate((this.rotation * Math.PI) / 180);
    this.drawBody(ctx);
    ctx.restore();

    // Draw upright labels & live electrical telemetry
    this.drawOverlayLabels(ctx, boxH);

    // Draw pins in world coordinates
    this.drawPins(ctx, hoveredPin);

    ctx.restore();
  }

  drawOverlayLabels(ctx, boxH) {
    ctx.textAlign = "center";

    // Top custom label
    if (this.label) {
      ctx.fillStyle = "#bae6fd";
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText(this.label, this.x, this.y - boxH / 2 - 10);
    }

    // Bottom live value / telemetry readout
    if (this.type === "RESISTOR") {
      ctx.fillStyle = "#fcd34d";
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillText(
        formatResistance(this.resistance),
        this.x,
        this.y + boxH / 2 + 13,
      );
    } else if (this.type === "VCC") {
      ctx.fillStyle = "#6ee7b7";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(
        `+${this.supplyVoltage.toFixed(1)}V`,
        this.x,
        this.y + boxH / 2 + 13,
      );
    } else if (this.type === "LAMP" || this.type === "LED") {
      const pct = Math.round(this.telemetry.brightness * 100);
      if (pct > 0) {
        ctx.fillStyle = this.telemetry.overcurrent ? "#fca5a5" : "#fde68a";
        ctx.font = "600 9.5px 'JetBrains Mono', monospace";
        const warn = this.telemetry.overcurrent ? " !HIGH I" : "";
        ctx.fillText(
          `${pct}% · ${this.telemetry.currentMa.toFixed(1)}mA${warn}`,
          this.x,
          this.y + boxH / 2 + 13,
        );
      }
    }
  }

  drawBody(ctx) {
    const hw = this.width / 2;
    const hh = this.height / 2;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#cbd5e1";
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";

    switch (this.type) {
      case "VCC": {
        ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
        ctx.strokeStyle = "#10b981";
        ctx.beginPath();
        ctx.roundRect(-hw + 4, -hh + 6, this.width - 14, this.height - 12, 6);
        ctx.fill();
        ctx.stroke();

        // Lead
        ctx.beginPath();
        ctx.moveTo(hw - 10, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();

        // Battery / Rail symbol
        ctx.fillStyle = "#6ee7b7";
        ctx.font = "700 12px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("VCC", -3, 0);
        break;
      }

      case "GND": {
        ctx.strokeStyle = "#94a3b8";
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(2, 0);
        // Three decreasing ground bars
        ctx.moveTo(2, -14);
        ctx.lineTo(2, 14);
        ctx.moveTo(8, -9);
        ctx.lineTo(8, 9);
        ctx.moveTo(14, -4);
        ctx.lineTo(14, 4);
        ctx.stroke();
        break;
      }

      case "RESISTOR": {
        const active = this.telemetry.currentMa > 0.05;
        ctx.strokeStyle = active ? "#f59e0b" : "#cbd5e1";
        ctx.lineWidth = 2.1;

        // IEEE Zigzag Resistor Symbol
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-24, 0);
        ctx.lineTo(-20, -9);
        ctx.lineTo(-12, 9);
        ctx.lineTo(-4, -9);
        ctx.lineTo(4, 9);
        ctx.lineTo(12, -9);
        ctx.lineTo(20, 9);
        ctx.lineTo(24, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
        break;
      }

      case "LAMP": {
        const b = this.telemetry.brightness;
        // Leads
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-18, 0);
        ctx.moveTo(18, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();

        // Multi-ring solid rgba() illumination aura (NO gradients)
        if (b > 0.02) {
          ctx.fillStyle = `rgba(250, 204, 21, ${(0.12 * b).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 29, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(250, 204, 21, ${(0.22 * b).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 23, 0, Math.PI * 2);
          ctx.fill();
        }

        // Lamp glass envelope
        ctx.fillStyle =
          b > 0.02
            ? `rgba(250, 204, 21, ${(0.25 + 0.65 * b).toFixed(3)})`
            : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = b > 0.02 ? "#fde047" : "#94a3b8";
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // IEEE Lamp Crossed Filament
        ctx.strokeStyle = b > 0.4 ? "#422006" : "#94a3b8";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-11, -11);
        ctx.lineTo(11, 11);
        ctx.moveTo(11, -11);
        ctx.lineTo(-11, 11);
        ctx.stroke();
        break;
      }

      case "LED": {
        const b = this.telemetry.brightness;
        const spec = LED_COLORS[this.ledColor] || LED_COLORS.RED;

        // Leads
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-12, 0);
        ctx.moveTo(12, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();

        // Translucent emission aura (no gradient)
        if (b > 0.02) {
          ctx.fillStyle = `rgba(${spec.rgba}, ${(0.24 * b).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 24, 0, Math.PI * 2);
          ctx.fill();
        }

        // Diode triangle + cathode bar
        ctx.fillStyle =
          b > 0.02
            ? `rgba(${spec.rgba}, ${(0.35 + 0.65 * b).toFixed(3)})`
            : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = b > 0.02 ? spec.hex : "#94a3b8";
        ctx.beginPath();
        ctx.moveTo(-12, -12);
        ctx.lineTo(10, 0);
        ctx.lineTo(-12, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cathode bar
        ctx.beginPath();
        ctx.moveTo(11, -12);
        ctx.lineTo(11, 12);
        ctx.stroke();

        // Emitter arrows
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(2, -13);
        ctx.lineTo(9, -20);
        ctx.moveTo(8, -10);
        ctx.lineTo(15, -17);
        ctx.stroke();
        break;
      }

      case "BUZZER": {
        const active = this.telemetry.brightness > 0.1;
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-14, 0);
        ctx.moveTo(14, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();

        ctx.fillStyle = active
          ? "rgba(56, 189, 248, 0.24)"
          : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = active ? "#38bdf8" : "#94a3b8";
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = active ? "#bae6fd" : "#94a3b8";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("BZ", 0, 0);

        if (active) {
          const pulseR = 19 + Math.sin(this.wavePhase) * 3;
          ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, pulseR, -0.7, 0.7);
          ctx.stroke();
        }
        break;
      }

      case "SWITCH":
      case "PUSH_BUTTON": {
        const closed = this.switchState === LOGIC.HIGH;
        ctx.fillStyle = closed
          ? "rgba(16, 185, 129, 0.16)"
          : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = closed ? "#10b981" : "#64748b";
        ctx.beginPath();
        ctx.roundRect(-hw + 8, -hh + 6, this.width - 16, this.height - 12, 6);
        ctx.fill();
        ctx.stroke();

        // Input & output leads
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-14, 0);
        ctx.moveTo(14, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();

        // Contact terminals
        ctx.fillStyle = closed ? "#10b981" : "#cbd5e1";
        ctx.beginPath();
        ctx.arc(-14, 0, 3, 0, Math.PI * 2);
        ctx.arc(14, 0, 3, 0, Math.PI * 2);
        ctx.fill();

        // Blade / Actuator
        ctx.strokeStyle = closed ? "#6ee7b7" : "#f59e0b";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        if (this.type === "SWITCH") {
          ctx.moveTo(-14, 0);
          ctx.lineTo(14, closed ? 0 : -11);
        } else {
          const barY = closed ? -2 : -9;
          ctx.moveTo(-14, barY);
          ctx.lineTo(14, barY);
          ctx.moveTo(0, barY);
          ctx.lineTo(0, barY - 6);
        }
        ctx.stroke();
        break;
      }

      case "CLOCK": {
        const isHigh = this.outputs[0].value === LOGIC.HIGH;
        ctx.fillStyle = isHigh
          ? "rgba(56, 189, 248, 0.2)"
          : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = isHigh ? "#38bdf8" : "#64748b";
        ctx.beginPath();
        ctx.roundRect(-hw + 4, -hh + 4, this.width - 14, this.height - 8, 6);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = isHigh ? "#38bdf8" : "#94a3b8";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-16, 6);
        ctx.lineTo(-16, -6);
        ctx.lineTo(-4, -6);
        ctx.lineTo(-4, 6);
        ctx.lineTo(8, 6);
        ctx.lineTo(8, -6);
        ctx.stroke();

        ctx.strokeStyle = isHigh ? "#38bdf8" : "#64748b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hw - 10, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
        break;
      }

      case "VOLTMETER": {
        const inp = this.inputs[0];
        const connected = inp.value !== LOGIC.Z;
        const vText = connected ? `${inp.voltage.toFixed(2)}V` : "NC";

        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-hw + 12, 0);
        ctx.stroke();

        ctx.fillStyle = connected
          ? "rgba(56, 189, 248, 0.16)"
          : "rgba(30, 41, 59, 0.92)";
        ctx.strokeStyle = connected ? "#38bdf8" : "#64748b";
        ctx.beginPath();
        ctx.roundRect(-hw + 12, -hh + 6, this.width - 16, this.height - 12, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = connected ? "#bae6fd" : "#64748b";
        ctx.font = "700 11px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(vText, 4, 0);
        break;
      }

      case "PROBE": {
        const val = this.inputs[0].value;
        const isHigh = val === LOGIC.HIGH;
        const isZ = val === LOGIC.Z;

        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-14, 0);
        ctx.stroke();

        if (isHigh) {
          ctx.fillStyle = "rgba(16, 185, 129, 0.24)";
          ctx.beginPath();
          ctx.arc(4, 0, 19, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = isHigh
          ? "#10b981"
          : isZ
            ? "rgba(245, 158, 11, 0.25)"
            : "rgba(30, 41, 59, 0.95)";
        ctx.strokeStyle = isHigh ? "#6ee7b7" : isZ ? "#f59e0b" : "#64748b";
        ctx.beginPath();
        ctx.arc(4, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isHigh ? "#052e16" : isZ ? "#fcd34d" : "#94a3b8";
        ctx.font = "700 11px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isHigh ? "1" : isZ ? "Z" : "0", 4, 0);
        break;
      }

      case "HEX_DISPLAY": {
        ctx.beginPath();
        ctx.roundRect(-hw + 8, -hh + 4, this.width - 14, this.height - 8, 6);
        ctx.fill();
        ctx.stroke();

        this.inputs.forEach((p) => {
          ctx.beginPath();
          ctx.moveTo(p.rx, p.ry);
          ctx.lineTo(-hw + 8, p.ry);
          ctx.stroke();
        });

        const nibble =
          (this.readInput(0) << 3) |
          (this.readInput(1) << 2) |
          (this.readInput(2) << 1) |
          this.readInput(3);
        const segs = HEX_SEGMENTS[nibble];
        const cx = 4;

        const drawSeg = (on, x1, y1, x2, y2) => {
          ctx.strokeStyle = on ? "#10b981" : "rgba(100, 116, 139, 0.22)";
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        };

        drawSeg(segs[0], cx - 9, -22, cx + 9, -22);
        drawSeg(segs[1], cx + 11, -19, cx + 11, -2);
        drawSeg(segs[2], cx + 11, 2, cx + 11, 19);
        drawSeg(segs[3], cx - 9, 22, cx + 9, 22);
        drawSeg(segs[4], cx - 11, 2, cx - 11, 19);
        drawSeg(segs[5], cx - 11, -19, cx - 11, -2);
        drawSeg(segs[6], cx - 9, 0, cx + 9, 0);
        ctx.lineCap = "butt";
        break;
      }

      case "BUFFER":
      case "NOT": {
        const hasBubble = this.type === "NOT";
        const tipX = hasBubble ? 16 : 24;
        ctx.beginPath();
        ctx.moveTo(-22, -18);
        ctx.lineTo(tipX, 0);
        ctx.lineTo(-22, 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (hasBubble) {
          ctx.beginPath();
          ctx.arc(tipX + 5, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-22, 0);
        ctx.moveTo(hasBubble ? tipX + 10 : tipX, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
        break;
      }

      case "AND":
      case "NAND": {
        const hasBubble = this.type === "NAND";
        const bodyRight = hasBubble ? 2 : 8;
        ctx.beginPath();
        ctx.moveTo(-24, -21);
        ctx.lineTo(bodyRight, -21);
        ctx.arc(bodyRight, 0, 21, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(-24, 21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (hasBubble) {
          ctx.beginPath();
          ctx.arc(bodyRight + 26, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.moveTo(-hw, -14);
        ctx.lineTo(-24, -14);
        ctx.moveTo(-hw, 14);
        ctx.lineTo(-24, 14);
        ctx.moveTo(hasBubble ? bodyRight + 31 : bodyRight + 21, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
        break;
      }

      case "OR":
      case "NOR":
      case "XOR":
      case "XNOR": {
        const hasBubble = this.type === "NOR" || this.type === "XNOR";
        const isXor = this.type === "XOR" || this.type === "XNOR";
        const leftX = isXor ? -20 : -24;
        const tipX = hasBubble ? 22 : 28;

        ctx.beginPath();
        ctx.moveTo(leftX, -21);
        ctx.quadraticCurveTo(4, -21, tipX, 0);
        ctx.quadraticCurveTo(4, 21, leftX, 21);
        ctx.quadraticCurveTo(leftX + 11, 0, leftX, -21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (isXor) {
          ctx.beginPath();
          ctx.moveTo(leftX - 6, -21);
          ctx.quadraticCurveTo(leftX + 5, 0, leftX - 6, 21);
          ctx.stroke();
        }

        if (hasBubble) {
          ctx.beginPath();
          ctx.arc(tipX + 5, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        const leadStopX = isXor ? leftX - 4 : leftX + 4;
        ctx.beginPath();
        ctx.moveTo(-hw, -14);
        ctx.lineTo(leadStopX, -14);
        ctx.moveTo(-hw, 14);
        ctx.lineTo(leadStopX, 14);
        ctx.moveTo(hasBubble ? tipX + 10 : tipX, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
        break;
      }

      case "D_FF":
      case "SR_LATCH":
      case "MUX_2TO1": {
        const boxW = this.width - 20;
        const boxH = this.height - 8;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.textBaseline = "middle";

        this.inputs.forEach((p) => {
          ctx.strokeStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.moveTo(p.rx, p.ry);
          ctx.lineTo(-boxW / 2, p.ry);
          ctx.stroke();

          if (this.type === "D_FF" && p.name === "CLK") {
            ctx.beginPath();
            ctx.moveTo(-boxW / 2, p.ry - 5);
            ctx.lineTo(-boxW / 2 + 7, p.ry);
            ctx.lineTo(-boxW / 2, p.ry + 5);
            ctx.stroke();
          } else {
            ctx.fillStyle = "#94a3b8";
            ctx.textAlign = "left";
            ctx.fillText(p.name, -boxW / 2 + 5, p.ry);
          }
        });

        this.outputs.forEach((p) => {
          ctx.strokeStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.moveTo(boxW / 2, p.ry);
          ctx.lineTo(p.rx, p.ry);
          ctx.stroke();

          ctx.fillStyle = "#38bdf8";
          ctx.textAlign = "right";
          ctx.fillText(p.name, boxW / 2 - 5, p.ry);
        });

        if (this.type === "MUX_2TO1") {
          ctx.fillStyle = "#64748b";
          ctx.font = "700 9px 'JetBrains Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText("MUX", 4, -22);
        }
        break;
      }
    }
  }

  drawPins(ctx, hoveredPin) {
    const drawPinCircle = (pin, isOutput, index) => {
      const pos = this.getPinWorldPos(isOutput, index);
      const isHovered =
        hoveredPin &&
        hoveredPin.gateId === this.id &&
        hoveredPin.isOutput === isOutput &&
        hoveredPin.pinIndex === index;

      if (isHovered) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.30)";
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle =
        pin.value === LOGIC.HIGH
          ? "#10b981"
          : pin.value === LOGIC.Z && !isOutput
            ? "#f59e0b"
            : "#1e293b";
      ctx.strokeStyle = isHovered ? "#38bdf8" : "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    this.inputs.forEach((p, idx) => drawPinCircle(p, false, idx));
    this.outputs.forEach((p, idx) => drawPinCircle(p, true, idx));
  }
}
