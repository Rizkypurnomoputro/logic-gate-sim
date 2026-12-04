/**
 * LogicLab EE-SIM v3.0 — Viewport Controller, Schematic Renderer & Inspector
 * Features offscreen-cached grid, bidirectional click-or-drag wiring,
 * momentary push-button hold, component rotation, wire telemetry inspection,
 * and transparency-only visuals (zero gradients).
 */

(() => {
  const engine = new CircuitEngine();

  const canvas = document.getElementById("circuitCanvas");
  const ctx = canvas.getContext("2d");
  canvas.style.touchAction = "none"; // enables touch/pen drag & pan
  const timingCanvas = document.getElementById("timingCanvas");
  const tCtx = timingCanvas.getContext("2d");

  // Offscreen grid cache for 60 FPS performance
  const gridCache = document.createElement("canvas");
  const gridCtx = gridCache.getContext("2d");
  let gridCacheDirty = true;

  const camera = { x: 0, y: 0, zoom: 1 };
  const GRID_SIZE = 20;

  let selectedGateIds = new Set();
  let selectedWireId = null;
  let hoveredPin = null;
  let hoveredWireId = null;
  let activeMomentaryBtn = null;

  let interaction = {
    mode: "IDLE", // IDLE | PAN | DRAG_GATE | WIRE | MARQUEE
    startScreenX: 0,
    startScreenY: 0,
    lastWorldX: 0,
    lastWorldY: 0,
    wireStart: null, // { gateId, isOutput, pinIndex }
    wireClickMode: false,
    wireCursorWorld: { x: 0, y: 0 },
    marqueeRect: null,
    didMoveGate: false,
  };

  let lastFrameTime = performance.now();
  let truthTableDirty = true;
  let lastTruthUpdate = 0;

  // ---------------------------------------------------------------------------
  // Coordinate Transforms & HiDPI Sizing
  // ---------------------------------------------------------------------------
  function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;

    const cRect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(cRect.width * dpr));
    canvas.height = Math.max(1, Math.floor(cRect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    gridCache.width = canvas.width;
    gridCache.height = canvas.height;
    gridCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gridCacheDirty = true;

    const tRect = timingCanvas.parentElement.getBoundingClientRect();
    timingCanvas.width = Math.max(1, Math.floor(tRect.width * dpr));
    timingCanvas.height = Math.max(1, Math.floor((tRect.height - 28) * dpr));
    tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - camera.x) / camera.zoom,
      y: (sy - camera.y) / camera.zoom,
    };
  }

  function snapToGrid(val) {
    return Math.round(val / GRID_SIZE) * GRID_SIZE;
  }

  // ---------------------------------------------------------------------------
  // Hit Testing (Pins, Gates, Optimized Bezier Wires)
  // ---------------------------------------------------------------------------
  function findPinNear(wx, wy, threshold = 15) {
    for (let i = engine.gates.length - 1; i >= 0; i--) {
      const g = engine.gates[i];
      for (let oi = 0; oi < g.outputs.length; oi++) {
        const pos = g.getPinWorldPos(true, oi);
        if (Math.hypot(wx - pos.x, wy - pos.y) <= threshold) {
          return {
            gateId: g.id,
            isOutput: true,
            pinIndex: oi,
            x: pos.x,
            y: pos.y,
          };
        }
      }
      for (let ii = 0; ii < g.inputs.length; ii++) {
        const pos = g.getPinWorldPos(false, ii);
        if (Math.hypot(wx - pos.x, wy - pos.y) <= threshold) {
          return {
            gateId: g.id,
            isOutput: false,
            pinIndex: ii,
            x: pos.x,
            y: pos.y,
          };
        }
      }
    }
    return null;
  }

  function findGateAt(wx, wy) {
    for (let i = engine.gates.length - 1; i >= 0; i--) {
      if (engine.gates[i].containsPoint(wx, wy)) {
        return engine.gates[i];
      }
    }
    return null;
  }

  function getWirePoints(wire) {
    const src = engine.getGateById(wire.fromGateId);
    const dst = engine.getGateById(wire.toGateId);
    if (!src || !dst) return null;
    const p1 = src.getPinWorldPos(true, wire.fromPin);
    const p2 = dst.getPinWorldPos(false, wire.toPin);
    const dx = Math.max(45, Math.abs(p2.x - p1.x) * 0.5);
    return {
      p1,
      cp1: { x: p1.x + dx, y: p1.y },
      cp2: { x: p2.x - dx, y: p2.y },
      p2,
      isHigh: src.outputs[wire.fromPin]?.value === LOGIC.HIGH,
    };
  }

  function findWireNear(wx, wy, threshold = 8) {
    for (let i = engine.wires.length - 1; i >= 0; i--) {
      const w = engine.wires[i];
      const pts = getWirePoints(w);
      if (!pts) continue;

      // Bounding box early rejection
      const minX =
        Math.min(pts.p1.x, pts.p2.x, pts.cp1.x, pts.cp2.x) - threshold;
      const maxX =
        Math.max(pts.p1.x, pts.p2.x, pts.cp1.x, pts.cp2.x) + threshold;
      const minY =
        Math.min(pts.p1.y, pts.p2.y, pts.cp1.y, pts.cp2.y) - threshold;
      const maxY =
        Math.max(pts.p1.y, pts.p2.y, pts.cp1.y, pts.cp2.y) + threshold;
      if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;

      for (let s = 0; s <= 18; s++) {
        const t = s / 18;
        const mt = 1 - t;
        const bx =
          mt * mt * mt * pts.p1.x +
          3 * mt * mt * t * pts.cp1.x +
          3 * mt * t * t * pts.cp2.x +
          t * t * t * pts.p2.x;
        const by =
          mt * mt * mt * pts.p1.y +
          3 * mt * mt * t * pts.cp1.y +
          3 * mt * t * t * pts.cp2.y +
          t * t * t * pts.p2.y;

        if (Math.hypot(wx - bx, wy - by) <= threshold) {
          return w.id;
        }
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Cached Grid & Schematic Canvas Rendering (Transparency & Solid Colors Only)
  // ---------------------------------------------------------------------------
  function rebuildGridCache() {
    const viewW = canvas.clientWidth;
    const viewH = canvas.clientHeight;
    gridCtx.clearRect(0, 0, viewW, viewH);

    gridCtx.save();
    gridCtx.translate(camera.x, camera.y);
    gridCtx.scale(camera.zoom, camera.zoom);

    const left = -camera.x / camera.zoom;
    const top = -camera.y / camera.zoom;
    const right = left + viewW / camera.zoom;
    const bottom = top + viewH / camera.zoom;

    const startX = Math.floor(left / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor(top / GRID_SIZE) * GRID_SIZE;

    gridCtx.strokeStyle = "rgba(148, 163, 184, 0.06)";
    gridCtx.lineWidth = 1 / camera.zoom;
    gridCtx.beginPath();
    for (let x = startX; x <= right; x += GRID_SIZE) {
      if (x % (GRID_SIZE * 5) === 0) continue;
      gridCtx.moveTo(x, top);
      gridCtx.lineTo(x, bottom);
    }
    for (let y = startY; y <= bottom; y += GRID_SIZE) {
      if (y % (GRID_SIZE * 5) === 0) continue;
      gridCtx.moveTo(left, y);
      gridCtx.lineTo(right, y);
    }
    gridCtx.stroke();

    gridCtx.strokeStyle = "rgba(148, 163, 184, 0.13)";
    gridCtx.beginPath();
    for (let x = startX; x <= right; x += GRID_SIZE) {
      if (x % (GRID_SIZE * 5) !== 0) continue;
      gridCtx.moveTo(x, top);
      gridCtx.lineTo(x, bottom);
    }
    for (let y = startY; y <= bottom; y += GRID_SIZE) {
      if (y % (GRID_SIZE * 5) !== 0) continue;
      gridCtx.moveTo(left, y);
      gridCtx.lineTo(right, y);
    }
    gridCtx.stroke();

    gridCtx.restore();
    gridCacheDirty = false;
  }

  function renderSchematic() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (gridCacheDirty) rebuildGridCache();

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(gridCache, 0, 0, width, height);

    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    drawWires();
    drawActiveWirePreview();

    for (const gate of engine.gates) {
      gate.draw(ctx, selectedGateIds.has(gate.id), hoveredPin);
    }

    if (interaction.mode === "MARQUEE" && interaction.marqueeRect) {
      const r = interaction.marqueeRect;
      ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
      ctx.lineWidth = 1.2 / camera.zoom;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }

    ctx.restore();
  }

  function drawWires() {
    for (const wire of engine.wires) {
      const pts = getWirePoints(wire);
      if (!pts) continue;

      const isSelected = wire.id === selectedWireId;
      const isHovered = wire.id === hoveredWireId;

      ctx.beginPath();
      ctx.moveTo(pts.p1.x, pts.p1.y);
      ctx.bezierCurveTo(
        pts.cp1.x,
        pts.cp1.y,
        pts.cp2.x,
        pts.cp2.y,
        pts.p2.x,
        pts.p2.y,
      );

      if (isSelected) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 8;
        ctx.stroke();
      } else if (isHovered) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.lineWidth = 7;
        ctx.stroke();
      } else if (pts.isHigh) {
        ctx.strokeStyle = "rgba(16, 185, 129, 0.22)";
        ctx.lineWidth = 6;
        ctx.stroke();
      }

      ctx.strokeStyle = isSelected
        ? "#38bdf8"
        : pts.isHigh
          ? "#10b981"
          : "#475569";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      if (pts.isHigh) {
        ctx.save();
        ctx.setLineDash([6, 18]);
        ctx.lineDashOffset = -engine.wirePulseOffset;
        ctx.strokeStyle = "rgba(167, 243, 208, 0.85)";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawActiveWirePreview() {
    if (interaction.mode !== "WIRE" || !interaction.wireStart) return;
    const srcGate = engine.getGateById(interaction.wireStart.gateId);
    if (!srcGate) return;

    const startPos = srcGate.getPinWorldPos(
      interaction.wireStart.isOutput,
      interaction.wireStart.pinIndex,
    );
    const endPos =
      hoveredPin && hoveredPin.isOutput !== interaction.wireStart.isOutput
        ? { x: hoveredPin.x, y: hoveredPin.y }
        : interaction.wireCursorWorld;

    const p1 = interaction.wireStart.isOutput ? startPos : endPos;
    const p2 = interaction.wireStart.isOutput ? endPos : startPos;
    const dx = Math.max(45, Math.abs(p2.x - p1.x) * 0.5);

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.90)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.bezierCurveTo(p1.x + dx, p1.y, p2.x - dx, p2.y, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Multi-Channel Timing Analyzer Strip
  // ---------------------------------------------------------------------------
  function renderTimingAnalyzer() {
    const w = timingCanvas.clientWidth;
    const h = timingCanvas.clientHeight;
    tCtx.clearRect(0, 0, w, h);

    if (engine.waveforms.length < 2) {
      tCtx.fillStyle = "rgba(148, 163, 184, 0.45)";
      tCtx.font = "11px 'JetBrains Mono', monospace";
      tCtx.textAlign = "center";
      tCtx.fillText(
        "Toggle a switch, press a button, or run a clock to record live waveforms...",
        w / 2,
        h / 2,
      );
      return;
    }

    const latest = engine.waveforms[engine.waveforms.length - 1];
    const channels = latest.signals.slice(0, 5);
    if (channels.length === 0) return;

    const labelColW = 86;
    const plotW = w - labelColW - 12;
    const rowH = h / channels.length;
    const stepX = plotW / (engine.maxWaveformSamples - 1);

    tCtx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    tCtx.lineWidth = 1;
    tCtx.beginPath();
    tCtx.moveTo(labelColW, 0);
    tCtx.lineTo(labelColW, h);
    tCtx.stroke();

    channels.forEach((ch, chIdx) => {
      const topY = chIdx * rowH;
      const highY = topY + rowH * 0.24;
      const lowY = topY + rowH * 0.78;
      const midY = (highY + lowY) / 2;

      if (chIdx > 0) {
        tCtx.strokeStyle = "rgba(148, 163, 184, 0.08)";
        tCtx.beginPath();
        tCtx.moveTo(0, topY);
        tCtx.lineTo(w, topY);
        tCtx.stroke();
      }

      const isLoad = ch.type === "PROBE" || ch.type === "LAMP";
      tCtx.fillStyle = isLoad ? "#6ee7b7" : "#38bdf8";
      tCtx.font = "600 10px 'JetBrains Mono', monospace";
      tCtx.textAlign = "left";
      tCtx.textBaseline = "middle";
      tCtx.fillText(ch.name.slice(0, 9), 10, midY);

      tCtx.strokeStyle = isLoad ? "#10b981" : "#38bdf8";
      tCtx.lineWidth = 1.6;
      tCtx.beginPath();

      let prevY = null;
      engine.waveforms.forEach((sample, sIdx) => {
        const sig = sample.signals.find((s) => s.id === ch.id);
        const val = sig ? sig.value : LOGIC.LOW;
        const y = val === LOGIC.HIGH ? highY : val === LOGIC.Z ? midY : lowY;
        const x = labelColW + sIdx * stepX;

        if (sIdx === 0) {
          tCtx.moveTo(x, y);
        } else {
          if (prevY !== y) tCtx.lineTo(x, prevY);
          tCtx.lineTo(x, y);
        }
        prevY = y;
      });
      tCtx.stroke();
    });
  }

  // ---------------------------------------------------------------------------
  // Context-Sensitive Component & Wire Inspector
  // ---------------------------------------------------------------------------
  function updateInspector() {
    const container = document.getElementById("inspectorContent");

    // Wire selected
    if (selectedWireId) {
      const wire = engine.getWireById(selectedWireId);
      if (wire) {
        const src = engine.getGateById(wire.fromGateId);
        const dst = engine.getGateById(wire.toGateId);
        container.className = "inspector-card";
        container.innerHTML = `
          <div class="pin-item">
            <span>Conductor Wire</span>
            <span class="state-pill ${wire.voltage > 0.1 ? "state-1" : "state-0"}">
              ${wire.voltage > 0.1 ? "ENERGIZED" : "0V LOW"}
            </span>
          </div>
          <div class="telemetry-box">
            <div>Node Voltage: <strong>${wire.voltage.toFixed(2)} V</strong></div>
            <div>Branch Current: <strong>${wire.currentMa.toFixed(2)} mA</strong></div>
            <div>Route: ${src?.label || src?.type} → ${dst?.label || dst?.type}</div>
          </div>
          <div class="inspector-actions">
            <button id="inspDeleteWireBtn" class="btn btn-xs btn-danger">Disconnect Wire (Del)</button>
          </div>
        `;
        document.getElementById("inspDeleteWireBtn").onclick = () => {
          engine.removeWire(wire.id);
          selectedWireId = null;
          truthTableDirty = true;
          updateInspector();
        };
        return;
      }
    }

    if (selectedGateIds.size === 0) {
      container.className = "inspector-empty";
      container.textContent =
        "Click any component or wire on the canvas to adjust resistance (Ω), supply voltage (V), LED color, or inspect live current (mA).";
      return;
    }

    if (selectedGateIds.size > 1) {
      container.className = "inspector-card";
      container.innerHTML = `
        <div class="pin-item">
          <span>Selected Parts</span>
          <span class="state-pill state-1">${selectedGateIds.size} items</span>
        </div>
        <div class="inspector-actions">
          <button id="inspRotateBtn" class="btn btn-xs">Rotate 90° (R)</button>
          <button id="inspDuplicateBtn" class="btn btn-xs">Duplicate (Ctrl+D)</button>
          <button id="inspDeleteBtn" class="btn btn-xs btn-danger">Delete</button>
        </div>
      `;
      document.getElementById("inspRotateBtn").onclick = rotateSelected;
      document.getElementById("inspDuplicateBtn").onclick = duplicateSelected;
      document.getElementById("inspDeleteBtn").onclick = deleteSelected;
      return;
    }

    const [id] = selectedGateIds;
    const gate = engine.getGateById(id);
    if (!gate) return;

    const spec = COMPONENT_SPECS[gate.type];
    const formatState = (v, volt) =>
      v === LOGIC.HIGH
        ? `<span class="state-pill state-1">1 (${volt.toFixed(1)}V)</span>`
        : v === LOGIC.Z
          ? `<span class="state-pill state-z">Z (FLOAT)</span>`
          : `<span class="state-pill state-0">0 (0.0V)</span>`;

    const inputsHtml = gate.inputs
      .map(
        (p) =>
          `<div class="pin-item"><span>IN · ${p.name}</span>${formatState(
            p.value,
            p.voltage,
          )}</div>`,
      )
      .join("");

    const outputsHtml = gate.outputs
      .map(
        (p) =>
          `<div class="pin-item"><span>OUT · ${p.name}</span>${formatState(
            p.value,
            p.voltage,
          )}</div>`,
      )
      .join("");

    // Component-specific parameter controls
    let extraControlsHtml = "";
    if (gate.type === "RESISTOR") {
      extraControlsHtml = `
        <div class="inspector-row">
          <label for="inspResInput">Resistance (Ohms Ω)</label>
          <input id="inspResInput" class="inspector-input" type="number" min="1" max="1000000" step="10" value="${gate.resistance}" />
          <div class="preset-chips">
            <button class="chip-btn" data-res="47">47Ω</button>
            <button class="chip-btn" data-res="220">220Ω</button>
            <button class="chip-btn" data-res="330">330Ω</button>
            <button class="chip-btn" data-res="1000">1kΩ</button>
            <button class="chip-btn" data-res="10000">10kΩ</button>
          </div>
        </div>
        <div class="telemetry-box">
          <div>Voltage Drop: <strong>${gate.telemetry.voltageDrop.toFixed(2)} V</strong></div>
          <div>Series Current: <strong>${gate.telemetry.currentMa.toFixed(2)} mA</strong></div>
          <div>Dissipation: <strong>${gate.telemetry.powerMw.toFixed(1)} mW</strong></div>
        </div>
      `;
    } else if (gate.type === "VCC") {
      extraControlsHtml = `
        <div class="inspector-row">
          <label for="inspVoltInput">DC Supply Voltage (V)</label>
          <input id="inspVoltInput" class="inspector-input" type="number" min="1" max="48" step="0.1" value="${gate.supplyVoltage}" />
          <div class="preset-chips">
            <button class="chip-btn" data-volt="3.3">3.3V</button>
            <button class="chip-btn" data-volt="5">5.0V</button>
            <button class="chip-btn" data-volt="9">9.0V</button>
            <button class="chip-btn" data-volt="12">12.0V</button>
          </div>
        </div>
      `;
    } else if (gate.type === "LED") {
      extraControlsHtml = `
        <div class="inspector-row">
          <label for="inspLedColor">LED Emitter Color (V<sub>f</sub>)</label>
          <select id="inspLedColor" class="inspector-select">
            <option value="RED" ${gate.ledColor === "RED" ? "selected" : ""}>Red (Vf = 2.0V)</option>
            <option value="GREEN" ${gate.ledColor === "GREEN" ? "selected" : ""}>Green (Vf = 2.2V)</option>
            <option value="YELLOW" ${gate.ledColor === "YELLOW" ? "selected" : ""}>Yellow (Vf = 2.1V)</option>
            <option value="BLUE" ${gate.ledColor === "BLUE" ? "selected" : ""}>Blue (Vf = 3.2V)</option>
          </select>
        </div>
        <div class="telemetry-box ${gate.telemetry.overcurrent ? "telemetry-warn" : ""}">
          <div>Forward Current: <strong>${gate.telemetry.currentMa.toFixed(2)} mA</strong></div>
          <div>Brightness: <strong>${Math.round(gate.telemetry.brightness * 100)}%</strong></div>
          ${
            gate.telemetry.overcurrent
              ? "<div><strong>⚠ Overcurrent (&gt;30mA): add a series resistor!</strong></div>"
              : ""
          }
        </div>
      `;
    } else if (gate.type === "LAMP" || gate.type === "BUZZER") {
      extraControlsHtml = `
        <div class="telemetry-box">
          <div>Terminal Voltage: <strong>${gate.telemetry.voltageDrop.toFixed(2)} V</strong></div>
          <div>Load Current: <strong>${gate.telemetry.currentMa.toFixed(2)} mA</strong></div>
          <div>Power: <strong>${gate.telemetry.powerMw.toFixed(1)} mW</strong></div>
        </div>
      `;
    }

    container.className = "inspector-card";
    container.innerHTML = `
      <div class="pin-item">
        <span>Part</span>
        <strong>${spec.name}</strong>
      </div>
      <div class="inspector-row">
        <label for="inspLabelInput">Designator / Label</label>
        <input id="inspLabelInput" class="inspector-input" type="text" maxlength="12" value="${gate.label}" placeholder="e.g. R1, LAMP1, A" />
      </div>
      ${extraControlsHtml}
      ${
        inputsHtml || outputsHtml
          ? `<div class="pin-list">${inputsHtml}${outputsHtml}</div>`
          : ""
      }
      <div class="inspector-actions">
        ${
          gate.type === "SWITCH"
            ? `<button id="inspToggleBtn" class="btn btn-xs btn-primary">Toggle Switch</button>`
            : ""
        }
        <button id="inspRotateBtn" class="btn btn-xs">Rotate 90°</button>
        <button id="inspDuplicateBtn" class="btn btn-xs">Duplicate</button>
        <button id="inspDeleteBtn" class="btn btn-xs btn-danger">Delete</button>
      </div>
    `;

    const labelInput = document.getElementById("inspLabelInput");
    labelInput.addEventListener("input", (e) => {
      gate.label = e.target.value.trim();
      truthTableDirty = true;
    });
    labelInput.addEventListener("change", () => engine.saveSnapshot());

    const resInput = document.getElementById("inspResInput");
    if (resInput) {
      resInput.addEventListener("input", (e) => {
        gate.resistance = Math.max(1, Number(e.target.value) || 1);
        engine.propagateTick(false);
        truthTableDirty = true;
      });
      resInput.addEventListener("change", () => {
        engine.saveSnapshot();
        updateInspector();
      });
      container.querySelectorAll("[data-res]").forEach((btn) => {
        btn.onclick = () => {
          gate.resistance = Number(btn.dataset.res);
          engine.propagateTick(false);
          engine.saveSnapshot();
          truthTableDirty = true;
          updateInspector();
        };
      });
    }

    const voltInput = document.getElementById("inspVoltInput");
    if (voltInput) {
      voltInput.addEventListener("input", (e) => {
        gate.supplyVoltage = Math.max(0.5, Number(e.target.value) || 5);
        engine.propagateTick(false);
      });
      voltInput.addEventListener("change", () => {
        engine.saveSnapshot();
        updateInspector();
      });
      container.querySelectorAll("[data-volt]").forEach((btn) => {
        btn.onclick = () => {
          gate.supplyVoltage = Number(btn.dataset.volt);
          engine.propagateTick(false);
          engine.saveSnapshot();
          updateInspector();
        };
      });
    }

    const ledColorSel = document.getElementById("inspLedColor");
    if (ledColorSel) {
      ledColorSel.addEventListener("change", (e) => {
        gate.ledColor = e.target.value;
        engine.propagateTick(false);
        engine.saveSnapshot();
        updateInspector();
      });
    }

    const toggleBtn = document.getElementById("inspToggleBtn");
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        gate.toggleSwitch();
        engine.propagateTick(true);
        truthTableDirty = true;
        updateInspector();
      };
    }

    document.getElementById("inspRotateBtn").onclick = rotateSelected;
    document.getElementById("inspDuplicateBtn").onclick = duplicateSelected;
    document.getElementById("inspDeleteBtn").onclick = deleteSelected;
  }

  function updateTruthTableUI() {
    const eqBox = document.getElementById("booleanEquations");
    const thead = document.querySelector("#truthTable thead");
    const tbody = document.querySelector("#truthTable tbody");

    const result = engine.computeTruthTable();
    if (!result) {
      eqBox.textContent =
        "Add standalone Switches & Probes/Lamps to synthesize Boolean equations.";
      thead.innerHTML = "";
      tbody.innerHTML = "";
      return;
    }

    if (result.tooManyInputs) {
      eqBox.textContent = `Truth table paused (${result.count} switches > 5 max limit).`;
      thead.innerHTML = "";
      tbody.innerHTML = "";
      return;
    }

    eqBox.innerHTML = result.equations.map((eq) => `<div>${eq}</div>`).join("");

    thead.innerHTML = `<tr>
      ${result.inputNames.map((n) => `<th>${n}</th>`).join("")}
      ${result.outputNames.map((n) => `<th class="out-col">${n}</th>`).join("")}
    </tr>`;

    tbody.innerHTML = result.rows
      .map((row) => {
        const isCurrent = row.inputs.every(
          (v, idx) => v === result.currentInputs[idx],
        );
        const inCells = row.inputs
          .map((v) => `<td class="val-${v}">${v}</td>`)
          .join("");
        const outCells = row.outputs
          .map((v) => `<td class="val-${v}">${v}</td>`)
          .join("");
        return `<tr class="${isCurrent ? "active-row" : ""}">${inCells}${outCells}</tr>`;
      })
      .join("");
  }

  const hudCache = new Map();
  function setText(id, text) {
    if (hudCache.get(id) === text) return;
    hudCache.set(id, text);
    document.getElementById(id).textContent = text;
  }
  function updateHud() {
    setText("hudSimTime", `t = ${engine.simTimeNs} ns`);
    setText("hudCounts", `${engine.gates.length} Parts · ${engine.wires.length} Wires`);
    setText("hudZoom", `${Math.round(camera.zoom * 100)}%`);

    setText(
      "hudHint",
      interaction.mode === "WIRE"
        ? "Click target pin to finish wire (Esc to cancel)"
        : "Tip: Click or drag any pin to wire · R to rotate",
    );
  }

  // ---------------------------------------------------------------------------
  // Actions: Rotate, Duplicate, Delete, Fit View
  // ---------------------------------------------------------------------------
  function rotateSelected() {
    if (selectedGateIds.size === 0) return;
    selectedGateIds.forEach((id) => {
      const g = engine.getGateById(id);
      if (g) g.rotate90();
    });
    engine.saveSnapshot();
  }

  function deleteSelected() {
    if (selectedWireId) {
      engine.removeWire(selectedWireId);
      selectedWireId = null;
      truthTableDirty = true;
      updateInspector();
      return;
    }
    if (selectedGateIds.size === 0) return;
    engine.removeGates([...selectedGateIds]);
    selectedGateIds.clear();
    truthTableDirty = true;
    updateInspector();
  }

  function duplicateSelected() {
    if (selectedGateIds.size === 0) return;
    const newIds = new Set();
    const idMap = new Map();
    selectedGateIds.forEach((id) => {
      const orig = engine.getGateById(id);
      if (orig) {
        const copy = engine.addGate(orig.type, orig.x + 40, orig.y + 40, orig.label);
        copy.rotation = orig.rotation;
        copy.resistance = orig.resistance;
        copy.supplyVoltage = orig.supplyVoltage;
        copy.ledColor = orig.ledColor;
        idMap.set(id, copy.id);
        newIds.add(copy.id);
      }
    });
    // Re-create wires that connect two duplicated parts
    [...engine.wires].forEach((w) => {
      if (idMap.has(w.fromGateId) && idMap.has(w.toGateId)) {
        engine.addWire(idMap.get(w.fromGateId), w.fromPin, idMap.get(w.toGateId), w.toPin);
      }
    });
    selectedGateIds = newIds;
    truthTableDirty = true;
    updateInspector();
  }

  function fitCircuitToScreen() {
    if (engine.gates.length === 0) {
      camera.x = 0;
      camera.y = 0;
      camera.zoom = 1;
      gridCacheDirty = true;
      return;
    }
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    engine.gates.forEach((g) => {
      minX = Math.min(minX, g.x - 60);
      minY = Math.min(minY, g.y - 60);
      maxX = Math.max(maxX, g.x + 60);
      maxY = Math.max(maxY, g.y + 60);
    });

    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const bw = Math.max(140, maxX - minX);
    const bh = Math.max(140, maxY - minY);

    camera.zoom = Math.min(1.35, Math.max(0.35, Math.min(cw / bw, ch / bh)));
    camera.x = (cw - bw * camera.zoom) / 2 - minX * camera.zoom;
    camera.y = (ch - bh * camera.zoom) / 2 - minY * camera.zoom;
    gridCacheDirty = true;
  }

  function completeWireConnection(targetPin) {
    const start = interaction.wireStart;
    if (!start || !targetPin || start.isOutput === targetPin.isOutput)
      return false;

    const fromGateId = start.isOutput ? start.gateId : targetPin.gateId;
    const fromPin = start.isOutput ? start.pinIndex : targetPin.pinIndex;
    const toGateId = start.isOutput ? targetPin.gateId : start.gateId;
    const toPin = start.isOutput ? targetPin.pinIndex : start.pinIndex;

    const wire = engine.addWire(fromGateId, fromPin, toGateId, toPin);
    if (wire) {
      truthTableDirty = true;
      updateInspector();
    }
    return Boolean(wire);
  }

  // ---------------------------------------------------------------------------
  // Canvas Pointer & Wheel Events
  // ---------------------------------------------------------------------------
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy);

    interaction.startScreenX = sx;
    interaction.startScreenY = sy;
    interaction.lastWorldX = world.x;
    interaction.lastWorldY = world.y;
    interaction.didMoveGate = false;

    // Right-click cancels active click-to-wire or starts panning
    if (e.button === 2) {
      if (interaction.mode === "WIRE") {
        interaction.mode = "IDLE";
        interaction.wireStart = null;
        interaction.wireClickMode = false;
        return;
      }
      interaction.mode = "PAN";
      canvas.style.cursor = "grabbing";
      return;
    }

    if (e.button === 1) {
      interaction.mode = "PAN";
      canvas.style.cursor = "grabbing";
      return;
    }

    // Complete click-to-wire if already active
    if (interaction.mode === "WIRE" && interaction.wireClickMode) {
      const targetPin = findPinNear(world.x, world.y, 16);
      if (targetPin && targetPin.isOutput !== interaction.wireStart.isOutput) {
        completeWireConnection(targetPin);
      }
      interaction.mode = "IDLE";
      interaction.wireStart = null;
      interaction.wireClickMode = false;
      return;
    }

    // Start bidirectional wire from ANY pin (Output or Input)
    const pin = findPinNear(world.x, world.y);
    if (pin) {
      selectedWireId = null;
      interaction.mode = "WIRE";
      interaction.wireClickMode = false;
      interaction.wireStart = {
        gateId: pin.gateId,
        isOutput: pin.isOutput,
        pinIndex: pin.pinIndex,
      };
      interaction.wireCursorWorld = { x: world.x, y: world.y };
      return;
    }

    // Check component click
    const gate = findGateAt(world.x, world.y);
    if (gate) {
      selectedWireId = null;
      if (!e.shiftKey && !selectedGateIds.has(gate.id)) {
        selectedGateIds.clear();
      }
      selectedGateIds.add(gate.id);
      interaction.mode = "DRAG_GATE";

      // Activate momentary push button immediately on press
      if (gate.type === "PUSH_BUTTON") {
        activeMomentaryBtn = gate;
        gate.setMomentary(true);
        engine.propagateTick(true);
        truthTableDirty = true;
      }

      updateInspector();
      return;
    }

    // Check wire click -> select wire for inspection
    const wireId = findWireNear(world.x, world.y);
    if (wireId) {
      selectedGateIds.clear();
      selectedWireId = wireId;
      updateInspector();
      return;
    }

    // Empty canvas -> start marquee selection
    selectedWireId = null;
    if (!e.shiftKey) selectedGateIds.clear();
    interaction.mode = "MARQUEE";
    interaction.marqueeRect = { x: world.x, y: world.y, w: 0, h: 0 };
    updateInspector();
  });

  window.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy);

    if (interaction.mode === "PAN") {
      camera.x += sx - interaction.startScreenX;
      camera.y += sy - interaction.startScreenY;
      interaction.startScreenX = sx;
      interaction.startScreenY = sy;
      gridCacheDirty = true;
      return;
    }

    if (interaction.mode === "DRAG_GATE") {
      const distScreen = Math.hypot(
        sx - interaction.startScreenX,
        sy - interaction.startScreenY,
      );
      if (distScreen > 4) {
        interaction.didMoveGate = true;
        const dx = world.x - interaction.lastWorldX;
        const dy = world.y - interaction.lastWorldY;
        selectedGateIds.forEach((id) => {
          const g = engine.getGateById(id);
          if (g) {
            g.x += dx;
            g.y += dy;
          }
        });
      }
      interaction.lastWorldX = world.x;
      interaction.lastWorldY = world.y;
      return;
    }

    if (interaction.mode === "WIRE") {
      interaction.wireCursorWorld = { x: world.x, y: world.y };
      hoveredPin = findPinNear(world.x, world.y, 16);
      return;
    }

    if (interaction.mode === "MARQUEE") {
      const x0 = interaction.lastWorldX;
      const y0 = interaction.lastWorldY;
      interaction.marqueeRect = {
        x: Math.min(x0, world.x),
        y: Math.min(y0, world.y),
        w: Math.abs(world.x - x0),
        h: Math.abs(world.y - y0),
      };
      return;
    }

    hoveredPin = findPinNear(world.x, world.y);
    hoveredWireId = hoveredPin ? null : findWireNear(world.x, world.y);
    canvas.style.cursor = hoveredPin
      ? "pointer"
      : hoveredWireId
        ? "pointer"
        : findGateAt(world.x, world.y)
          ? "move"
          : "crosshair";
  });

  window.addEventListener("pointerup", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy);

    // Release momentary push button
    if (activeMomentaryBtn) {
      activeMomentaryBtn.setMomentary(false);
      activeMomentaryBtn = null;
      engine.propagateTick(true);
      truthTableDirty = true;
      updateInspector();
    }

    if (interaction.mode === "DRAG_GATE") {
      if (interaction.didMoveGate) {
        selectedGateIds.forEach((id) => {
          const g = engine.getGateById(id);
          if (g) {
            g.x = snapToGrid(g.x);
            g.y = snapToGrid(g.y);
          }
        });
        engine.saveSnapshot();
      } else {
        const clicked = findGateAt(world.x, world.y);
        if (clicked && clicked.type === "SWITCH") {
          clicked.toggleSwitch();
          engine.propagateTick(true);
          truthTableDirty = true;
          updateInspector();
        }
      }
      interaction.mode = "IDLE";
    } else if (interaction.mode === "WIRE" && interaction.wireStart) {
      const dragDist = Math.hypot(
        sx - interaction.startScreenX,
        sy - interaction.startScreenY,
      );
      if (dragDist < 5) {
        // Pure click on pin -> enter click-to-connect mode
        interaction.wireClickMode = true;
        return;
      }

      const targetPin = findPinNear(world.x, world.y, 16);
      if (targetPin && targetPin.isOutput !== interaction.wireStart.isOutput) {
        completeWireConnection(targetPin);
      }
      interaction.mode = "IDLE";
      interaction.wireStart = null;
      interaction.wireClickMode = false;
    } else if (interaction.mode === "MARQUEE" && interaction.marqueeRect) {
      const r = interaction.marqueeRect;
      engine.gates.forEach((g) => {
        if (g.x >= r.x && g.x <= r.x + r.w && g.y >= r.y && g.y <= r.y + r.h) {
          selectedGateIds.add(g.id);
        }
      });
      updateInspector();
      interaction.mode = "IDLE";
      interaction.marqueeRect = null;
    } else if (interaction.mode === "PAN") {
      interaction.mode = "IDLE";
    }

    canvas.style.cursor = "crosshair";
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.min(2.2, Math.max(0.3, camera.zoom * zoomFactor));

      camera.x = sx - ((sx - camera.x) / camera.zoom) * nextZoom;
      camera.y = sy - ((sy - camera.y) / camera.zoom) * nextZoom;
      camera.zoom = nextZoom;
      gridCacheDirty = true;
    },
    { passive: false },
  );

  // ---------------------------------------------------------------------------
  // Component Palette Search, Drag-and-Drop & Click Placement
  // ---------------------------------------------------------------------------
  document.getElementById("compSearchInput").addEventListener("input", (e) => {
    const query = e.target.value.trim().toLowerCase();
    document.querySelectorAll("[data-category]").forEach((section) => {
      let visibleCount = 0;
      section.querySelectorAll(".comp-btn").forEach((btn) => {
        const match =
          !query ||
          btn.textContent.toLowerCase().includes(query) ||
          (btn.dataset.keywords || "").includes(query);
        btn.style.display = match ? "flex" : "none";
        if (match) visibleCount++;
      });
      section.style.display = visibleCount > 0 ? "block" : "none";
    });
  });

  document.querySelectorAll(".comp-btn").forEach((btn) => {
    const type = btn.dataset.type;

    btn.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", type);
    });

    btn.addEventListener("click", () => {
      const center = screenToWorld(
        canvas.clientWidth / 2,
        canvas.clientHeight / 2,
      );
      const offset = (engine.gates.length % 5) * 20;
      const gate = engine.addGate(
        type,
        snapToGrid(center.x + offset),
        snapToGrid(center.y + offset),
      );
      selectedWireId = null;
      selectedGateIds = new Set([gate.id]);
      truthTableDirty = true;
      updateInspector();
    });
  });

  canvas.addEventListener("dragover", (e) => e.preventDefault());
  canvas.addEventListener("drop", (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData("text/plain");
    if (!type || !COMPONENT_SPECS[type]) return;

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const gate = engine.addGate(type, snapToGrid(world.x), snapToGrid(world.y));
    selectedWireId = null;
    selectedGateIds = new Set([gate.id]);
    truthTableDirty = true;
    updateInspector();
  });

  // ---------------------------------------------------------------------------
  // Toolbar & Keyboard Shortcuts
  // ---------------------------------------------------------------------------
  const btnRunPause = document.getElementById("btnRunPause");
  btnRunPause.addEventListener("click", () => {
    engine.isRunning = !engine.isRunning;
    btnRunPause.classList.toggle("paused", !engine.isRunning);
    document.getElementById("runStateIcon").textContent = engine.isRunning
      ? "❚❚"
      : "▶";
    document.getElementById("runStateText").textContent = engine.isRunning
      ? "Running"
      : "Paused";
  });

  document.getElementById("btnStep").addEventListener("click", () => {
    engine.gates.forEach((g) => g.stepClock());
    engine.propagateTick(true);
    updateInspector();
  });

  document.getElementById("delaySelect").addEventListener("change", (e) => {
    engine.propagationDelayNs = Number(e.target.value);
  });

  document.getElementById("clockFreqSelect").addEventListener("change", (e) => {
    engine.clockFreqHz = Number(e.target.value);
  });

  document.getElementById("presetSelect").addEventListener("change", (e) => {
    if (!e.target.value) return;
    engine.loadPreset(e.target.value);
    selectedGateIds.clear();
    selectedWireId = null;
    fitCircuitToScreen();
    truthTableDirty = true;
    updateInspector();
    e.target.value = "";
  });

  document
    .getElementById("btnRotate")
    .addEventListener("click", rotateSelected);

  document.getElementById("btnUndo").addEventListener("click", () => {
    if (engine.undo()) {
      selectedGateIds.clear();
      selectedWireId = null;
      truthTableDirty = true;
      updateInspector();
    }
  });

  document.getElementById("btnRedo").addEventListener("click", () => {
    if (engine.redo()) {
      selectedGateIds.clear();
      selectedWireId = null;
      truthTableDirty = true;
      updateInspector();
    }
  });

  document.getElementById("btnExport").addEventListener("click", () => {
    const blob = new Blob([engine.serialize()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logiclab-eesim-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const fileImportInput = document.getElementById("fileImportInput");
  document.getElementById("btnImport").addEventListener("click", () => {
    fileImportInput.click();
  });
  fileImportInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        engine.deserialize(reader.result, true);
        selectedGateIds.clear();
        selectedWireId = null;
        fitCircuitToScreen();
        truthTableDirty = true;
        updateInspector();
      } catch (err) {
        alert("Invalid schematic JSON file.");
      }
    };
    reader.readAsText(file);
    fileImportInput.value = "";
  });

  document.getElementById("btnClear").addEventListener("click", () => {
    engine.gates = [];
    engine.wires = [];
    engine.simTimeNs = 0;
    engine.clearWaveforms();
    engine.saveSnapshot();
    selectedGateIds.clear();
    selectedWireId = null;
    truthTableDirty = true;
    updateInspector();
  });

  document.getElementById("btnClearWaveforms").addEventListener("click", () => {
    engine.clearWaveforms();
  });

  document.getElementById("btnZoomIn").addEventListener("click", () => {
    camera.zoom = Math.min(2.2, camera.zoom * 1.15);
    gridCacheDirty = true;
  });
  document.getElementById("btnZoomOut").addEventListener("click", () => {
    camera.zoom = Math.max(0.3, camera.zoom / 1.15);
    gridCacheDirty = true;
  });
  document
    .getElementById("btnFitView")
    .addEventListener("click", fitCircuitToScreen);

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      selectedWireId = null;
      selectedGateIds = new Set(engine.gates.map((g) => g.id));
      updateInspector();
      return;
    }
    if (e.key.startsWith("Arrow") && selectedGateIds.size) {
      e.preventDefault();
      const step = e.shiftKey ? GRID_SIZE * 5 : GRID_SIZE;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      selectedGateIds.forEach((id) => {
        const g = engine.getGateById(id);
        if (g) { g.x += dx; g.y += dy; }
      });
      engine.saveSnapshot();
      return;
    }
    if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey) {
      fitCircuitToScreen();
      return;
    }

    if (e.key === "Escape" && interaction.mode !== "WIRE") {
      selectedGateIds.clear();
      selectedWireId = null;
      updateInspector();
    } else if (e.key === "Escape") {
      interaction.mode = "IDLE";
      interaction.wireStart = null;
      interaction.wireClickMode = false;
    } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) {
      rotateSelected();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      deleteSelected();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (engine.undo()) {
        selectedGateIds.clear();
        selectedWireId = null;
        truthTableDirty = true;
        updateInspector();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      if (engine.redo()) {
        selectedGateIds.clear();
        selectedWireId = null;
        truthTableDirty = true;
        updateInspector();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateSelected();
    } else if (e.code === "Space") {
      e.preventDefault();
      btnRunPause.click();
    }
  });

  // ---------------------------------------------------------------------------
  // Main 60 FPS Animation & Simulation Loop
  // ---------------------------------------------------------------------------
  function frameLoop(now) {
    const dtMs = Math.min(100, now - lastFrameTime);
    lastFrameTime = now;

    engine.update(dtMs);
    renderSchematic();
    renderTimingAnalyzer();
    updateHud();

    if (truthTableDirty && now - lastTruthUpdate > 120) {
      updateTruthTableUI();
      truthTableDirty = false;
      lastTruthUpdate = now;
    }

    requestAnimationFrame(frameLoop);
  }

  // Autosave to localStorage (debounced) and restore last session on load
  const SAVE_KEY = "logiclab-eesim-autosave";
  let saveTimer = null;
  engine.onChange = (snap) => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(SAVE_KEY, snap); } catch (_) {}
    }, 400);
  };

  window.addEventListener("resize", resizeCanvases);
  resizeCanvases();
  let restored = false;
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
      engine.deserialize(saved, false);
      engine.undoStack = [];
      engine.saveSnapshot();
      restored = engine.gates.length > 0;
    }
  } catch (_) {}
  if (!restored) engine.loadPreset("lamp_series");
  fitCircuitToScreen();
  updateTruthTableUI();
  requestAnimationFrame(frameLoop);
})();
