# LogicLab EE-SIM v1.0 — Electrical Schematic & Digital Logic Workstation

An interactive HTML5 Canvas electrical schematic and digital logic simulator built for Electrical Engineering coursework, circuit prototyping, and timing analysis.

## Key Capabilities
- **Hybrid Electrical & Digital Solver**: Simulates Ohm's Law branch current ($I = V / R$), resistive voltage dividers, LED forward voltage drops ($V_f$) with overcurrent warnings, lamp filament brightness, and two-phase discrete gate propagation ($t_{pd}$)
  
- **Complete Component Palette**:
  - **Power & Passive**: DC Supply (`3.3V–12V`), Ground (`GND`), Resistor (`Ω`), Indicator Lamp, LED Diode (`Red`, `Green`, `Yellow`, `Blue`), and Piezo Buzzer.
  - **Controls & Meters**: Toggle Switch, Momentary Push Button, Programmable Clock (`0.5 Hz–5 Hz`), Digital Voltmeter, Logic Probe, and 4-Bit 7-Segment Hex Display.
  - **Combinational & Sequential**: `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, `XNOR`, `BUFFER`, Edge-Triggered `D Flip-Flop`, `SR Latch`, and `2:1 Multiplexer`.
    
- **8 Ready-to-Run Lab Presets**: Includes Lamp + Series Resistor Dimmer, LED Current-Limiting & Overcurrent Lab, Resistive Voltage Divider, Parallel vs. Series Lamps, Half Adder, Full Adder, SR Latch, and 4-Bit Ripple Counter.
  
- **Usability & Performance**: Bidirectional click-or-drag wiring, `90°` component rotation (`R`), live component/wire telemetry inspector, automated Boolean SOP & Truth Table synthesis, and offscreen-cached 60 FPS canvas rendering.
