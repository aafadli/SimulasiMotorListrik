import type {
  MotorSpec,
  SelectedComponentId,
  TelemetryState,
  VehicleInputs,
  VotolParams,
} from '../types/ev';

interface Props {
  inputs: VehicleInputs;
  telemetry: TelemetryState;
  motor: MotorSpec;
  votol: VotolParams;
  selected: SelectedComponentId;
  onSelect: (id: SelectedComponentId) => void;
  onToggleMcb: () => void;
  onToggleIgnition: () => void;
}

function flowDuration(amps: number): string {
  const mag = Math.abs(amps);
  if (mag < 0.2) return '0s';
  const secs = Math.max(0.18, Math.min(2.2, 24 / (mag + 6)));
  return `${secs.toFixed(2)}s`;
}

export function PowertrainSchematic({
  inputs,
  telemetry,
  motor,
  votol,
  selected,
  onSelect,
  onToggleMcb,
  onToggleIgnition,
}: Props) {
  const hvLive = inputs.mcbOn && !telemetry.faults.mcbTripped && !telemetry.faults.bmsCutoff;
  const ctrlLive = telemetry.controllerPowered;
  const motorSpinning = Math.abs(telemetry.motorRpm) > 4;
  const phaseActive = motorSpinning || Math.abs(telemetry.phaseCurrentA) > 1;
  const lvLive = telemetry.dcdcActive;

  const isSelected = (id: SelectedComponentId) => selected === id;
  const nodeStroke = (id: SelectedComponentId, alert = false) => {
    if (alert) return '#DC2626';
    return isSelected(id) ? '#2563EB' : '#CBD5E1';
  };
  const nodeStrokeW = (id: SelectedComponentId, alert = false) =>
    isSelected(id) || alert ? 2.2 : 1.25;

  const bmsAlert = telemetry.faults.bmsCutoff || telemetry.faults.overcurrent;
  const ctrlAlert =
    telemetry.faults.undervoltage ||
    telemetry.faults.overvoltage ||
    telemetry.faults.throttleError ||
    telemetry.faults.overheating;

  const lv = inputs.lowVoltage;
  const blinkOn = telemetry.blinkPhaseOn;
  const headlightOn = lvLive && lv.headlight !== 'off';
  const leftTurnOn = lvLive && (lv.turnSignal === 'left' || lv.turnSignal === 'hazard') && blinkOn;
  const rightTurnOn = lvLive && (lv.turnSignal === 'right' || lv.turnSignal === 'hazard') && blinkOn;
  const brakeLampOn = lvLive && inputs.brakeActive;
  const hornOn = lvLive && lv.hornPressed;

  const battFlowClass =
    telemetry.batteryCurrentA > 0.3
      ? 'wire-flow'
      : telemetry.batteryCurrentA < -0.3
      ? 'wire-flow-reverse'
      : '';
  const phaseFlowClass = telemetry.regenActive
    ? 'wire-flow-reverse'
    : Math.abs(telemetry.motorTorqueNm) > 0.3
    ? 'wire-flow'
    : '';

  const socHeight = Math.max(4, Math.min(54, (telemetry.socPct / 100) * 54));
  const socColor =
    telemetry.socPct < 15 ? '#DC2626' : telemetry.socPct < 30 ? '#D97706' : '#059669';

  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
      {/* Header strip inside card */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#E2E6EC]">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Skema Powertrain &amp; Aliran Daya Interaktif
          </h2>
          <p className="text-xs text-[#64748B]">
            Klik MCB atau Kunci Kontak langsung di skema untuk menyalakan. Pilih blok untuk detail live.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#DC2626] inline-block" />
            72V DC (+)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#334155] inline-block" />
            GND (-)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#D97706] inline-block" />
            U / V / W
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#0284C7] inline-block" />
            12V LV
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#059669] inline-block" />
            Regen / Sinyal
          </span>
        </div>
      </div>

      {/* Main SVG Schematic Stage */}
      <div className="p-2 sm:p-4 bg-[#FAFBFD]">
        <svg
          viewBox="0 0 920 440"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Diagram interaktif sistem sepeda motor listrik Votol EM-100-2-GTS"
        >
          {/* Subtle engineering dot grid */}
          <defs>
            <pattern id="engGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.8" fill="#CBD5E1" opacity="0.6" />
            </pattern>
            <marker id="arrowRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#DC2626" />
            </marker>
            <marker id="arrowBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#0284C7" />
            </marker>
          </defs>
          <rect x="0" y="0" width="920" height="440" fill="url(#engGrid)" rx="8" />

          {/* ==================== WIRES LAYER ==================== */}
          {/* 1. Battery (+) to MCB */}
          <path d="M 164 118 L 214 118" stroke={hvLive || inputs.mcbOn ? '#DC2626' : '#CBD5E1'} strokeWidth="4" fill="none" />
          {hvLive && Math.abs(telemetry.batteryCurrentA) > 0.2 && (
            <path
              d="M 164 118 L 214 118"
              stroke={telemetry.regenActive ? '#6EE7B7' : '#FCA5A5'}
              strokeWidth="2.2"
              fill="none"
              className={battFlowClass}
              style={{ animationDuration: flowDuration(telemetry.batteryCurrentA) }}
            />
          )}

          {/* 2. MCB to Controller B+ */}
          <path d="M 306 118 L 352 118 L 352 146 L 380 146" stroke={hvLive ? '#DC2626' : '#CBD5E1'} strokeWidth="4" fill="none" />
          {hvLive && Math.abs(telemetry.batteryCurrentA) > 0.2 && (
            <path
              d="M 306 118 L 352 118 L 352 146 L 380 146"
              stroke={telemetry.regenActive ? '#6EE7B7' : '#FCA5A5'}
              strokeWidth="2.2"
              fill="none"
              className={battFlowClass}
              style={{ animationDuration: flowDuration(telemetry.batteryCurrentA) }}
            />
          )}

          {/* 3. Battery (-) GND to Controller B- */}
          <path d="M 164 176 L 340 176 L 340 198 L 380 198" stroke="#334155" strokeWidth="3.5" fill="none" />
          {hvLive && Math.abs(telemetry.batteryCurrentA) > 0.2 && (
            <path
              d="M 380 198 L 340 198 L 340 176 L 164 176"
              stroke="#94A3B8"
              strokeWidth="1.8"
              fill="none"
              className={battFlowClass}
              style={{ animationDuration: flowDuration(telemetry.batteryCurrentA) }}
            />
          )}

          {/* 4. Branch from MCB+ through Kunci Kontak (E-Lock) to Controller & DC-DC */}
          <path d="M 328 118 L 328 56 L 236 56" stroke={hvLive ? '#EA580C' : '#CBD5E1'} strokeWidth="2.2" fill="none" />
          <path d="M 328 56 L 456 56 L 456 106" stroke={ctrlLive ? '#EA580C' : '#CBD5E1'} strokeWidth="2.2" fill="none" strokeDasharray={ctrlLive ? 'none' : '4 4'} />
          {/* E-Lock drop wire down to DC-DC */}
          <path d="M 328 146 L 328 292 L 380 292" stroke={hvLive ? '#DC2626' : '#CBD5E1'} strokeWidth="2.4" fill="none" />
          <path d="M 288 176 L 288 320 L 380 320" stroke="#334155" strokeWidth="2.4" fill="none" />
          {/* Ignition wake wire into DC-DC */}
          <path d="M 364 56 L 364 274 L 380 274" stroke={ctrlLive ? '#EA580C' : '#CBD5E1'} strokeWidth="1.8" fill="none" strokeDasharray={ctrlLive ? 'none' : '3 3'} />

          {/* 5. DC-DC 12V output to Low Voltage Bus */}
          <path d="M 534 306 L 602 306" stroke={lvLive ? '#0284C7' : '#CBD5E1'} strokeWidth="3.5" fill="none" />
          {lvLive && telemetry.dcdcLoadW > 1 && (
            <path
              d="M 534 306 L 602 306"
              stroke="#BAE6FD"
              strokeWidth="1.8"
              fill="none"
              className="wire-flow"
              style={{ animationDuration: flowDuration(telemetry.dcdcOutputA * 2) }}
            />
          )}

          {/* 6. Controller to MID Cluster (One-Lin / CAN) */}
          <path d="M 456 106 L 560 56 L 610 56" stroke={ctrlLive ? '#059669' : '#CBD5E1'} strokeWidth="2" fill="none" />
          <text x="536" y="48" fontSize="9.5" fill="#475569" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            {votol.speedoOutput === 'one-lin' ? 'ONE-LIN / SIF' : 'HALL SPEEDO'}
          </text>

          {/* 7. Throttle signal wire to Controller */}
          <path d="M 186 306 L 310 306 L 310 220 L 380 220" stroke={ctrlLive ? (telemetry.faults.throttleError ? '#DC2626' : '#059669') : '#CBD5E1'} strokeWidth="2" fill="none" />
          <text x="248" y="299" fontSize="9.5" fill={telemetry.faults.throttleError ? '#DC2626' : '#475569'} fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            {telemetry.throttleVoltageV.toFixed(2)}V
          </text>

          {/* 8. Controller 3-Phase U/V/W to BLDC Motor */}
          {/* U = Yellow/Amber */}
          <path d="M 534 142 L 602 142" stroke={phaseActive ? '#D97706' : '#CBD5E1'} strokeWidth="3.2" fill="none" />
          {/* V = Blue */}
          <path d="M 534 158 L 602 158" stroke={phaseActive ? '#2563EB' : '#CBD5E1'} strokeWidth="3.2" fill="none" />
          {/* W = Green */}
          <path d="M 534 174 L 602 174" stroke={phaseActive ? '#059669' : '#CBD5E1'} strokeWidth="3.2" fill="none" />
          {phaseActive && (
            <>
              <path d="M 534 142 L 602 142" stroke="#FEF3C7" strokeWidth="1.6" fill="none" className={phaseFlowClass} style={{ animationDuration: flowDuration(telemetry.phaseCurrentA * 0.4) }} />
              <path d="M 534 158 L 602 158" stroke="#DBEAFE" strokeWidth="1.6" fill="none" className={phaseFlowClass} style={{ animationDuration: flowDuration(telemetry.phaseCurrentA * 0.4) }} />
              <path d="M 534 174 L 602 174" stroke="#D1FAE5" strokeWidth="1.6" fill="none" className={phaseFlowClass} style={{ animationDuration: flowDuration(telemetry.phaseCurrentA * 0.4) }} />
            </>
          )}
          {/* Hall sensor bus line */}
          <path d="M 534 202 L 602 202" stroke={ctrlLive ? '#64748B' : '#CBD5E1'} strokeWidth="1.5" strokeDasharray="3 3" fill="none" />
          <text x="568" y="135" fontSize="9" fill="#64748B" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            U · V · W
          </text>
          <text x="568" y="214" fontSize="8.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            HALL 120°
          </text>

          {/* 9. Mechanical Belt/Chain Drive between BLDC Motor and Wheel */}
          <g>
            <path
              d="M 736 144 L 822 126"
              stroke="#334155"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M 736 184 L 822 214"
              stroke="#334155"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
            {motorSpinning && (
              <>
                <path
                  d="M 736 144 L 822 126"
                  stroke="#94A3B8"
                  strokeWidth="1.8"
                  fill="none"
                  className={telemetry.speedKph >= 0 ? 'wire-flow' : 'wire-flow-reverse'}
                  style={{ animationDuration: flowDuration(Math.abs(telemetry.wheelRpm) * 0.08) }}
                />
                <path
                  d="M 822 214 L 736 184"
                  stroke="#94A3B8"
                  strokeWidth="1.8"
                  fill="none"
                  className={telemetry.speedKph >= 0 ? 'wire-flow' : 'wire-flow-reverse'}
                  style={{ animationDuration: flowDuration(Math.abs(telemetry.wheelRpm) * 0.08) }}
                />
              </>
            )}
            <text x="774" y="170" fontSize="9.5" fill="#475569" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              1:{inputs.reductionRatio.toFixed(1)}
            </text>
          </g>

          {/* 10. Battery CAN/COMM line to MID */}
          <path d="M 104 92 L 104 20 L 674 20 L 674 34" stroke={ctrlLive ? '#0D9488' : '#CBD5E1'} strokeWidth="1.6" strokeDasharray="4 3" fill="none" />
          <text x="415" y="15" fontSize="8.5" fill="#475569" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            M25 CHOGORI · CAN-H / CAN-L / COMM (SOC)
          </text>

          {/* ==================== COMPONENT NODES ==================== */}

          {/* 1. BATTERY PACK (Phylion 7224B) */}
          <g onClick={() => onSelect('battery')} className="cursor-pointer">
            <rect
              x="28"
              y="92"
              width="136"
              height="120"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('battery', bmsAlert)}
              strokeWidth={nodeStrokeW('battery', bmsAlert)}
            />
            <text x="40" y="112" fontSize="11" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              Phylion 7224B
            </text>
            <text x="40" y="125" fontSize="9.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              20S1P · 74V 24Ah
            </text>
            {/* Visual Battery SOC Cell Gauge */}
            <rect x="40" y="138" width="30" height="58" rx="4" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.2" />
            <rect x="49" y="133" width="12" height="5" rx="1.5" fill="#94A3B8" />
            <rect
              x="42"
              y={194 - socHeight}
              width="26"
              height={socHeight}
              rx="2.5"
              fill={socColor}
            />
            {/* Numeric Telemetry */}
            <text x="80" y="151" fontSize="14" fontWeight="700" fill="#0F172A" fontFamily="IBM Plex Mono, monospace">
              {telemetry.socPct.toFixed(0)}%
            </text>
            <text x="80" y="167" fontSize="10.5" fill="#334155" fontFamily="IBM Plex Mono, monospace">
              {telemetry.packVoltageV.toFixed(1)} V
            </text>
            <text x="80" y="182" fontSize="10.5" fill={telemetry.batteryCurrentA > 70 ? '#DC2626' : telemetry.batteryCurrentA < -0.5 ? '#059669' : '#334155'} fontFamily="IBM Plex Mono, monospace">
              {telemetry.batteryCurrentA >= 0 ? '+' : ''}{telemetry.batteryCurrentA.toFixed(1)} A
            </text>
            <text x="80" y="197" fontSize="9.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              {telemetry.batteryTempC.toFixed(0)}°C {inputs.charging ? '· CHG' : ''}
            </text>
            {telemetry.faults.bmsCutoff && (
              <rect x="34" y="201" width="124" height="16" rx="4" fill="#FEE2E2" />
            )}
            {telemetry.faults.bmsCutoff && (
              <text x="96" y="212" fontSize="8.5" fontWeight="700" fill="#B91C1C" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
                BMS CUTOFF
              </text>
            )}
          </g>

          {/* 2. MCB DC BREAKER (Clickable toggle) */}
          <g
            onClick={() => {
              onSelect('mcb');
              onToggleMcb();
            }}
            className="cursor-pointer"
          >
            <rect
              x="214"
              y="92"
              width="92"
              height="60"
              rx="8"
              fill={telemetry.faults.mcbTripped ? '#FEF2F2' : inputs.mcbOn ? '#FFFFFF' : '#F8FAFC'}
              stroke={nodeStroke('mcb', telemetry.faults.mcbTripped)}
              strokeWidth={nodeStrokeW('mcb', telemetry.faults.mcbTripped)}
            />
            <text x="260" y="108" fontSize="10" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif" textAnchor="middle">
              MCB {inputs.mcbRatingA}A
            </text>
            {/* Breaker switch symbol */}
            <circle cx="234" cy="126" r="3.5" fill={hvLive ? '#DC2626' : '#94A3B8'} />
            <circle cx="286" cy="126" r="3.5" fill={hvLive ? '#DC2626' : '#94A3B8'} />
            <line
              x1="234"
              y1="126"
              x2={inputs.mcbOn && !telemetry.faults.mcbTripped ? '286' : '278'}
              y2={inputs.mcbOn && !telemetry.faults.mcbTripped ? '126' : '114'}
              stroke={telemetry.faults.mcbTripped ? '#DC2626' : inputs.mcbOn ? '#DC2626' : '#64748B'}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <text
              x="260"
              y="144"
              fontSize="9"
              fontWeight="600"
              fill={telemetry.faults.mcbTripped ? '#DC2626' : inputs.mcbOn ? '#059669' : '#64748B'}
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="middle"
            >
              {telemetry.faults.mcbTripped ? 'TRIP! KLIK' : inputs.mcbOn ? 'ON · TUTUP' : 'OFF · BUKA'}
            </text>
          </g>

          {/* 3. KUNCI KONTAK / E-LOCK (Clickable toggle) */}
          <g
            onClick={() => {
              onSelect('ignition');
              onToggleIgnition();
            }}
            className="cursor-pointer"
          >
            <rect
              x="146"
              y="32"
              width="126"
              height="48"
              rx="8"
              fill={inputs.ignitionOn ? '#FFF7ED' : '#FFFFFF'}
              stroke={nodeStroke('ignition')}
              strokeWidth={nodeStrokeW('ignition')}
            />
            <circle cx="168" cy="56" r="10" fill={inputs.ignitionOn ? '#EA580C' : '#E2E8F0'} />
            <line
              x1="168"
              y1="56"
              x2={inputs.ignitionOn ? '174' : '168'}
              y2={inputs.ignitionOn ? '50' : '48'}
              stroke={inputs.ignitionOn ? '#FFFFFF' : '#475569'}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <text x="186" y="51" fontSize="10" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              Kunci Kontak
            </text>
            <text x="186" y="66" fontSize="9.5" fontWeight="600" fill={inputs.ignitionOn ? '#C2410C' : '#64748B'} fontFamily="IBM Plex Mono, monospace">
              {inputs.ignitionOn ? 'ON · E-LOCK' : 'OFF · LOCK'}
            </text>
          </g>

          {/* 4. CONTROLLER VOTOL EM-100-2-GTS */}
          <g onClick={() => onSelect('controller')} className="cursor-pointer">
            <rect
              x="380"
              y="106"
              width="154"
              height="130"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('controller', ctrlAlert)}
              strokeWidth={nodeStrokeW('controller', ctrlAlert)}
            />
            {/* Top heatsink fins bar */}
            <rect x="392" y="114" width="130" height="8" rx="2" fill={ctrlLive ? '#0F172A' : '#CBD5E1'} />
            <text x="392" y="138" fontSize="11.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              VOTOL EM-100-2-GTS
            </text>
            <text x="392" y="151" fontSize="9" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              {votol.model} · Bus {votol.busbarCurrentA}A · {inputs.gear}
            </text>
            <line x1="392" y1="158" x2="522" y2="158" stroke="#E2E6EC" strokeWidth="1" />
            <text x="392" y="175" fontSize="10" fill="#334155" fontFamily="IBM Plex Mono, monospace">
              Daya: {Math.round(telemetry.dcPowerW)} W
            </text>
            <text x="392" y="190" fontSize="10" fill="#334155" fontFamily="IBM Plex Mono, monospace">
              Fase: {telemetry.phaseCurrentA.toFixed(0)} A pk
            </text>
            <text x="392" y="205" fontSize="10" fill={telemetry.controllerTempC > 75 ? '#D97706' : '#334155'} fontFamily="IBM Plex Mono, monospace">
              MOS : {telemetry.controllerTempC.toFixed(0)}°C
            </text>
            <text
              x="392"
              y="223"
              fontSize="9"
              fontWeight="600"
              fill={
                ctrlAlert
                  ? '#DC2626'
                  : telemetry.regenActive
                  ? '#059669'
                  : telemetry.controllerReady
                  ? '#059669'
                  : telemetry.controllerPowered
                  ? '#D97706'
                  : '#64748B'
              }
              fontFamily="IBM Plex Mono, monospace"
            >
              {ctrlAlert
                ? `FAULT ${telemetry.faultCodeHex.slice(-4)}`
                : telemetry.regenActive
                ? 'EBS REGEN AKTIF'
                : telemetry.controllerReady
                ? 'READY · SINUSOIDAL'
                : telemetry.controllerPowered
                ? `PRE-CHG ${Math.round(telemetry.preDischargeProgress * 100)}%`
                : 'STANDBY (OFF)'}
            </text>
          </g>

          {/* 5. BLDC 2000W MOTOR */}
          <g onClick={() => onSelect('motor')} className="cursor-pointer">
            <rect
              x="602"
              y="112"
              width="142"
              height="118"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('motor')}
              strokeWidth={nodeStrokeW('motor')}
            />
            <text x="673" y="130" fontSize="10.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif" textAnchor="middle">
              {motor.shortName}
            </text>
            {/* Spinning Motor Rotor SVG */}
            <g transform="translate(652, 166)">
              <circle cx="0" cy="0" r="24" fill="#F1F5F9" stroke="#334155" strokeWidth="2.5" />
              <g transform={`rotate(${telemetry.motorAngleDeg})`}>
                <circle cx="0" cy="0" r="17" fill="#FFFFFF" stroke="#64748B" strokeWidth="1" strokeDasharray="4 3" />
                <line x1="-15" y1="0" x2="15" y2="0" stroke="#D97706" strokeWidth="2.5" />
                <line x1="0" y1="-15" x2="0" y2="15" stroke="#2563EB" strokeWidth="2.5" />
                <circle cx="0" cy="0" r="5" fill="#0F172A" />
              </g>
            </g>
            {/* Hall A/B/C state boxes */}
            <g fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fontWeight="600">
              {(['A', 'B', 'C'] as const).map((lbl, idx) => {
                const on = telemetry.hallState[idx] === 1 && ctrlLive;
                const y = 148 + idx * 14;
                return (
                  <g key={lbl}>
                    <rect x="688" y={y} width="44" height="11" rx="2.5" fill={on ? '#DCFCE7' : '#F1F5F9'} stroke={on ? '#16A34A' : '#CBD5E1'} strokeWidth="0.8" />
                    <text x="710" y={y + 8.5} textAnchor="middle" fill={on ? '#166534' : '#64748B'}>
                      H{lbl}:{telemetry.hallState[idx]}
                    </text>
                  </g>
                );
              })}
            </g>
            <text x="673" y="207" fontSize="9.5" fill="#0F172A" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {Math.round(telemetry.motorRpm)} RPM · {telemetry.motorTorqueNm.toFixed(1)} Nm
            </text>
            <text x="673" y="220" fontSize="8.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {telemetry.motorTempC.toFixed(0)}°C · Eff {telemetry.motorEfficiencyPct.toFixed(0)}%
            </text>
          </g>

          {/* 6. TRANSMISSION & SPINNING WHEEL */}
          <g onClick={() => onSelect('transmission')} className="cursor-pointer">
            <rect
              x="778"
              y="92"
              width="126"
              height="160"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('transmission')}
              strokeWidth={nodeStrokeW('transmission')}
            />
            <text x="841" y="110" fontSize="10.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif" textAnchor="middle">
              Roda {inputs.wheelInches}&quot;
            </text>
            {/* Spinning Wheel */}
            <g transform="translate(841, 168)">
              <circle cx="0" cy="0" r="40" fill="none" stroke="#1E293B" strokeWidth="9" />
              <circle cx="0" cy="0" r="35" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1" />
              <g transform={`rotate(${telemetry.wheelAngleDeg})`}>
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <line
                    key={deg}
                    x1="0"
                    y1="0"
                    x2={Math.cos((deg * Math.PI) / 180) * 34}
                    y2={Math.sin((deg * Math.PI) / 180) * 34}
                    stroke="#475569"
                    strokeWidth="2.4"
                  />
                ))}
                {/* Bright orientation marker on rim so spinning is crystal clear */}
                <circle cx="29" cy="0" r="3.5" fill="#DC2626" />
                <circle cx="0" cy="0" r="7" fill="#0F172A" />
              </g>
            </g>
            <text x="841" y="226" fontSize="12" fontWeight="700" fill="#0F172A" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {Math.abs(telemetry.speedKph).toFixed(1)} km/h
            </text>
            <text x="841" y="241" fontSize="9" fill="#64748B" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
              {Math.round(telemetry.wheelRpm)} RPM · {telemetry.wheelTorqueNm.toFixed(0)} Nm
            </text>
          </g>

          {/* 7. MID INSTRUMENT CLUSTER NODE */}
          <g onClick={() => onSelect('mid')} className="cursor-pointer">
            <rect
              x="610"
              y="32"
              width="142"
              height="48"
              rx="8"
              fill={ctrlLive ? '#0F172A' : '#F1F5F9'}
              stroke={nodeStroke('mid')}
              strokeWidth={nodeStrokeW('mid')}
            />
            <text x="622" y="51" fontSize="9.5" fontWeight="600" fill={ctrlLive ? '#94A3B8' : '#64748B'} fontFamily="Plus Jakarta Sans, sans-serif">
              MID Dashboard
            </text>
            <text x="622" y="68" fontSize="13" fontWeight="700" fill={ctrlLive ? '#FFFFFF' : '#94A3B8'} fontFamily="IBM Plex Mono, monospace">
              {ctrlLive ? `${Math.abs(telemetry.speedKph).toFixed(0)} km/h · ${inputs.gear}` : 'OFFLINE'}
            </text>
          </g>

          {/* 8. ELECTRIC THROTTLE NODE */}
          <g onClick={() => onSelect('throttle')} className="cursor-pointer">
            <rect
              x="28"
              y="272"
              width="158"
              height="74"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('throttle', telemetry.faults.throttleError)}
              strokeWidth={nodeStrokeW('throttle', telemetry.faults.throttleError)}
            />
            <text x="40" y="293" fontSize="10.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              Electric Throttle
            </text>
            <text x="40" y="308" fontSize="9.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              Hall Grip · {inputs.throttleRawPct}% bukaan
            </text>
            {/* Throttle voltage mini bar */}
            <rect x="40" y="318" width="134" height="8" rx="4" fill="#E2E8F0" />
            <rect
              x="40"
              y="318"
              width={Math.min(134, Math.max(4, (telemetry.throttleVoltageV / 5.5) * 134))}
              height="8"
              rx="4"
              fill={telemetry.faults.throttleError ? '#DC2626' : '#059669'}
            />
            <text x="40" y="339" fontSize="9" fill={telemetry.faults.throttleError ? '#DC2626' : '#334155'} fontFamily="IBM Plex Mono, monospace">
              {telemetry.faults.throttleError
                ? `ERROR: ${telemetry.throttleVoltageV.toFixed(2)}V`
                : `Out: ${telemetry.throttleVoltageV.toFixed(2)} V (0.85–4.30V)`}
            </text>
          </g>

          {/* 9. DC-DC CONVERTER (72V -> 12V) */}
          <g onClick={() => onSelect('dcdc')} className="cursor-pointer">
            <rect
              x="380"
              y="264"
              width="154"
              height="84"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('dcdc')}
              strokeWidth={nodeStrokeW('dcdc')}
            />
            <text x="392" y="284" fontSize="10.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              DC-DC Converter
            </text>
            <text x="392" y="298" fontSize="9" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
              Step-Down 72V → 12V (10A)
            </text>
            <line x1="392" y1="305" x2="522" y2="305" stroke="#E2E6EC" strokeWidth="1" />
            <text x="392" y="321" fontSize="10" fill={lvLive ? '#0284C7' : '#94A3B8'} fontFamily="IBM Plex Mono, monospace">
              Out: {telemetry.dcdcOutputV.toFixed(1)}V · {telemetry.dcdcOutputA.toFixed(2)}A
            </text>
            <text x="392" y="336" fontSize="9.5" fill="#475569" fontFamily="IBM Plex Mono, monospace">
              Beban: {telemetry.dcdcLoadW.toFixed(0)}W (In {telemetry.dcdcInputA.toFixed(2)}A)
            </text>
          </g>

          {/* 10. LOW VOLTAGE 12V SYSTEM */}
          <g onClick={() => onSelect('lowvoltage')} className="cursor-pointer">
            <rect
              x="602"
              y="264"
              width="302"
              height="100"
              rx="10"
              fill="#FFFFFF"
              stroke={nodeStroke('lowvoltage')}
              strokeWidth={nodeStrokeW('lowvoltage')}
            />
            <text x="616" y="284" fontSize="10.5" fontWeight="700" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
              Sistem Low Voltage 12V (Lampu, Sein, Klakson, USB)
            </text>
            {/* 5 visual load boxes */}
            {[
              { label: 'Headlight', state: lv.headlight === 'high' ? 'HIGH' : lv.headlight === 'low' ? 'LOW' : 'OFF', on: headlightOn, color: lv.headlight === 'high' ? '#F59E0B' : '#FEF08A', ink: '#854D0E' },
              { label: 'Rem Lamp', state: brakeLampOn ? 'ON' : 'OFF', on: brakeLampOn, color: '#FEE2E2', ink: '#991B1B' },
              { label: 'Sein L', state: leftTurnOn ? 'BLINK' : 'OFF', on: leftTurnOn, color: '#FFEDD5', ink: '#9A3412' },
              { label: 'Sein R', state: rightTurnOn ? 'BLINK' : 'OFF', on: rightTurnOn, color: '#FFEDD5', ink: '#9A3412' },
              { label: 'Klakson', state: hornOn ? 'BEEP' : 'OFF', on: hornOn, color: '#DBEAFE', ink: '#1E40AF' },
              { label: 'USB 5V', state: lvLive && lv.usbCharging ? 'ON' : 'OFF', on: lvLive && lv.usbCharging, color: '#DCFCE7', ink: '#166534' },
            ].map((item, i) => {
              const col = i % 3;
              const row = Math.floor(i / 3);
              const bx = 616 + col * 93;
              const by = 294 + row * 31;
              return (
                <g key={item.label}>
                  <rect
                    x={bx}
                    y={by}
                    width="86"
                    height="24"
                    rx="5"
                    fill={item.on ? item.color : '#F8FAFC'}
                    stroke={item.on ? item.ink : '#E2E6EC'}
                    strokeWidth="0.9"
                  />
                  <text
                    x={bx + 43}
                    y={by + 10.5}
                    fontSize="8.5"
                    fontWeight="600"
                    fill={item.on ? item.ink : '#64748B'}
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    textAnchor="middle"
                  >
                    {item.label}
                  </text>
                  <text
                    x={bx + 43}
                    y={by + 19.5}
                    fontSize="7.5"
                    fill={item.on ? item.ink : '#94A3B8'}
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                  >
                    {item.state}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Bottom Context Note Strip inside SVG */}
          <rect x="28" y="382" width="876" height="40" rx="8" fill="#F1F5F9" stroke="#E2E6EC" strokeWidth="1" />
          <text x="42" y="400" fontSize="9.5" fontWeight="600" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">
            Status Proteksi:
          </text>
          <text x="128" y="400" fontSize="9.5" fill={telemetry.faults.bmsCutoff || telemetry.faults.mcbTripped ? '#DC2626' : telemetry.faults.overcurrent ? '#D97706' : '#059669'} fontFamily="IBM Plex Mono, monospace">
            {telemetry.faults.mcbTripped
              ? `MCB ${inputs.mcbRatingA}A TRIP — Matikan lalu nyalakan ulang MCB untuk reset.`
              : telemetry.faults.bmsCutoff
              ? `${telemetry.faults.bmsTripReason ?? 'BMS Trip'} — Reset lewat MCB OFF → ON.`
              : telemetry.faults.overcurrent
              ? `PERINGATAN Arus > 70A! Timer BMS L1: ${telemetry.bmsOvercurrentTimerS.toFixed(1)}s / 5.0s`
              : telemetry.sideStandLock
              ? 'Standar samping turun (Secure Boot aktif) — angkat standar untuk jalan.'
              : telemetry.faults.throttleError
              ? `Throttle Error (${telemetry.throttleVoltageV.toFixed(2)}V di luar rentang ${votol.throttleLowProtectV}–${votol.throttleHighProtectV}V)`
              : telemetry.controllerReady
              ? `Sistem Normal · Batas Busbar Aktif: ${telemetry.busCurrentLimitActiveA.toFixed(0)}A · Gear: ${inputs.gear}`
              : 'Siapkan MCB ON dan Kunci Kontak ON untuk mengaktifkan controller.'}
          </text>
          <text x="42" y="414" fontSize="8.5" fill="#64748B" fontFamily="IBM Plex Mono, monospace">
            Energi terpakai: {telemetry.whConsumed.toFixed(1)} Wh · Regen kembali: {telemetry.whRegen.toFixed(1)} Wh · Jarak Trip: {telemetry.tripKm.toFixed(2)} km · Est. Sisa: {telemetry.estimatedRangeKm} km
          </text>
        </svg>
      </div>
    </div>
  );
}
