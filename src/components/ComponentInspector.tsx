import { PHYLION_7224B_SPEC } from '../data/specs';
import type {
  MotorSpec,
  SelectedComponentId,
  TelemetryState,
  VehicleInputs,
  VotolParams,
} from '../types/ev';

interface Props {
  selected: SelectedComponentId;
  inputs: VehicleInputs;
  telemetry: TelemetryState;
  motor: MotorSpec;
  votol: VotolParams;
  onChange: (patch: Partial<VehicleInputs>) => void;
}

export function ComponentInspector({
  selected,
  inputs,
  telemetry,
  motor,
  votol,
  onChange,
}: Props) {
  const details: Record<
    SelectedComponentId,
    { title: string; subtitle: string; rows: Array<{ k: string; v: string }> }
  > = {
    battery: {
      title: 'Baterai Phylion 7224B (20S1P)',
      subtitle: 'CHOGORI M25 · Smart BMS CAN · Internal R ≤ 120 mΩ',
      rows: [
        { k: 'Tegangan OCV / Beban', v: `${telemetry.packOcvV.toFixed(1)} V / ${telemetry.packVoltageV.toFixed(1)} V` },
        { k: 'Arus Pack', v: `${telemetry.batteryCurrentA.toFixed(1)} A` },
        { k: 'Suhu / SOC', v: `${telemetry.batteryTempC.toFixed(1)} °C · ${telemetry.socPct.toFixed(1)}%` },
        { k: 'Batas BMS L1 / L2', v: `${PHYLION_7224B_SPEC.bmsLevel1OvercurrentA}A (5s) / ${PHYLION_7224B_SPEC.bmsLevel2OvercurrentA}A (2s)` },
      ],
    },
    mcb: {
      title: `MCB DC Breaker (${inputs.mcbRatingA}A)`,
      subtitle: 'Pengaman arus utama antara Baterai P+ dan Controller B+',
      rows: [
        { k: 'Status Kontak', v: telemetry.faults.mcbTripped ? 'TRIPPED (Reset MCB OFF → ON)' : inputs.mcbOn ? 'ON (Tertutup)' : 'OFF (Terbuka)' },
        { k: 'Arus Melewati MCB', v: `${Math.abs(telemetry.batteryCurrentA).toFixed(1)} A` },
        { k: 'Batas Trip Thermal', v: `>${Math.round(inputs.mcbRatingA * 1.35)} A (sustained)` },
        { k: 'Pre-Discharge', v: `${Math.round(telemetry.preDischargeProgress * 100)}% (maks 1A / 1.0s)` },
      ],
    },
    ignition: {
      title: 'Kunci Kontak (Electric Door Lock)',
      subtitle: 'Mengaktifkan jalur E-Lock controller Votol & wake-up DC-DC 12V',
      rows: [
        { k: 'Status Kunci', v: inputs.ignitionOn ? 'ON (E-Lock Bertegangan)' : 'OFF (Sleep 30 µA)' },
        { k: 'Status Controller', v: telemetry.controllerReady ? 'Ready' : telemetry.controllerPowered ? 'Pre-Charging' : 'Offline' },
        { k: 'Status DC-DC', v: telemetry.dcdcActive ? 'Aktif (12.6V Out)' : 'Mati' },
        { k: 'Secure Boot', v: votol.secureBoot ? 'Aktif (Cek Standar)' : 'Nonaktif' },
      ],
    },
    controller: {
      title: 'Controller Votol EM-100-2-GTS',
      subtitle: `Profil ${votol.model} · Rating 85A kontinyu / 150A puncak`,
      rows: [
        { k: 'Busbar / Sport Limit', v: `${votol.busbarCurrentA} A / ${votol.sportCurrentLimitA} A` },
        { k: 'UVP / Soft UVP / OVP', v: `${votol.undervoltageV}V / ${votol.softUndervoltageV}V / ${votol.overvoltageV}V` },
        { k: 'Arus Fase / Suhu MOS', v: `${telemetry.phaseCurrentA.toFixed(0)} A pk · ${telemetry.controllerTempC.toFixed(1)} °C` },
        { k: 'Hex Fault Code', v: `0x${telemetry.faultCodeHex}` },
      ],
    },
    motor: {
      title: motor.name,
      subtitle: `${motor.type} · ${motor.polePairs} pole pairs · ${motor.hallAngleDeg}° Hall`,
      rows: [
        { k: 'Putaran / Torsi Shaft', v: `${Math.round(telemetry.motorRpm)} RPM · ${telemetry.motorTorqueNm.toFixed(1)} N·m` },
        { k: 'Daya Mekanik / Eff', v: `${Math.round(telemetry.motorPowerW)} W · ${telemetry.motorEfficiencyPct.toFixed(1)}%` },
        { k: 'Suhu / Batas Maks', v: `${telemetry.motorTempC.toFixed(1)} °C / ${motor.maxTempC} °C` },
        { k: 'Hall A / B / C', v: `${telemetry.hallState.join(' · ')}` },
      ],
    },
    transmission: {
      title: `Transmisi & Roda ${inputs.wheelInches}"`,
      subtitle: 'Reduksi belt/rantai dari mid-drive ke poros roda belakang',
      rows: [
        { k: 'Rasio Reduksi', v: `1 : ${inputs.reductionRatio.toFixed(1)}` },
        { k: 'Putaran Roda', v: `${Math.round(telemetry.wheelRpm)} RPM` },
        { k: 'Torsi Roda', v: `${telemetry.wheelTorqueNm.toFixed(1)} N·m` },
        { k: 'Kecepatan Linear', v: `${Math.abs(telemetry.speedKph).toFixed(1)} km/h` },
      ],
    },
    dcdc: {
      title: 'DC-DC Step-Down Converter (72V → 12V)',
      subtitle: 'Penurun tegangan terisolasi untuk sistem kelistrikan bodi 12V',
      rows: [
        { k: 'Input HV / Arus', v: `${telemetry.dcdcActive ? telemetry.packVoltageV.toFixed(1) : '0.0'} V · ${telemetry.dcdcInputA.toFixed(2)} A` },
        { k: 'Output LV / Arus', v: `${telemetry.dcdcOutputV.toFixed(1)} V · ${telemetry.dcdcOutputA.toFixed(2)} A` },
        { k: 'Total Beban 12V', v: `${telemetry.dcdcLoadW.toFixed(1)} W (maks 120 W)` },
        { k: 'Efisiensi Model', v: '88%' },
      ],
    },
    mid: {
      title: 'MID (Multi-Information Display)',
      subtitle: `Protokol ${votol.speedoOutput === 'one-lin' ? 'One-Lin / SIF (PB9=11)' : 'Hall Speedo (PB9=13)'}`,
      rows: [
        { k: 'Kecepatan / Mode', v: `${Math.abs(telemetry.speedKph).toFixed(1)} km/h · ${inputs.gear}` },
        { k: 'Trip / ODO', v: `${telemetry.tripKm.toFixed(2)} km / ${telemetry.odoKm.toFixed(1)} km` },
        { k: 'Energi Terpakai', v: `${telemetry.whConsumed.toFixed(1)} Wh` },
        { k: 'Energi Regen', v: `${telemetry.whRegen.toFixed(1)} Wh` },
      ],
    },
    throttle: {
      title: 'Electric Throttle (Hall Sensor Grip)',
      subtitle: `Start ${votol.throttleStartV.toFixed(2)}V · End ${votol.throttleEndV.toFixed(2)}V`,
      rows: [
        { k: 'Posisi Bukaan', v: `${inputs.throttleRawPct}%` },
        { k: 'Tegangan Sinyal', v: `${telemetry.throttleVoltageV.toFixed(2)} V` },
        { k: 'Low / High Protect', v: `${votol.throttleLowProtectV.toFixed(2)}V / ${votol.throttleHighProtectV.toFixed(2)}V` },
        { k: 'Status Error', v: telemetry.faults.throttleError ? 'FAULT AKTIF' : 'Normal' },
      ],
    },
    lowvoltage: {
      title: 'Sistem Kelistrikan Low Voltage 12V',
      subtitle: 'Lampu depan, lampu rem, sein/hazard, klakson, dan charger USB',
      rows: [
        { k: 'Headlight', v: inputs.lowVoltage.headlight.toUpperCase() },
        { k: 'Sein / Hazard', v: inputs.lowVoltage.turnSignal.toUpperCase() },
        { k: 'Lampu Rem / USB', v: `${inputs.brakeActive ? 'ON' : 'OFF'} / ${inputs.lowVoltage.usbCharging ? 'ON' : 'OFF'}` },
        { k: 'Total Daya', v: `${telemetry.dcdcLoadW.toFixed(0)} W` },
      ],
    },
  };

  const info = details[selected];

  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">{info.title}</h3>
          <p className="text-xs text-[#64748B]">{info.subtitle}</p>
        </div>
        {selected === 'mcb' && (
          <div className="flex items-center gap-1">
            {([63, 80, 100] as const).map((rating) => (
              <button
                key={rating}
                type="button"
                onClick={() => onChange({ mcbRatingA: rating })}
                className={`px-2 py-0.5 text-[10px] font-mono rounded transition-colors ${
                  inputs.mcbRatingA === rating
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {rating}A
              </button>
            ))}
          </div>
        )}
        {selected === 'battery' && (
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="text-[#64748B]">Arus Cas:</span>
            <select
              value={inputs.chargeCurrentA}
              onChange={(e) => onChange({ chargeCurrentA: Number(e.target.value) })}
              className="border border-[#E2E6EC] rounded px-1.5 py-0.5 text-[11px] bg-white"
            >
              <option value={4.8}>4.8A (0.2C)</option>
              <option value={10}>10A</option>
              <option value={24}>24A (1.0C)</option>
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
        {info.rows.map((r) => (
          <div key={r.k}>
            <div className="text-[11px] text-[#64748B]">{r.k}</div>
            <div className="text-xs font-mono font-semibold text-[#0F172A] tabular-nums mt-0.5">
              {r.v}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
