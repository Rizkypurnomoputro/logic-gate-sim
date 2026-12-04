/**
 * LogicLab EE-SIM v3.0 — Hybrid Nodal Electrical & Digital Simulation Engine
 * Combines two-phase digital propagation (t_pd) with branch current, voltage drop,
 * resistive voltage divider calculation, and LED/Lamp power modeling.
 */

class CircuitEngine {
  constructor() {
    this.gates = [];
    this.wires = [];
    this.nextGateId = 1;
    this.nextWireId = 1;

    this.isRunning = true;
    this.simTimeNs = 0;
    this.propagationDelayNs = 10;
    this.clockFreqHz = 1.0;

    this.stepAccumulatorMs = 0;
    this.wirePulseOffset = 0;

    this.waveforms = [];
    this.maxWaveformSamples = 140;

    this.undoStack = [];
    this.redoStack = [];
  }

  saveSnapshot() {
    const snap = this.serialize();
    if (
      this.undoStack.length > 0 &&
      this.undoStack[this.undoStack.length - 1] === snap
    ) {
      return;
    }
    this.undoStack.push(snap);
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
    if (this.onChange) this.onChange(snap);
  }

  undo() {
    if (this.undoStack.length <= 1) return false;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    this.deserialize(this.undoStack[this.undoStack.length - 1], false);
    if (this.onChange) this.onChange(this.serialize());
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.deserialize(next, false);
    return true;
  }

  addGate(type, x, y, customLabel = "") {
    const id = `g_${this.nextGateId++}`;
    const label = customLabel || this.generateDefaultLabel(type);
    const gate = new Gate(id, type, x, y, label);
    this.gates.push(gate);
    this.propagateTick(false);
    this.saveSnapshot();
    return gate;
  }

  generateDefaultLabel(type) {
    const sameType = this.gates.filter((g) => g.type === type).length;
    if (type === "SWITCH") return String.fromCharCode(65 + (sameType % 26));
    if (type === "PUSH_BUTTON") return `PB${sameType + 1}`;
    if (type === "PROBE") return `Y${sameType}`;
    if (type === "CLOCK") return `CLK${sameType > 0 ? sameType : ""}`;
    if (type === "HEX_DISPLAY") return `HEX${sameType}`;
    if (type === "RESISTOR") return `R${sameType + 1}`;
    if (type === "LAMP") return `L${sameType + 1}`;
    if (type === "LED") return `D${sameType + 1}`;
    return "";
  }

  removeGates(gateIds) {
    const idSet = new Set(gateIds);
    this.gates = this.gates.filter((g) => !idSet.has(g.id));
    this.wires = this.wires.filter(
      (w) => !idSet.has(w.fromGateId) && !idSet.has(w.toGateId),
    );
    this.propagateTick(false);
    this.saveSnapshot();
  }

  addWire(fromGateId, fromPin, toGateId, toPin) {
    // Self-feedback (e.g. Q̄ → D toggle wiring) is legal only on sequential parts
    if (fromGateId === toGateId) {
      const g = this.getGateById(fromGateId);
      if (!g || !COMPONENT_SPECS[g.type].isSequential) return null;
    }

    // Single driver per input pin
    this.wires = this.wires.filter(
      (w) => !(w.toGateId === toGateId && w.toPin === toPin),
    );

    const wire = {
      id: `w_${this.nextWireId++}`,
      fromGateId,
      fromPin,
      toGateId,
      toPin,
      voltage: 0,
      currentMa: 0,
    };
    this.wires.push(wire);
    this.propagateTick(false);
    this.saveSnapshot();
    return wire;
  }

  removeWire(wireId) {
    this.wires = this.wires.filter((w) => w.id !== wireId);
    this.propagateTick(false);
    this.saveSnapshot();
  }

  // Lazily rebuilt index: O(1) gate lookup and per-gate outgoing wire lists.
  _ensureIndex() {
    if (
      this._ixG === this.gates &&
      this._ixW === this.wires &&
      this._ixGn === this.gates.length &&
      this._ixWn === this.wires.length
    )
      return;
    this._gateMap = new Map(this.gates.map((g) => [g.id, g]));
    this._outMap = new Map();
    for (const w of this.wires) {
      const list = this._outMap.get(w.fromGateId);
      if (list) list.push(w);
      else this._outMap.set(w.fromGateId, [w]);
    }
    this._ixG = this.gates;
    this._ixW = this.wires;
    this._ixGn = this.gates.length;
    this._ixWn = this.wires.length;
  }

  outWiresOf(id) {
    this._ensureIndex();
    return this._outMap.get(id) || [];
  }

  getGateById(id) {
    this._ensureIndex();
    return this._gateMap.get(id) || null;
  }

  getWireById(id) {
    return this.wires.find((w) => w.id === id) || null;
  }

  update(dtMs) {
    if (this.isRunning) {
      this.wirePulseOffset = (this.wirePulseOffset + dtMs * 0.045) % 24;
      this.gates.forEach((g) => g.advanceClock(dtMs, this.clockFreqHz));

      this.stepAccumulatorMs += dtMs;
      if (this.stepAccumulatorMs >= 25) {
        this.stepAccumulatorMs %= 25;
        this.propagateTick(true);
      }
    }

    const dtSec = dtMs / 1000;
    this.gates.forEach((g) => g.updateAnimations(dtSec));
  }

  /**
   * Modified Nodal Analysis (nodal form). Every wire merges pins into one net;
   * every component stamps conductances / Norton sources (KCL: G·V = I).
   * LEDs use a piecewise-linear diode (Vf + rs) iterated to convergence.
   * Independent sub-circuits are solved as separate small matrices.
   */
  solveElectricalBranches() {
    const uf = () => {
      const P = new Map();
      const find = (k) => {
        if (!P.has(k)) P.set(k, k);
        let r = k;
        while (P.get(r) !== r) r = P.get(r);
        while (P.get(k) !== r) { const n = P.get(k); P.set(k, r); k = n; }
        return r;
      };
      return { find, uni: (a, b) => P.set(find(a), find(b)) };
    };
    const key = (g, o, i) => g.id + (o ? "o" : "i") + i;
    const nets = uf();
    const wired = new Set();
    for (const w of this.wires) {
      const a = w.fromGateId + "o" + w.fromPin, b = w.toGateId + "i" + w.toPin;
      nets.uni(a, b); wired.add(a); wired.add(b);
    }
    const GND = "GND";
    nets.find(GND);
    const base = [], leds = [];
    const el = (a, b, g, j = 0) => base.push({ a, b, g, j });
    const DIG = ["BUFFER","NOT","AND","NAND","OR","NOR","XOR","XNOR","D_FF","SR_LATCH","MUX_2TO1"];
    const src = (pin, vs, r = 1) => el(pin, GND, 1 / r, vs / r);

    for (const g of this.gates) {
      const i0 = key(g, 0, 0), o0 = key(g, 1, 0);
      switch (g.type) {
        case "GND": nets.uni(i0, GND); break;
        case "VCC": src(o0, g.supplyVoltage, 0.001); break;
        case "CLOCK": src(o0, g.switchState ? 5 : 0); break;
        case "RESISTOR": el(i0, o0, 1 / Math.max(0.001, g.resistance)); break;
        case "LAMP": case "BUZZER":
          if (!wired.has(o0)) nets.uni(o0, GND);
          el(i0, o0, 1 / (g.type === "LAMP" ? 25 : 150)); break;
        case "LED":
          if (!wired.has(o0)) nets.uni(o0, GND);
          leds.push(g); break;
        case "SWITCH": case "PUSH_BUTTON":
          if (!wired.has(i0)) src(o0, g.switchState ? 5 : 0);   // used as a bare logic source
          else if (g.switchState) el(i0, o0, 100);               // closed contact ≈ 10 mΩ
          break;                                                  // open contact = no connection
        case "VOLTMETER": case "PROBE": el(i0, GND, 1e-7); break; // 10 MΩ input impedance
        default:
          if (DIG.includes(g.type))
            g.outputs.forEach((o, k) => { if (o.value !== LOGIC.Z) src(key(g, 1, k), o.value ? 5 : 0); });
      }
    }

    const gr = nets.find(GND);
    const solveAll = (els) => {
      const V = new Map([[gr, 0]]);
      const cp = uf(), E = els.map((e) => ({ ...e, ra: nets.find(e.a), rb: nets.find(e.b) }));
      for (const e of E) if (e.ra !== gr && e.rb !== gr) cp.uni(e.ra, e.rb);
      const groups = new Map();
      for (const e of E) {
        if (e.ra === gr && e.rb === gr) continue;
        const k = cp.find(e.ra !== gr ? e.ra : e.rb);
        (groups.get(k) || groups.set(k, []).get(k)).push(e);
      }
      for (const list of groups.values()) {
        const idx = new Map();
        for (const e of list) for (const r of [e.ra, e.rb]) if (r !== gr && !idx.has(r)) idx.set(r, idx.size);
        if (list.length === 1 && idx.size === 1) { // lone source: V = Vs, no matrix needed
          const e = list[0];
          V.set(e.ra !== gr ? e.ra : e.rb, e.j / (e.g + 1e-12));
          continue;
        }
        const n = idx.size, A = Array.from({ length: n }, () => new Float64Array(n)), B = new Float64Array(n);
        for (let d = 0; d < n; d++) A[d][d] = 1e-12; // gmin keeps floating nodes solvable
        for (const e of list) {
          const i = idx.get(e.ra), k = idx.get(e.rb);
          if (i !== undefined) { A[i][i] += e.g; B[i] += e.j; }
          if (k !== undefined) { A[k][k] += e.g; B[k] -= e.j; }
          if (i !== undefined && k !== undefined) { A[i][k] -= e.g; A[k][i] -= e.g; }
        }
        for (let c = 0; c < n; c++) {
          let p = c;
          for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
          [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
          const d = A[c][c] || 1e-18;
          for (let r = c + 1; r < n; r++) {
            const f = A[r][c] / d;
            if (f) { for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; }
          }
        }
        const x = new Float64Array(n);
        for (let r = n - 1; r >= 0; r--) {
          let sum = B[r];
          for (let k = r + 1; k < n; k++) sum -= A[r][k] * x[k];
          x[r] = sum / (A[r][r] || 1e-18);
        }
        for (const [r, i] of idx) V.set(r, x[i]);
      }
      return V;
    };

    const RS = 10; // LED dynamic series resistance (Ω)
    let V;
    for (let it = 0; it < 30; it++) {
      const els = base.slice();
      for (const l of leds) {
        const vf = (LED_COLORS[l.ledColor] || LED_COLORS.RED).vf;
        if (l._on) els.push({ a: key(l, 0, 0), b: key(l, 1, 0), g: 1 / RS, j: vf / RS });
      }
      V = solveAll(els);
      let changed = false;
      for (const l of leds) {
        const vf = (LED_COLORS[l.ledColor] || LED_COLORS.RED).vf;
        const vd = (V.get(nets.find(key(l, 0, 0))) ?? 0) - (V.get(nets.find(key(l, 1, 0))) ?? 0);
        if (l._on && (vd - vf) / RS < -1e-9) { l._on = false; changed = true; }
        else if (!l._on && vd > vf) { l._on = true; changed = true; }
      }
      if (!changed) break;
    }

    const pinV = (g, o, i) => V.get(nets.find(key(g, o, i))) ?? 0;
    this.pinV = pinV;
    const T = (o) => Object.assign({ voltageDrop: 0, currentMa: 0, powerMw: 0, brightness: 0, overcurrent: false, hasReturnPath: true, outVoltage: 0 }, o);
    for (const g of this.gates) {
      g.inputs.forEach((p, i) => { p.voltage = pinV(g, false, i); });
      if (!g.outputs.length || !g.inputs.length) continue;
      const vin = pinV(g, false, 0), vout = pinV(g, true, 0), vd = vin - vout;
      if (g.type === "RESISTOR") {
        const I = vd / Math.max(0.001, g.resistance);
        g.telemetry = T({ voltageDrop: vd, currentMa: I * 1000, powerMw: vd * I * 1000, overcurrent: vd * I > 0.25, outVoltage: vout });
      } else if (g.type === "LAMP") {
        const I = vd / 25;
        g.telemetry = T({ voltageDrop: vd, currentMa: I * 1000, powerMw: vd * I * 1000, brightness: Math.min(1, Math.abs(vd) / 5), overcurrent: Math.abs(vd) > 7.5 });
      } else if (g.type === "BUZZER") {
        const I = vd / 150;
        g.telemetry = T({ voltageDrop: vd, currentMa: I * 1000, powerMw: vd * I * 1000, brightness: Math.abs(vd) >= 2.5 ? 1 : 0 });
      } else if (g.type === "LED") {
        const vf = (LED_COLORS[g.ledColor] || LED_COLORS.RED).vf;
        const I = g._on ? Math.max(0, (vd - vf) / RS) : 0, mA = I * 1000;
        g.telemetry = T({ voltageDrop: vd, currentMa: mA, powerMw: vd * mA, brightness: g._on ? Math.min(1, Math.max(0.08, mA / 18)) : 0, overcurrent: mA > 30 });
      } else if (g.type === "SWITCH" || g.type === "PUSH_BUTTON") {
        g.telemetry = T({ voltageDrop: vd, outVoltage: vout });
      }
    }
  }

  /**
   * Executes one discrete two-phase logic & electrical propagation cycle.
   */
  propagateTick(advanceTime = true) {
    for (const gate of this.gates) {
      for (const inp of gate.inputs) {
        inp.value = LOGIC.Z;
        inp.voltage = 0;
      }
    }

    for (const wire of this.wires) {
      const src = this.getGateById(wire.fromGateId);
      const dst = this.getGateById(wire.toGateId);
      if (src && dst && src.outputs[wire.fromPin] && dst.inputs[wire.toPin]) {
        const outPin = src.outputs[wire.fromPin];
        dst.inputs[wire.toPin].value = outPin.value;
        dst.inputs[wire.toPin].voltage = outPin.voltage;
        wire.voltage = outPin.voltage;
      }
    }

    this.solveElectricalBranches();

    for (const gate of this.gates) {
      gate.evaluate();
    }

    for (const gate of this.gates) {
      gate.commit();
    }

    for (const gate of this.gates)
      gate.outputs.forEach((o, k) => { o.voltage = this.pinV(gate, true, k); });

    // Update wire current telemetry from connected loads/resistors
    for (const wire of this.wires) {
      const dst = this.getGateById(wire.toGateId);
      const src = this.getGateById(wire.fromGateId);
      wire.voltage = src?.outputs[wire.fromPin]?.voltage ?? 0;
      wire.currentMa = dst?.telemetry?.currentMa ?? 0;
    }

    if (advanceTime) {
      this.simTimeNs += this.propagationDelayNs;
      this.recordWaveformSample();
    }
  }

  recordWaveformSample() {
    const tracked = this.gates.filter(
      (g) =>
        g.type === "CLOCK" ||
        g.type === "SWITCH" ||
        g.type === "PUSH_BUTTON" ||
        g.type === "PROBE" ||
        g.type === "LAMP",
    );
    if (tracked.length === 0) return;

    const sample = {
      timeNs: this.simTimeNs,
      signals: tracked.map((g, idx) => ({
        id: g.id,
        name: g.label || `${g.type}_${idx + 1}`,
        type: g.type,
        value:
          g.type === "LAMP"
            ? g.telemetry.brightness > 0.1
              ? LOGIC.HIGH
              : LOGIC.LOW
            : g.outputs.length > 0
              ? g.outputs[0].value
              : g.inputs[0].value,
      })),
    };

    this.waveforms.push(sample);
    if (this.waveforms.length > this.maxWaveformSamples) {
      this.waveforms.shift();
    }
  }

  clearWaveforms() {
    this.waveforms = [];
  }

  computeTruthTable() {
    const switches = this.gates.filter(
      (g) =>
        (g.type === "SWITCH" || g.type === "PUSH_BUTTON") &&
        g.inputs[0].value === LOGIC.Z,
    );
    const probes = this.gates.filter(
      (g) => g.type === "PROBE" || g.type === "LAMP" || g.type === "LED",
    );

    if (switches.length === 0 || probes.length === 0) {
      return null;
    }
    if (switches.length > 5) {
      return { tooManyInputs: true, count: switches.length };
    }

    const savedState = this.serialize();
    const numInputs = switches.length;
    const totalRows = 1 << numInputs;

    const inputNames = switches.map((s, i) => s.label || `IN${i}`);
    const outputNames = probes.map((p, i) => p.label || `Y${i}`);
    const rows = [];

    for (let mask = 0; mask < totalRows; mask++) {
      const inVals = [];
      for (let bit = 0; bit < numInputs; bit++) {
        const val = (mask >> (numInputs - 1 - bit)) & 1;
        switches[bit].switchState = val;
        switches[bit].outputs[0].value = val;
        switches[bit].outputs[0].voltage = val ? 5.0 : 0;
        switches[bit].nextOutputs[0] = val;
        inVals.push(val);
      }

      for (let settle = 0; settle < 12; settle++) {
        this.propagateTick(false);
      }

      const outVals = probes.map((p) => {
        if (p.type === "LAMP" || p.type === "LED") {
          return p.telemetry.brightness > 0.05 ? 1 : 0;
        }
        return p.inputs[0].value === LOGIC.HIGH ? 1 : 0;
      });
      rows.push({ inputs: inVals, outputs: outVals });
    }

    this.deserialize(savedState, false);

    const equations = outputNames.map((outName, outIdx) => {
      const minterms = [];
      rows.forEach((row) => {
        if (row.outputs[outIdx] === 1) {
          const term = row.inputs
            .map((v, idx) =>
              v === 1 ? inputNames[idx] : `${inputNames[idx]}'`,
            )
            .join("·");
          minterms.push(term);
        }
      });

      if (minterms.length === 0) return `${outName} = 0`;
      if (minterms.length === rows.length) return `${outName} = 1`;
      return `${outName} = ${minterms.join(" + ")}`;
    });

    const currentInputs = switches.map((s) =>
      s.switchState === LOGIC.HIGH ? 1 : 0,
    );

    return {
      inputNames,
      outputNames,
      rows,
      equations,
      currentInputs,
    };
  }

  serialize() {
    return JSON.stringify({
      nextGateId: this.nextGateId,
      nextWireId: this.nextWireId,
      propagationDelayNs: this.propagationDelayNs,
      clockFreqHz: this.clockFreqHz,
      gates: this.gates.map((g) => ({
        id: g.id,
        type: g.type,
        x: g.x,
        y: g.y,
        label: g.label,
        rotation: g.rotation,
        supplyVoltage: g.supplyVoltage,
        resistance: g.resistance,
        ledColor: g.ledColor,
        switchState: g.switchState,
        qState: g.qState,
        qBarState: g.qBarState,
        outputs: g.outputs.map((o) => o.value),
      })),
      wires: this.wires.map((w) => ({
        id: w.id,
        fromGateId: w.fromGateId,
        fromPin: w.fromPin,
        toGateId: w.toGateId,
        toPin: w.toPin,
      })),
    });
  }

  deserialize(jsonStr, recordUndo = true) {
    const data = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
    this.nextGateId = data.nextGateId || 1;
    this.nextWireId = data.nextWireId || 1;
    if (data.propagationDelayNs)
      this.propagationDelayNs = data.propagationDelayNs;
    if (data.clockFreqHz) this.clockFreqHz = data.clockFreqHz;

    this.gates = (data.gates || []).map((gd) => {
      const g = new Gate(gd.id, gd.type, gd.x, gd.y, gd.label || "");
      g.rotation = gd.rotation ?? 0;
      g.supplyVoltage = gd.supplyVoltage ?? 5.0;
      g.resistance = gd.resistance ?? 220;
      g.ledColor = gd.ledColor ?? "RED";
      g.switchState =
        gd.switchState ?? (gd.type === "VCC" ? LOGIC.HIGH : LOGIC.LOW);
      g.qState = gd.qState ?? LOGIC.LOW;
      g.qBarState = gd.qBarState ?? LOGIC.HIGH;
      if (Array.isArray(gd.outputs)) {
        gd.outputs.forEach((val, i) => {
          if (g.outputs[i]) {
            g.outputs[i].value = val;
            g.nextOutputs[i] = val;
          }
        });
      }
      g.spawnAlpha = 1;
      return g;
    });

    this.wires = (data.wires || []).map((w) => ({
      ...w,
      voltage: 0,
      currentMa: 0,
    }));
    this.propagateTick(false);
    if (recordUndo) this.saveSnapshot();
  }

  loadPreset(presetKey) {
    this.gates = [];
    this.wires = [];
    this.nextGateId = 1;
    this.nextWireId = 1;
    this.simTimeNs = 0;
    this.waveforms = [];

    if (presetKey === "lamp_series") {
      const vcc = this.addGate("VCC", 100, 220, "5V_DC");
      const sw = this.addGate("SWITCH", 240, 220, "SW1");
      sw.switchState = LOGIC.HIGH;
      const r1 = this.addGate("RESISTOR", 400, 220, "R_DIM");
      r1.resistance = 47;
      const vm = this.addGate("VOLTMETER", 480, 120, "V_LAMP");
      const lamp = this.addGate("LAMP", 560, 220, "LAMP1");
      const gnd = this.addGate("GND", 700, 220, "GND");

      this.addWire(vcc.id, 0, sw.id, 0);
      this.addWire(sw.id, 0, r1.id, 0);
      this.addWire(r1.id, 0, lamp.id, 0);
      this.addWire(r1.id, 0, vm.id, 0);
      this.addWire(lamp.id, 0, gnd.id, 0);
    } else if (presetKey === "led_resistor") {
      // Safe 5V + 220 ohm branch
      const vcc1 = this.addGate("VCC", 100, 150, "5V");
      const btn = this.addGate("SWITCH", 240, 150, "SW_SAFE");
      btn.switchState = LOGIC.HIGH;
      const r220 = this.addGate("RESISTOR", 380, 150, "R1");
      r220.resistance = 220;
      const ledGreen = this.addGate("LED", 540, 150, "LED_OK");
      ledGreen.ledColor = "GREEN";
      const gnd1 = this.addGate("GND", 680, 150, "GND");

      this.addWire(vcc1.id, 0, btn.id, 0);
      this.addWire(btn.id, 0, r220.id, 0);
      this.addWire(r220.id, 0, ledGreen.id, 0);
      this.addWire(ledGreen.id, 0, gnd1.id, 0);

      // Unprotected 9V branch demonstrating overcurrent warning
      const vcc2 = this.addGate("VCC", 100, 300, "9V_RAW");
      vcc2.supplyVoltage = 9.0;
      const sw2 = this.addGate("SWITCH", 240, 300, "SW_RAW");
      const ledRed = this.addGate("LED", 460, 300, "LED_WARN");
      ledRed.ledColor = "RED";
      const gnd2 = this.addGate("GND", 680, 300, "GND");

      this.addWire(vcc2.id, 0, sw2.id, 0);
      this.addWire(sw2.id, 0, ledRed.id, 0);
      this.addWire(ledRed.id, 0, gnd2.id, 0);
    } else if (presetKey === "voltage_divider") {
      const vcc = this.addGate("VCC", 120, 220, "12V_IN");
      vcc.supplyVoltage = 12.0;
      const r1 = this.addGate("RESISTOR", 280, 220, "R1");
      r1.resistance = 1000;
      const vm = this.addGate("VOLTMETER", 420, 120, "V_OUT");
      const r2 = this.addGate("RESISTOR", 460, 220, "R2");
      r2.resistance = 2000;
      const gnd = this.addGate("GND", 620, 220, "GND");

      this.addWire(vcc.id, 0, r1.id, 0);
      this.addWire(r1.id, 0, r2.id, 0);
      this.addWire(r1.id, 0, vm.id, 0);
      this.addWire(r2.id, 0, gnd.id, 0);
    } else if (presetKey === "lamp_parallel") {
      const vcc = this.addGate("VCC", 100, 220, "5V_BUS");
      const sw1 = this.addGate("SWITCH", 260, 140, "SW_A");
      sw1.switchState = LOGIC.HIGH;
      const sw2 = this.addGate("SWITCH", 260, 300, "SW_B");
      const lamp1 = this.addGate("LAMP", 440, 140, "LAMP_A");
      const lamp2 = this.addGate("LAMP", 440, 300, "LAMP_B");
      const gnd = this.addGate("GND", 620, 220, "GND");

      this.addWire(vcc.id, 0, sw1.id, 0);
      this.addWire(vcc.id, 0, sw2.id, 0);
      this.addWire(sw1.id, 0, lamp1.id, 0);
      this.addWire(sw2.id, 0, lamp2.id, 0);
      this.addWire(lamp1.id, 0, gnd.id, 0);
      this.addWire(lamp2.id, 0, gnd.id, 0);
    } else if (presetKey === "half_adder") {
      const a = this.addGate("SWITCH", 140, 160, "A");
      const b = this.addGate("SWITCH", 140, 280, "B");
      const xor1 = this.addGate("XOR", 340, 170, "XOR1");
      const and1 = this.addGate("AND", 340, 280, "AND1");
      const sum = this.addGate("LAMP", 540, 170, "SUM");
      const carry = this.addGate("LAMP", 540, 280, "CARRY");

      this.addWire(a.id, 0, xor1.id, 0);
      this.addWire(b.id, 0, xor1.id, 1);
      this.addWire(a.id, 0, and1.id, 0);
      this.addWire(b.id, 0, and1.id, 1);
      this.addWire(xor1.id, 0, sum.id, 0);
      this.addWire(and1.id, 0, carry.id, 0);
    } else if (presetKey === "full_adder") {
      const a = this.addGate("SWITCH", 120, 120, "A");
      const b = this.addGate("SWITCH", 120, 220, "B");
      const cin = this.addGate("SWITCH", 120, 340, "Cin");

      const xor1 = this.addGate("XOR", 280, 160);
      const and1 = this.addGate("AND", 280, 260);
      const xor2 = this.addGate("XOR", 460, 200);
      const and2 = this.addGate("AND", 460, 320);
      const or1 = this.addGate("OR", 620, 300);

      const sum = this.addGate("PROBE", 780, 200, "SUM");
      const cout = this.addGate("PROBE", 780, 300, "Cout");

      this.addWire(a.id, 0, xor1.id, 0);
      this.addWire(b.id, 0, xor1.id, 1);
      this.addWire(a.id, 0, and1.id, 0);
      this.addWire(b.id, 0, and1.id, 1);
      this.addWire(xor1.id, 0, xor2.id, 0);
      this.addWire(cin.id, 0, xor2.id, 1);
      this.addWire(xor1.id, 0, and2.id, 0);
      this.addWire(cin.id, 0, and2.id, 1);
      this.addWire(and2.id, 0, or1.id, 0);
      this.addWire(and1.id, 0, or1.id, 1);
      this.addWire(xor2.id, 0, sum.id, 0);
      this.addWire(or1.id, 0, cout.id, 0);
    } else if (presetKey === "sr_latch") {
      const r = this.addGate("SWITCH", 140, 150, "R");
      const s = this.addGate("SWITCH", 140, 310, "S");
      const nor1 = this.addGate("NOR", 340, 165, "NOR_TOP");
      const nor2 = this.addGate("NOR", 340, 295, "NOR_BOT");
      const q = this.addGate("LAMP", 540, 165, "Q");
      const qBar = this.addGate("PROBE", 540, 295, "Q̄");

      this.addWire(r.id, 0, nor1.id, 0);
      this.addWire(s.id, 0, nor2.id, 1);
      this.addWire(nor2.id, 0, nor1.id, 1);
      this.addWire(nor1.id, 0, nor2.id, 0);
      this.addWire(nor1.id, 0, q.id, 0);
      this.addWire(nor2.id, 0, qBar.id, 0);
    } else if (presetKey === "ripple_counter") {
      const clk = this.addGate("CLOCK", 100, 220, "CLK");
      const ff0 = this.addGate("D_FF", 240, 220, "FF0");
      const ff1 = this.addGate("D_FF", 400, 220, "FF1");
      const ff2 = this.addGate("D_FF", 560, 220, "FF2");
      const ff3 = this.addGate("D_FF", 720, 220, "FF3");
      const hex = this.addGate("HEX_DISPLAY", 900, 220, "COUNT");

      this.addWire(clk.id, 0, ff0.id, 1);
      this.addWire(ff0.id, 1, ff0.id, 0);
      this.addWire(ff0.id, 1, ff1.id, 1);
      this.addWire(ff1.id, 1, ff1.id, 0);
      this.addWire(ff1.id, 1, ff2.id, 1);
      this.addWire(ff2.id, 1, ff2.id, 0);
      this.addWire(ff2.id, 1, ff3.id, 1);
      this.addWire(ff3.id, 1, ff3.id, 0);

      this.addWire(ff3.id, 0, hex.id, 0);
      this.addWire(ff2.id, 0, hex.id, 1);
      this.addWire(ff1.id, 0, hex.id, 2);
      this.addWire(ff0.id, 0, hex.id, 3);
    }

    this.propagateTick(false);
    this.undoStack = [];
    this.saveSnapshot();
  }
}
