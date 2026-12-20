import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  OctagonAlert,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type { TelemetryState, VehicleInputs } from '../types/ev';

interface Props {
  inputs: VehicleInputs;
  telemetry: TelemetryState;
}

export function MidCluster({ inputs, telemetry }: Props) {
  const on = telemetry.controllerPowered;
  const lv = inputs.lowVoltage;
  const blink = telemetry.blinkPhaseOn;
  const leftOn = on && (lv.turnSignal === 'left' || lv.turnSignal === 'hazard') && blink;
  const rightOn = on && (lv.turnSignal === 'right' || lv.turnSignal === 'hazard') && blink;
  const hasFault =
    telemetry.faults.bmsCutoff ||
    telemetry.faults.mcbTripped ||
    telemetry.faults.throttleError ||
    telemetry.faults.undervoltage ||
    telemetry.faults.overvoltage ||
    telemetry.faults.overheating;

  const socBars = Math.round((telemetry.socPct / 100) * 10);
  const powerKw = Math.abs(telemetry.dcPowerW) / 1000;
  const gearDisplay = inputs.parkMode || telemetry.sideStandLock ? 'P' : inputs.gear;

  return (
    <div className="bg-[#0B1120] text-[#F1F5F9] rounded-xl p-5 border border-[#1E293B]">
      {/* Top indicator icon bar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
        <div className="flex items-center gap-3">
          <ArrowLeft
            className={`w-4 h-4 ${leftOn ? 'text-[#22C55E]' : 'text-[#334155]'}`}
            aria-label="Sein Kiri"
          />
          <Sun
            className={`w-4 h-4 ${
              on && lv.headlight === 'high'
                ? 'text-[#38BDF8]'
                : on && lv.headlight === 'low'
                ? 'text-[#FACC15]'
                : 'text-[#334155]'
            }`}
            aria-label="Headlight"
          />
          <ArrowRight
            className={`w-4 h-4 ${rightOn ? 'text-[#22C55E]' : 'text-[#334155]'}`}
            aria-label="Sein Kanan"
          />
        </div>

        <span className="text-[11px] font-mono text-[#94A3B8] tracking-wide">
          MID · {on ? (inputs.charging ? 'CHARGING' : telemetry.regenActive ? 'EBS REGEN' : 'READY') : 'KEY OFF'}
        </span>

        <div className="flex items-center gap-2.5">
          <BatteryCharging
            className={`w-4 h-4 ${
              on && (inputs.charging || telemetry.regenActive) ? 'text-[#10B981]' : 'text-[#334155]'
            }`}
            aria-label="Regen / Charge"
          />
          <AlertTriangle
            className={`w-4 h-4 ${on && hasFault ? 'text-[#EF4444]' : 'text-[#334155]'}`}
            aria-label="Fault Indicator"
          />
          <OctagonAlert
            className={`w-4 h-4 ${on && inputs.brakeActive ? 'text-[#F97316]' : 'text-[#334155]'}`}
            aria-label="Brake Active"
          />
        </div>
      </div>

      {/* Main Digital Speed & Gear readout */}
      <div className="flex items-end justify-between py-4">
        <div>
          <div className="text-[11px] font-mono text-[#64748B] mb-1">
            KECEPATAN
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-bold font-mono tabular-nums tracking-tight leading-none text-white">
              {on ? Math.abs(telemetry.speedKph).toFixed(0).padStart(2, '0') : '--'}
            </span>
            <span className="text-xs font-mono text-[#94A3B8]">km/h</span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px] font-mono text-[#64748B] mb-1">
            MODE
          </div>
          <div
            className={`text-4xl font-bold font-mono leading-none ${
              !on
                ? 'text-[#334155]'
                : gearDisplay === 'S'
                ? 'text-[#F59E0B]'
                : gearDisplay === 'R'
                ? 'text-[#38BDF8]'
                : gearDisplay === 'P'
                ? 'text-[#EF4444]'
                : 'text-[#10B981]'
            }`}
          >
            {on ? gearDisplay : '-'}
          </div>
          {on && inputs.gear === 'S' && (
            <div className="text-[10px] font-mono text-[#FBBF24] mt-1">
              {telemetry.sportLogoutRemainingS.toFixed(0)}s
            </div>
          )}
        </div>
      </div>

      {/* Battery SOC Segmented Bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
          <span className="text-[#94A3B8]">BATERAI 74V 24Ah</span>
          <span className="text-white tabular-nums">
            {on ? `${telemetry.socPct.toFixed(0)}% · ${telemetry.packVoltageV.toFixed(1)}V` : '--'}
          </span>
        </div>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }).map((_, idx) => {
            const filled = on && idx < socBars;
            const color =
              idx < 2 ? 'bg-[#EF4444]' : idx < 4 ? 'bg-[#F59E0B]' : 'bg-[#10B981]';
            return (
              <div
                key={idx}
                className={`h-2.5 rounded-[2px] ${filled ? color : 'bg-[#1E293B]'}`}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Telemetry Grid */}
      <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#1E293B] font-mono tabular-nums">
        <div>
          <div className="text-[10px] text-[#64748B]">ARUS</div>
          <div className={`text-sm font-semibold ${telemetry.batteryCurrentA < -0.5 ? 'text-[#10B981]' : telemetry.batteryCurrentA > 70 ? 'text-[#EF4444]' : 'text-white'}`}>
            {on ? `${telemetry.batteryCurrentA >= 0 ? '' : ''}${telemetry.batteryCurrentA.toFixed(1)}A` : '--'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#64748B]">DAYA</div>
          <div className="text-sm font-semibold text-white">
            {on ? `${powerKw.toFixed(2)}kW` : '--'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#64748B]">JARAK SISA</div>
          <div className="text-sm font-semibold text-white">
            {on ? `${telemetry.estimatedRangeKm} km` : '--'}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-[#1E293B] text-[10px] font-mono text-[#64748B] tabular-nums">
        <span>TRIP {telemetry.tripKm.toFixed(2)} km</span>
        <span>ODO {telemetry.odoKm.toFixed(1)} km</span>
        <span className="inline-flex items-center gap-1">
          <RotateCcw className="w-2.5 h-2.5" />
          {on ? `${Math.round(Math.abs(telemetry.motorRpm))} rpm` : '--'}
        </span>
      </div>
    </div>
  );
}
