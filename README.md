# LogicLab EE-SIM v1.0 — Electrical Schematic & Digital Logic Workstation

An interactive HTML5 Canvas electrical schematic and digital logic simulator built for Electrical Engineering coursework, circuit prototyping, and logic propagation analysis.

## Key Capabilities

- **Hybrid Electrical & Digital Solver**: True nodal analysis (KCL, $G\cdot V = I$) solves DC resistive networks—including series, parallel, voltage dividers, multiple sources, and closed loops. LEDs use a piecewise-linear diode model, while digital gates use two-phase propagation ($t_{pd}$).
- **Complete Component Palette**:
  - **Power & Passive**: DC Supply (`3.3V–12V`), Ground (`GND`), Resistor (`Ω`), Indicator Lamp, LED Diode (`Red`, `Green`, `Yellow`, `Blue`), and Piezo Buzzer.
  - **Controls & Meters**: Toggle Switch, Momentary Push Button, Programmable Clock (`0.5 Hz–5 Hz`), Digital Voltmeter, Logic Probe, and 4-Bit 7-Segment Hex Display.
  - **Combinational & Sequential**: `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, `XNOR`, `BUFFER`, Edge-Triggered `D Flip-Flop`, `SR Latch`, and `2:1 Multiplexer`.
- **8 Ready-to-Run Lab Presets**: Includes Lamp + Series Resistor Dimmer, LED Current-Limiting & Overcurrent Lab, Resistive Voltage Divider, Parallel vs. Series Lamps, Half Adder, Full Adder, SR Latch, and 4-Bit Ripple Counter.
- **Usability & Performance**: Bidirectional click-or-drag wiring, `90°` component rotation (`R`), live component/wire telemetry inspector, automated Boolean SOP & Truth Table synthesis, and offscreen-cached 60 FPS canvas rendering.

## Electrical Model & Assumptions (for coursework)

- **Nodes & Implicit Ground**: Wires merge connected pins into a single ideal node; wire direction does not matter. A `GND` part defines `0 V`. For convenience during quick prototyping, an indicator lamp, LED, or buzzer with its second pin left unwired automatically returns to `0 V` (`GND`) implicitly rather than remaining open-circuit.
- **Passive Loads**:
  - **Resistor**: Ideal resistance; triggers a power dissipation warning above `250 mW` (`¼ W`).
  - **Indicator Lamp**: Fixed `25 Ω` resistive load, rated for `5 V`.
  - **Piezo Buzzer**: Fixed `150 Ω` resistive load.
  - **LED**: Piecewise-linear diode model with forward voltage $V_f$ by color (`Red: 2.0 V`, `Green: 2.2 V`, `Yellow: 2.1 V`, `Blue: 3.2 V`) in series with `10 Ω` internal resistance. Triggers an overcurrent warning above `30 mA`.
- **Switches & Probes**: Closed switch has `10 mΩ` on-resistance; open switch is treated as a true open circuit. Digital Voltmeter and Logic Probe have `10 MΩ` input impedance.
- **Sources & Logic Levels**: `VCC` / DC Supply behaves as an ideal voltage source (`1 mΩ` internal resistance). Digital gate outputs operate at fixed `5 V` (HIGH) / `0 V` (LOW) behind `1 Ω` output impedance—independent of any DC Supply value placed on the canvas—and are not current-limited like physical ICs.
- **Scope Limitations**: Reactive components (capacitors and inductors / transient RC/RL analysis), thermal drift, manufacturing tolerances, and AC sources are not modeled.
