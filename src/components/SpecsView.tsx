import {
  CHOGORI_M25_PINOUT,
  EM_100_2_GTS_SPEC,
  MOTOR_SPECS,
  PHYLION_7224B_SPEC,
} from '../data/specs';

export function SpecsView() {
  const qs = MOTOR_SPECS.qs2000;
  const azn = MOTOR_SPECS.azn2000;

  return (
    <div className="space-y-6">
      {/* Engineering Compatibility Audit */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6EC]">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Audit Kompatibilitas Sistem
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Perbandingan batas aman dari datasheet baterai Phylion 7224B, controller Votol EM-100-2-GTS, dan motor BLDC 2000W
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E6EC] text-[#475569]">
                <th className="py-3 px-4 font-semibold">Parameter</th>
                <th className="py-3 px-4 font-semibold">Phylion 7224B</th>
                <th className="py-3 px-4 font-semibold">Votol EM-100-2-GTS</th>
                <th className="py-3 px-4 font-semibold">QS 2000W 120 70H</th>
                <th className="py-3 px-4 font-semibold">Rekomendasi Setting EM_V3</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">Tegangan Sistem</td>
                <td className="py-3 px-4">74V nom (54–84V)</td>
                <td className="py-3 px-4">72V nom</td>
                <td className="py-3 px-4">72V DC</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">Set 72V · OVP 87V · UVP 64V</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">Arus Kontinyu</td>
                <td className="py-3 px-4 text-[#D97706] font-semibold">50A maks</td>
                <td className="py-3 px-4">85A rated</td>
                <td className="py-3 px-4">35A (52A peak/note)</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">Busbar ≤ 50A (jangan 85A!)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">Arus Puncak / Trip</td>
                <td className="py-3 px-4 text-[#DC2626] font-semibold">70±5A (5s) / 80A (2s)</td>
                <td className="py-3 px-4">150A peak</td>
                <td className="py-3 px-4">60A (72V)</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">Sport Current ≤ 65A</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">Arus Fase Puncak</td>
                <td className="py-3 px-4">—</td>
                <td className="py-3 px-4">≤ 9960 (skala)</td>
                <td className="py-3 px-4">250A saran</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">Phase ≈ 2500 (≈250A)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">Pole Pairs &amp; Hall</td>
                <td className="py-3 px-4">—</td>
                <td className="py-3 px-4">Programmable</td>
                <td className="py-3 px-4">5 pairs · 120°</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">QS=5 · AZN=10 · Shift -120°</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-sans font-medium text-[#0F172A]">EBS Regen</td>
                <td className="py-3 px-4">Cas maks 24A (1C)</td>
                <td className="py-3 px-4">0–70%</td>
                <td className="py-3 px-4">—</td>
                <td className="py-3 px-4 text-[#059669] font-sans font-medium">Set ≤ 28–30% (aman BMS)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3 Hardware Spec Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SpecCard
          title="1. Phylion 7224B Battery"
          subtitle="Sumber: M25 PHYLION 7224B-Battery pack spec"
          items={[
            ['Konfigurasi', PHYLION_7224B_SPEC.configuration],
            ['Kapasitas / Energi', '24 Ah (~1.78 kWh)'],
            ['Tegangan Nominal', '74.0 V (54–84 V)'],
            ['Resistansi Internal', '≤ 120 mΩ'],
            ['Discharge Kontinyu', '50 A (60A < 5 menit)'],
            ['Proteksi OCP L1', '70±5 A (delay 5s)'],
            ['Proteksi OCP L2', '80 A (delay 2000ms)'],
            ['Short Circuit', '160 A (500 µs)'],
            ['Berat / Dimensi', '13.6 kg · 184×165×300 mm'],
            ['Konektor', PHYLION_7224B_SPEC.connector],
          ]}
        />
        <SpecCard
          title="2. Votol EM-100-2-GTS"
          subtitle="Sumber: WhatsApp Image 2026-12-15 at 15.07.58"
          items={[
            ['Model', EM_100_2_GTS_SPEC.model],
            ['Varian Pendingin', EM_100_2_GTS_SPEC.variants],
            ['Kecepatan Maks', EM_100_2_GTS_SPEC.maxSpeedKph],
            ['Rated Power', `${EM_100_2_GTS_SPEC.ratedPowerW} W`],
            ['Bus Current', `${EM_100_2_GTS_SPEC.ratedBusCurrentA}A / ${EM_100_2_GTS_SPEC.peakBusCurrentA}A`],
            ['Adaptive Motor', `≤ ${EM_100_2_GTS_SPEC.adaptiveMotorW} W`],
            ['Baudrate Serial', '115200 bps (USB-TTL / CAN)'],
            ['Software Setting', 'EM_V3-EMsport-SIA-1'],
            ['Output Speedo', 'One-Lin (PB9=11) / Hall (13)'],
            ['Input Pre-charge', 'E-Lock + Kapasitor ≤ 3000µF'],
          ]}
        />
        <SpecCard
          title="3. Motor BLDC 2000W"
          subtitle="QS 120 70H (utama) & AZN Mid Drive (alternatif)"
          items={[
            ['QS 120 70H Tipe', 'Inner Rotor Mid Drive'],
            ['QS Rated / RPM', `2000W · ${qs.noLoadRpm}/${qs.fluxWeakeningMaxRpm} rpm`],
            ['QS Torsi Roda', '187.9 N·m (rasio 1:4.7)'],
            ['QS Pole / Eff', `${qs.polePairs} pairs · ${qs.maxEfficiencyPct}%`],
            ['QS Berat / IP', `${qs.weightKg} kg · ${qs.waterproof}`],
            ['AZN Rated / RPM', `2000W · ${azn.noLoadRpm}/${azn.fluxWeakeningMaxRpm} rpm`],
            ['AZN Torsi Shaft', `≥ ${azn.maxShaftTorqueNm} N·m`],
            ['AZN Pole / Eff', `${azn.polePairs} pairs · ≥${azn.maxEfficiencyPct}%`],
            ['AZN Berat / IP', `${azn.weightKg} kg · ${azn.waterproof}`],
            ['Sudut Hall', '120° (U:Kuning V:Biru W:Hijau)'],
          ]}
        />
      </div>

      {/* CHOGORI M25 Pinout & Original Reference Images */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
            Pinout Konektor Baterai CHOGORI M25 (8-Pin)
          </h3>
          <div className="divide-y divide-[#F1F5F9] text-xs">
            {CHOGORI_M25_PINOUT.map((p) => (
              <div key={p.pin} className="py-2 flex items-center justify-between gap-4">
                <span className="font-mono font-semibold text-[#0F172A] w-24 shrink-0">
                  Pin {p.pin} · {p.name}
                </span>
                <span className="text-[#475569] text-right">{p.desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Lampiran Gambar Referensi Asli
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-[#E2E6EC] rounded-lg overflow-hidden bg-[#F8FAFC]">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_15.07.58_73c927ad.jpeg"
                alt="Spesifikasi Votol EM-100-2-GTS"
                className="w-full h-44 object-contain bg-white"
                referrerPolicy="no-referrer"
              />
              <div className="p-2 text-[10px] font-mono text-[#475569] border-t border-[#E2E6EC] truncate">
                Votol EM-100-2-GTS
              </div>
            </div>
            <div className="border border-[#E2E6EC] rounded-lg overflow-hidden bg-[#F8FAFC]">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-16_at_06.28.02_e0a2d2df.jpeg"
                alt="Spesifikasi QS Motor 2000W 120 70H"
                className="w-full h-44 object-contain bg-white"
                referrerPolicy="no-referrer"
              />
              <div className="p-2 text-[10px] font-mono text-[#475569] border-t border-[#E2E6EC] truncate">
                QS Motor 2000W 120 70H
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpecCard({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: Array<[string, string]>;
}) {
  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-3">
      <div className="pb-2 border-b border-[#F1F5F9]">
        <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
        <p className="text-[11px] text-[#64748B]">{subtitle}</p>
      </div>
      <div className="space-y-1.5 text-xs">
        {items.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-3">
            <span className="text-[#64748B]">{k}</span>
            <span className="font-mono font-medium text-[#0F172A] text-right tabular-nums">
              {v}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
