import { useMemo } from 'react';
import type { GearMode, HistoryPoint, MotorSpec, TelemetryState, VotolParams } from '../types/ev';
import { computeDynoCurve } from '../utils/physics';

interface Props {
  motor: MotorSpec;
  votol: VotolParams;
  gear: GearMode;
  telemetry: TelemetryState;
  history: HistoryPoint[];
}

export function DynoCharts({ motor, votol, gear, telemetry, history }: Props) {
  const curve = useMemo(
    () => computeDynoCurve(motor, votol, gear, telemetry.packOcvV || 74),
    [motor, votol, gear, telemetry.packOcvV],
  );

  // Dyno chart dimensions
  const W = 440;
  const H = 190;
  const padL = 40;
  const padR = 42;
  const padT = 18;
  const padB = 30;
  const iw = W - padL - padR;
  const ih = H - padT - padB;

  const maxRpmAxis = Math.max(4600, curve[curve.length - 1]?.rpm || 4600);
  const maxTorqueAxis = Math.max(55, ...curve.map((d) => d.torqueNm)) * 1.1;
  const maxPowerAxis = Math.max(4500, ...curve.map((d) => d.powerW)) * 1.1;

  const xRpm = (r: number) => padL + (Math.max(0, Math.min(maxRpmAxis, r)) / maxRpmAxis) * iw;
  const yTrq = (t: number) => padT + ih - (Math.max(0, Math.min(maxTorqueAxis, t)) / maxTorqueAxis) * ih;
  const yPwr = (p: number) => padT + ih - (Math.max(0, Math.min(maxPowerAxis, p)) / maxPowerAxis) * ih;

  const torquePath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xRpm(pt.rpm).toFixed(1)} ${yTrq(pt.torqueNm).toFixed(1)}`)
    .join(' ');
  const powerPath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xRpm(pt.rpm).toFixed(1)} ${yPwr(pt.powerW).toFixed(1)}`)
    .join(' ');

  const liveRpm = Math.abs(telemetry.motorRpm);
  const liveTrq = Math.abs(telemetry.motorTorqueNm);
  const livePwr = Math.abs(telemetry.motorPowerW);

  // History Telemetry Chart
  const maxPoints = 60;
  const paddedHist = history.length > 0 ? history : [];
  const xHist = (idx: number) => padL + (idx / Math.max(1, maxPoints - 1)) * iw;
  const ySpeed = (v: number) => padT + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
  const yCurr = (a: number) => padT + ih - (Math.max(0, Math.min(110, a + 20)) / 110) * ih; // -20A..+90A

  const speedHistPath = paddedHist
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xHist(i).toFixed(1)} ${ySpeed(Math.abs(pt.speedKph)).toFixed(1)}`)
    .join(' ');
  const currHistPath = paddedHist
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xHist(i).toFixed(1)} ${yCurr(pt.batteryCurrentA).toFixed(1)}`)
    .join(' ');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* Chart 1: Torque & Power Dyno Curve */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Kurva Dyno Torsi &amp; Daya ({gear})
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Berubah langsung mengikuti setting Votol EM_V3
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-[#475569]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-[#2563EB] inline-block" /> Nm
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-[#D97706] inline-block" /> kW
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + ih * frac;
            return (
              <g key={frac}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E6EC" strokeWidth="1" />
                <text x={padL - 5} y={y + 3} fontSize="8.5" fill="#64748B" textAnchor="end" fontFamily="IBM Plex Mono, monospace">
                  {Math.round(maxTorqueAxis * (1 - frac))}
                </text>
                <text x={W - padR + 5} y={y + 3} fontSize="8.5" fill="#B45309" textAnchor="start" fontFamily="IBM Plex Mono, monospace">
                  {((maxPowerAxis * (1 - frac)) / 1000).toFixed(1)}
                </text>
              </g>
            );
          })}
          {[0, 1000, 2000, 3000, 4000].map((rpm) => (
            <text
              key={rpm}
              x={xRpm(rpm)}
              y={H - 10}
              fontSize="8.5"
              fill="#64748B"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
            >
              {rpm}
            </text>
          ))}
          {/* Base no-load RPM marker */}
          <line
            x1={xRpm(motor.noLoadRpm)}
            y1={padT}
            x2={xRpm(motor.noLoadRpm)}
            y2={padT + ih}
            stroke="#94A3B8"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text
            x={xRpm(motor.noLoadRpm)}
            y={padT + 9}
            fontSize="7.5"
            fill="#64748B"
            textAnchor="middle"
            fontFamily="IBM Plex Mono, monospace"
          >
            FW start
          </text>

          <path d={torquePath} fill="none" stroke="#2563EB" strokeWidth="2.2" />
          <path d={powerPath} fill="none" stroke="#D97706" strokeWidth="2.2" />

          {/* Live operating dots */}
          {telemetry.controllerReady && liveRpm > 5 && (
            <>
              <circle cx={xRpm(liveRpm)} cy={yTrq(liveTrq)} r="4.2" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx={xRpm(liveRpm)} cy={yPwr(livePwr)} r="4.2" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
            </>
          )}

          <text x={padL + iw / 2} y={H - 1} fontSize="8" fill="#64748B" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
            Putaran Motor (RPM)
          </text>
        </svg>
      </div>

      {/* Chart 2: Rolling Real-Time Telemetry */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Grafik Telemetri Real-Time
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Kecepatan (km/h) &amp; Arus Baterai (A) · garis putus = 70A batas BMS
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-[#475569]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-[#0F172A] inline-block" /> km/h
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-[#DC2626] inline-block" /> A
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + ih * frac;
            return (
              <g key={frac}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E6EC" strokeWidth="1" />
                <text x={padL - 5} y={y + 3} fontSize="8.5" fill="#475569" textAnchor="end" fontFamily="IBM Plex Mono, monospace">
                  {Math.round(100 * (1 - frac))}
                </text>
                <text x={W - padR + 5} y={y + 3} fontSize="8.5" fill="#DC2626" textAnchor="start" fontFamily="IBM Plex Mono, monospace">
                  {Math.round(90 - 110 * frac)}A
                </text>
              </g>
            );
          })}
          {/* BMS 70A Limit Reference Line */}
          <line
            x1={padL}
            y1={yCurr(70)}
            x2={W - padR}
            y2={yCurr(70)}
            stroke="#DC2626"
            strokeWidth="1"
            strokeDasharray="4 3"
            opacity="0.7"
          />
          <text x={padL + 6} y={yCurr(70) - 3} fontSize="7.5" fill="#DC2626" fontFamily="IBM Plex Mono, monospace">
            BMS 70A Cut-off
          </text>
          {/* 0A line */}
          <line
            x1={padL}
            y1={yCurr(0)}
            x2={W - padR}
            y2={yCurr(0)}
            stroke="#94A3B8"
            strokeWidth="1"
            strokeDasharray="2 3"
          />

          {speedHistPath && <path d={speedHistPath} fill="none" stroke="#0F172A" strokeWidth="2.1" />}
          {currHistPath && <path d={currHistPath} fill="none" stroke="#DC2626" strokeWidth="2" />}

          <text x={padL + iw / 2} y={H - 1} fontSize="8" fill="#64748B" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
            Jendela Waktu (30 detik terakhir)
          </text>
        </svg>
      </div>
    </div>
  );
}
