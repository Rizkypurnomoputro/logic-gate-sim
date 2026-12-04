# LogicLab EE-SIM v1.0 — Electrical Schematic & Digital Logic Workstation

An interactive HTML5 Canvas electrical schematic and digital logic simulator built for Electrical Engineering coursework, circuit prototyping, and timing analysis.

## Key Capabilities
- **Hybrid Electrical & Digital Solver**: True nodal analysis (KCL, $G\cdot V = I$) solves any resistive network: series, parallel, dividers, multiple sources, loops. LEDs use a piecewise-linear diode model; digital gates use two-phase propagation ($t_{pd}$).
- **Complete Component Palette**:
  - **Power & Passive**: DC Supply (`3.3V–12V`), Ground (`GND`), Resistor (`Ω`), Indicator Lamp, LED Diode (`Red`, `Green`, `Yellow`, `Blue`), and Piezo Buzzer.
  - **Controls & Meters**: Toggle Switch, Momentary Push Button, Programmable Clock (`0.5 Hz–5 Hz`), Digital Voltmeter, Logic Probe, and 4-Bit 7-Segment Hex Display.
  - **Combinational & Sequential**: `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, `XNOR`, `BUFFER`, Edge-Triggered `D Flip-Flop`, `SR Latch`, and `2:1 Multiplexer`.
- **8 Ready-to-Run Lab Presets**: Includes Lamp + Series Resistor Dimmer, LED Current-Limiting & Overcurrent Lab, Resistive Voltage Divider, Parallel vs. Series Lamps, Half Adder, Full Adder, SR Latch, and 4-Bit Ripple Counter.
- **Usability & Performance**: Bidirectional click-or-drag wiring, `90°` component rotation (`R`), live component/wire telemetry inspector, automated Boolean SOP & Truth Table synthesis, and offscreen-cached 60 FPS canvas rendering.

## Electrical Model & Assumptions (for coursework)
- Wires merge pins into one node; direction does not matter. A `GND` part defines 0 V. A lamp/LED/buzzer with its second pin unwired returns to ground implicitly.
- Resistor: ideal, power warning above 250 mW (¼ W). Lamp: fixed 25 Ω, rated 5 V. Buzzer: 150 Ω.
- LED: piecewise-linear diode, $V_f$ per colour (R 2.0, G 2.2, Y 2.1, B 3.2 V) plus 10 Ω series resistance. Warning above 30 mA.
- Closed switch: 10 mΩ. Open switch: no connection. Voltmeter/probe input impedance: 10 MΩ.
- VCC: ideal source (1 mΩ). Logic outputs: 5 V / 0 V behind 1 Ω (ideal-ish, not current-limited like real gates).
- Not modelled: capacitors/inductors (no transient analysis), temperature, component tolerances, AC.
