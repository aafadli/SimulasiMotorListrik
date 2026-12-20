import {
  ArrowLeft,
  ArrowRight,
  OctagonAlert,
  ShieldAlert,
  Sun,
  Usb,
  Volume2,
} from 'lucide-react';
import type {
  GearMode,
  HeadlightMode,
  TelemetryState,
  TurnSignalMode,
  VehicleInputs,
  VotolParams,
} from '../types/ev';
import { startHornSound, stopHornSound } from '../utils/sound';

interface Props {
  inputs: VehicleInputs;
  telemetry: TelemetryState;
  votol: VotolParams;
  onChange: (patch: Partial<VehicleInputs>) => void;
  onLowVoltageChange: (patch: Partial<VehicleInputs['lowVoltage']>) => void;
}

const GEARS: Array<{ id: GearMode; label: string; sub: string }> = [
  { id: 'L', label: 'Low', sub: 'Hemat' },
  { id: 'M', label: 'Mid', sub: 'Harian' },
  { id: 'H', label: 'High', sub: 'Cepat' },
  { id: 'S', label: 'Sport', sub: 'Boost' },
  { id: 'R', label: 'Rev', sub: 'Mundur' },
];

export function CockpitControls({
  inputs,
  telemetry,
  votol,
  onChange,
  onLowVoltageChange,
}: Props) {
  const lv = inputs.lowVoltage;

  const setHorn = (pressed: boolean) => {
    onLowVoltageChange({ hornPressed: pressed });
    if (pressed && telemetry.dcdcActive) {
      startHornSound();
    } else {
      stopHornSound();
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Electric Throttle & Handlebar Drive Controls */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Electric Throttle &amp; Mode Kecepatan
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#475569]">
            {telemetry.throttleVoltageV.toFixed(2)} V
          </span>
        </div>

        {/* Throttle slider */}
        <div>
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Bukaan Gas (Hall Grip)</span>
            <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {inputs.throttleRawPct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={inputs.throttleRawPct}
            onChange={(e) =>
              onChange({ throttleRawPct: Number(e.target.value), throttleFaultMode: 'none' })
            }
            className="w-full ev-slider ev-slider-accent"
            aria-label="Electric Throttle Persentase"
          />
          <div className="flex items-center justify-between gap-2 mt-2">
            <button
              type="button"
              onClick={() => onChange({ throttleRawPct: 0, throttleFaultMode: 'none' })}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] transition-colors whitespace-nowrap"
            >
              Tutup (0%)
            </button>
            <button
              type="button"
              onClick={() => onChange({ throttleRawPct: 50, throttleFaultMode: 'none' })}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] transition-colors whitespace-nowrap"
            >
              Half (50%)
            </button>
            <button
              type="button"
              onClick={() => onChange({ throttleRawPct: 100, throttleFaultMode: 'none' })}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] transition-colors whitespace-nowrap"
            >
              Full Gas
            </button>
          </div>
          {/* Fault simulation buttons */}
          <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-[#F1F5F9]">
            <span className="text-[10px] text-[#64748B]">Uji Fault:</span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['none', 'Normal'],
                  ['short_low', 'Short Low'],
                  ['short_high', 'High Err'],
                ] as const
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChange({ throttleFaultMode: mode })}
                  className={`px-2 py-0.5 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                    inputs.throttleFaultMode === mode
                      ? mode === 'none'
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#DC2626] text-white'
                      : 'bg-[#F8FAFC] border border-[#E2E6EC] text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Speed Mode Segmented Selector: Low / Mid / High / Sport / Rev */}
        <div>
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-1.5">
            <span>Mode Speed ({votol.threeSpeedType === 'switch' ? 'Switch 3-speed' : 'Button 3-speed'})</span>
            <span className="font-mono text-[11px] text-[#475569]">
              Batas {telemetry.busCurrentLimitActiveA.toFixed(0)}A
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            {GEARS.map((g) => {
              const active = inputs.gear === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onChange({ gear: g.id })}
                  className={`py-2 px-1 rounded-md text-center transition-colors ${
                    active
                      ? g.id === 'S'
                        ? 'bg-[#D97706] text-white shadow-xs'
                        : g.id === 'R'
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/60'
                  }`}
                >
                  <div className="text-xs font-semibold leading-none">{g.label}</div>
                  <div className={`text-[9px] mt-0.5 ${active ? 'text-white/80' : 'text-[#64748B]'}`}>
                    {g.id === 'L'
                      ? `${votol.lowSpeedLowPct}%`
                      : g.id === 'M'
                      ? `${votol.midSpeedLowPct}%`
                      : g.id === 'H'
                      ? `${votol.highSpeedLowPct}%`
                      : g.id === 'S'
                      ? `${votol.sportCurrentLimitA}A`
                      : `${votol.reverseSpeedLimitPct}%`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Brake / EBS Regen, Side Stand, Park */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onChange({ brakeActive: !inputs.brakeActive })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              inputs.brakeActive
                ? 'bg-[#DC2626] border-[#DC2626] text-white'
                : 'bg-white border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <OctagonAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Rem / EBS</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ sideStandDown: !inputs.sideStandDown })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              inputs.sideStandDown
                ? 'bg-[#D97706] border-[#D97706] text-white'
                : 'bg-white border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Standar</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ parkMode: !inputs.parkMode })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              inputs.parkMode
                ? 'bg-[#0F172A] border-[#0F172A] text-white'
                : 'bg-white border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <span>Park (P)</span>
          </button>
        </div>
      </div>

      {/* 2. Low Voltage 12V System Panel */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Low Voltage 12V (DC-DC)
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#0284C7]">
            {telemetry.dcdcLoadW.toFixed(0)}W · {telemetry.dcdcOutputA.toFixed(2)}A
          </span>
        </div>

        {/* Headlight selector */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#475569] inline-flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-[#64748B]" /> Lampu Utama
          </span>
          <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
            {(
              [
                ['off', 'Off'],
                ['low', 'Dekat'],
                ['high', 'Jauh'],
              ] as Array<[HeadlightMode, string]>
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onLowVoltageChange({ headlight: m })}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  lv.headlight === m
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Turn Signal selector */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#475569]">Lampu Sein</span>
          <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
            {(
              [
                ['off', 'Off'],
                ['left', 'Kiri'],
                ['right', 'Kanan'],
                ['hazard', 'Hazard'],
              ] as Array<[TurnSignalMode, string]>
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onLowVoltageChange({ turnSignal: m })}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
                  lv.turnSignal === m
                    ? m === 'off'
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#D97706] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {m === 'left' && <ArrowLeft className="w-3 h-3" />}
                <span>{lbl}</span>
                {m === 'right' && <ArrowRight className="w-3 h-3" />}
              </button>
            ))}
          </div>
        </div>

        {/* Horn & USB */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onMouseDown={() => setHorn(true)}
            onMouseUp={() => setHorn(false)}
            onMouseLeave={() => setHorn(false)}
            onTouchStart={() => setHorn(true)}
            onTouchEnd={() => setHorn(false)}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border select-none transition-colors whitespace-nowrap ${
              lv.hornPressed
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-white border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Tahan Klakson</span>
          </button>
          <button
            type="button"
            onClick={() => onLowVoltageChange({ usbCharging: !lv.usbCharging })}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              lv.usbCharging
                ? 'bg-[#059669] border-[#059669] text-white'
                : 'bg-white border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span>USB 5V (10W)</span>
          </button>
        </div>
      </div>

      {/* 3. Transmission & Road Load Panel */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#0F172A]">
          Transmisi &amp; Beban Jalan
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#64748B]">Rasio Reduksi</span>
              <span className="font-mono font-semibold tabular-nums">1:{inputs.reductionRatio.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={2.5}
              max={7.0}
              step={0.1}
              value={inputs.reductionRatio}
              onChange={(e) => onChange({ reductionRatio: Number(e.target.value) })}
              className="w-full ev-slider"
              aria-label="Rasio Reduksi"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#64748B]">Ukuran Velg</span>
              <span className="font-mono font-semibold tabular-nums">{inputs.wheelInches}&quot;</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {([10, 12, 14, 17] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChange({ wheelInches: sz })}
                  className={`py-1 text-[10px] font-mono rounded transition-colors ${
                    inputs.wheelInches === sz
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {sz}&quot;
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#64748B]">Tanjakan</span>
              <span className="font-mono font-semibold tabular-nums">
                {Math.round((Math.atan(inputs.roadGradePct / 100) * 180) / Math.PI)}°
              </span>
            </div>
            <input
              type="range"
              min={-10}
              max={20}
              step={1}
              value={Math.round((Math.atan(inputs.roadGradePct / 100) * 180) / Math.PI)}
              onChange={(e) => {
                const deg = Number(e.target.value);
                onChange({ roadGradePct: Math.tan((deg * Math.PI) / 180) * 100 });
              }}
              className="w-full ev-slider"
              aria-label="Kemiringan Tanjakan (Derajat)"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#64748B]">Bobot Total</span>
              <span className="font-mono font-semibold tabular-nums">{inputs.totalMassKg} kg</span>
            </div>
            <input
              type="range"
              min={95}
              max={260}
              step={5}
              value={inputs.totalMassKg}
              onChange={(e) => onChange({ totalMassKg: Number(e.target.value) })}
              className="w-full ev-slider"
              aria-label="Bobot Total Motor dan Pengendara"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
