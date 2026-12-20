import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Cable,
  Play,
  Send,
  Trash2,
  Unplug,
} from 'lucide-react';
import type { GearMode, SerialLogEntry, TelemetryState, VotolParams } from '../types/ev';
import {
  buildVotolParamAckFrame,
  buildVotolTelemetryRequestFrame,
  buildVotolTelemetryResponseFrame,
  bytesToHex,
  handleIncomingVotolFrame,
  hexToBytes,
  getWebSerialUnsupportedInfo,
  makeLogEntry,
} from '../utils/votolProtocol';

interface SerialPortLike {
  open: (options: { baudRate: number; dataBits?: number; stopBits?: number; parity?: string }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface Props {
  telemetry: TelemetryState;
  votol: VotolParams;
  gear: GearMode;
  onApplyVotolPatch: (patch: Partial<VotolParams>) => void;
}

export function SerialBridgeView({
  telemetry,
  votol,
  gear,
  onApplyVotolPatch,
}: Props) {
  const [baudRate, setBaudRate] = useState<115200 | 9600 | 57600>(115200);
  const [connected, setConnected] = useState(false);
  const [autoRespond, setAutoRespond] = useState(true);
  const [streamTelemetry, setStreamTelemetry] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('Siap dihubungkan ke port COM / virtual COM.');
  const [logs, setLogs] = useState<SerialLogEntry[]>([
    makeLogEntry(
      1,
      'SYS',
      'C9 14 02 53 48 4F 57 ... 0D',
      'Bridge protokol Votol EM_V3 (24-byte XOR checksum) siap digunakan.',
    ),
  ]);
  const [successCount, setSuccessCount] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  const [customHex, setCustomHex] = useState(bytesToHex(buildVotolTelemetryRequestFrame()));

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const logIdRef = useRef(2);
  const latestRef = useRef({ telemetry, votol, gear, autoRespond });
  latestRef.current = { telemetry, votol, gear, autoRespond };

  const webSerialInfo = getWebSerialUnsupportedInfo();
  const webSerialOk = webSerialInfo.supported;

  const pushLog = (
    direction: SerialLogEntry['direction'],
    hex: string,
    summary: string,
    checksumOk?: boolean,
  ) => {
    const entry = makeLogEntry(logIdRef.current++, direction, hex, summary, checksumOk);
    setLogs((prev) => [entry, ...prev].slice(0, 60));
  };

  const writeBytesToPort = async (data: Uint8Array, summary: string) => {
    const port = portRef.current;
    if (!port?.writable) {
      pushLog('TX', bytesToHex(data), `${summary} (mode simulasi lokal — port belum terbuka)`);
      return;
    }
    const writer = port.writable.getWriter();
    try {
      await writer.write(data);
      pushLog('TX', bytesToHex(data), summary, true);
      setSuccessCount((c) => c + 1);
    } catch (err) {
      setErrorCount((c) => c + 1);
      pushLog('SYS', '--', `Gagal kirim: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      writer.releaseLock();
    }
  };

  const connectSerial = async () => {
    if (!webSerialOk) {
      setStatusMsg(webSerialInfo.title);
      return;
    }
    try {
      const serial = (navigator as unknown as { serial: { requestPort: () => Promise<SerialPortLike> } }).serial;
      const port = await serial.requestPort();
      await port.open({ baudRate, dataBits: 8, stopBits: 1, parity: 'none' });
      portRef.current = port;
      setConnected(true);
      setStatusMsg(`Terhubung pada ${baudRate} bps (8N1). Menunggu frame dari EM_V3...`);
      pushLog('SYS', '--', `Port Serial dibuka pada ${baudRate} bps (8N1).`);

      // Read loop with 24-byte Votol frame assembly
      const rxBuffer: number[] = [];
      const reader = port.readable?.getReader();
      if (!reader) return;
      readerRef.current = reader;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        for (const b of value) {
          rxBuffer.push(b);
          // Process 24-byte frame when end marker 0x0D arrives or buffer hits 24
          if (rxBuffer.length >= 24 && (rxBuffer[23] === 0x0d || b === 0x0d)) {
            const slice = new Uint8Array(rxBuffer.splice(0, 24));
            const cur = latestRef.current;
            const res = handleIncomingVotolFrame(slice, cur.telemetry, cur.votol, cur.gear);
            pushLog('RX', bytesToHex(slice), res.summary, res.checksumOk);
            if (res.checksumOk) setSuccessCount((c) => c + 1);
            else setErrorCount((c) => c + 1);
            if (res.updatedParams) onApplyVotolPatch(res.updatedParams);
            if (cur.autoRespond && res.response) {
              await writeBytesToPort(res.response, 'Auto-reply ke EM_V3');
            }
          }
        }
        if (rxBuffer.length > 64) {
          rxBuffer.splice(0, rxBuffer.length - 24);
        }
      }
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'NotFoundError') {
        setStatusMsg('Pemilihan port COM dibatalkan.');
      } else if (e?.name === 'SecurityError') {
        setStatusMsg(
          'Akses Web Serial diblokir oleh kebijakan browser/iframe. Buka halaman ini langsung di tab baru Chrome atau Edge.',
        );
      } else {
        setStatusMsg(`Koneksi gagal: ${e?.message ?? String(err)}`);
      }
      setConnected(false);
    }
  };

  const disconnectSerial = async () => {
    setStreamTelemetry(false);
    try {
      await readerRef.current?.cancel();
      readerRef.current = null;
      await portRef.current?.close();
      portRef.current = null;
    } catch {
      // ignore close errors
    }
    setConnected(false);
    setStatusMsg('Port Serial diputus.');
    pushLog('SYS', '--', 'Port Serial ditutup.');
  };

  // Optional periodic live telemetry broadcast (every 500ms)
  useEffect(() => {
    if (!connected || !streamTelemetry) return;
    const id = setInterval(() => {
      const cur = latestRef.current;
      const frame = buildVotolTelemetryResponseFrame(cur.telemetry, cur.gear);
      writeBytesToPort(
        frame,
        `Stream: ${cur.telemetry.packVoltageV.toFixed(1)}V · ${cur.telemetry.batteryCurrentA.toFixed(1)}A · ${Math.round(cur.telemetry.motorRpm)} RPM`,
      );
    }, 500);
    return () => clearInterval(id);
  }, [connected, streamTelemetry]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      readerRef.current?.cancel().catch(() => {});
      portRef.current?.close().catch(() => {});
    };
  }, []);

  const testProtocolLoopback = () => {
    const req = hexToBytes(customHex);
    if (!req) {
      pushLog('SYS', '--', 'Format HEX tidak valid (pastikan jumlah digit genap).');
      setErrorCount((c) => c + 1);
      return;
    }
    const res = handleIncomingVotolFrame(req, telemetry, votol, gear);
    pushLog('RX', bytesToHex(req), `[Loopback Uji] ${res.summary}`, res.checksumOk);
    if (res.checksumOk) setSuccessCount((c) => c + 1);
    else setErrorCount((c) => c + 1);
    if (res.updatedParams) onApplyVotolPatch(res.updatedParams);
    if (res.response) {
      pushLog(
        'TX',
        bytesToHex(res.response),
        `Respon Simulator (${telemetry.packVoltageV.toFixed(1)}V, ${telemetry.batteryCurrentA.toFixed(1)}A, ${Math.round(telemetry.motorRpm)} RPM, Gear ${gear})`,
        true,
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Connection Bar */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Bridge Serial ke Aplikasi Votol EM_V3-EMsport-SIA-1
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">{statusMsg}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={baudRate}
              onChange={(e) => setBaudRate(Number(e.target.value) as 115200 | 9600 | 57600)}
              disabled={connected}
              className="px-2.5 py-2 rounded-lg border border-[#E2E6EC] bg-white font-mono text-xs disabled:opacity-50"
            >
              <option value={115200}>115200 bps (EM_V3 Default)</option>
              <option value={57600}>57600 bps</option>
              <option value={9600}>9600 bps</option>
            </select>

            {!connected ? (
              <button
                type="button"
                onClick={connectSerial}
                disabled={!webSerialOk}
                title={webSerialOk ? 'Pilih port COM / Virtual COM' : webSerialInfo.title}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Cable className="w-3.5 h-3.5" /> Hubungkan Port COM
              </button>
            ) : (
              <button
                type="button"
                onClick={disconnectSerial}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors whitespace-nowrap"
              >
                <Unplug className="w-3.5 h-3.5" /> Putus Koneksi
              </button>
            )}
          </div>
        </div>

        {!webSerialOk && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
            <div className="space-y-1">
              <div className="font-semibold text-[#78350F]">{webSerialInfo.title}</div>
              <p className="leading-relaxed">{webSerialInfo.message}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#F1F5F9] text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-[#334155]">
              <input
                type="checkbox"
                checked={autoRespond}
                onChange={(e) => setAutoRespond(e.target.checked)}
              />
              <span>Auto-reply request EM_V3</span>
            </label>
            <label className="flex items-center gap-2 text-[#334155]">
              <input
                type="checkbox"
                checked={streamTelemetry}
                disabled={!connected}
                onChange={(e) => setStreamTelemetry(e.target.checked)}
              />
              <span>Kirim stream telemetri tiap 500 ms</span>
            </label>
          </div>
          <div className="flex items-center gap-4 font-mono tabular-nums text-[11px]">
            <span className="text-[#059669]">success_count: {successCount}</span>
            <span className="text-[#DC2626]">error_count: {errorCount}</span>
          </div>
        </div>
      </div>

      {/* Main Split: Setup Guide + Live HEX Frame Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Step-by-step Guide */}
        <div className="lg:col-span-2 bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Cara Menghubungkan ke EM_V3-EMsport-SIA-1
          </h3>
          <ol className="space-y-3 text-xs text-[#334155] list-decimal pl-4 leading-relaxed">
            <li>
              <strong>Install pasangan Virtual COM Port</strong> di Windows menggunakan <strong>com0com</strong> (gratis) atau <strong>VSPE</strong>. Buat sepasang port misalnya <code className="font-mono bg-[#F1F5F9] px-1 rounded">COM10 ↔ COM11</code>.
            </li>
            <li>
              <strong>Buka simulator ini di tab Chrome/Edge</strong>, klik <em>Hubungkan Port COM</em>, lalu pilih <code className="font-mono bg-[#F1F5F9] px-1 rounded">COM10</code> pada baudrate <code className="font-mono bg-[#F1F5F9] px-1 rounded">115200</code>.
            </li>
            <li>
              <strong>Buka aplikasi Windows EM_V3-EMsport-SIA-1</strong>, pilih port pasangan <code className="font-mono bg-[#F1F5F9] px-1 rounded">COM11</code>, baudrate <code className="font-mono bg-[#F1F5F9] px-1 rounded">115200</code>, matikan centang <em>CAN enable</em> untuk kabel non-CAN (sesuai manual hal. 8), lalu klik <strong>Connect</strong>.
            </li>
            <li>
              <strong>Alternatif kabel fisik (USB-TTL):</strong> Jika Anda memiliki 2 adapter USB-to-TTL (CH340/PL2303), silangkan <code className="font-mono bg-[#F1F5F9] px-1 rounded">TX→RX</code>, <code className="font-mono bg-[#F1F5F9] px-1 rounded">RX→TX</code>, dan <code className="font-mono bg-[#F1F5F9] px-1 rounded">GND→GND</code> di antara dua port COM.
            </li>
            <li>
              <strong>Sinkronisasi file .INI:</strong> Anda juga bisa memakai tombol <strong>Ekspor .INI</strong> di kanan atas untuk memuat konfigurasi tuning dari simulator langsung ke EM_V3, atau <strong>Impor .INI</strong> dari folder EM_V3 untuk diuji beban &amp; proteksi BMS-nya di sini sebelum dipasang ke motor asli.
            </li>
          </ol>

          <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E6EC] text-[11px] text-[#475569] space-y-1">
            <div className="font-semibold text-[#0F172A]">Catatan Kompatibilitas Protokol</div>
            <p>
              Simulator memproses frame 24-byte Votol standar (header <span className="font-mono">C9 14</span> / respon <span className="font-mono">C0 14</span>, XOR checksum byte ke-22, terminator <span className="font-mono">0D</span>). Beberapa revisi firmware EM_V3-EMsport terbaru memakai kunci handshake tertutup saat tab download firmware; namun pembacaan telemetri dasar &amp; tuning melalui file <span className="font-mono">.INI</span> selalu akurat.
            </p>
          </div>
        </div>

        {/* Live HEX Frame Inspector & Loopback Tester */}
        <div className="lg:col-span-3 bg-white border border-[#E2E6EC] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E6EC] bg-[#F8FAFC]">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Monitor Frame HEX (RX / TX)
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Uji kirim frame Votol atau pantau lalu lintas serial asli
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] rounded-md border border-[#E2E6EC] bg-white hover:bg-[#F1F5F9] text-[#475569]"
            >
              <Trash2 className="w-3 h-3" /> Bersihkan
            </button>
          </div>

          {/* Manual Frame Tester */}
          <div className="p-4 border-b border-[#E2E6EC] space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={customHex}
                onChange={(e) => setCustomHex(e.target.value)}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-[#E2E6EC] font-mono text-[11px] bg-[#FAFBFD]"
                aria-label="Frame HEX Votol"
              />
              <button
                type="button"
                onClick={testProtocolLoopback}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white whitespace-nowrap"
              >
                <Play className="w-3 h-3" /> Uji Parser
              </button>
              <button
                type="button"
                onClick={() =>
                  writeBytesToPort(
                    buildVotolTelemetryResponseFrame(telemetry, gear),
                    'Kirim manual frame Telemetri EM_V3',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#0F172A] whitespace-nowrap"
              >
                <Send className="w-3 h-3" /> Kirim Telemetri
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => setCustomHex(bytesToHex(buildVotolTelemetryRequestFrame()))}
                className="text-[#2563EB] hover:underline font-mono"
              >
                Template: Poll Telemetri (C9 14 02 SHOW)
              </button>
              <span className="text-[#CBD5E1]">·</span>
              <button
                type="button"
                onClick={() => setCustomHex(bytesToHex(buildVotolParamAckFrame(votol)))}
                className="text-[#2563EB] hover:underline font-mono"
              >
                Template: Param Snapshot (C0 14 05 OK)
              </button>
            </div>
          </div>

          {/* Log List */}
          <div className="p-3 bg-[#0B1120] text-[#E2E8F0] font-mono text-[11px] h-[300px] overflow-y-auto space-y-2">
            {logs.length === 0 ? (
              <div className="text-[#64748B] text-center py-10">Belum ada paket tercatat.</div>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className="border-b border-[#1E293B] pb-2">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span
                      className={
                        entry.direction === 'RX'
                          ? 'text-[#38BDF8] font-semibold'
                          : entry.direction === 'TX'
                          ? 'text-[#34D399] font-semibold'
                          : 'text-[#FBBF24] font-semibold'
                      }
                    >
                      [{entry.direction}] {entry.timestamp}
                    </span>
                    {entry.checksumOk !== undefined && (
                      <span className={entry.checksumOk ? 'text-[#34D399]' : 'text-[#F87171]'}>
                        {entry.checksumOk ? 'CRC OK' : 'CRC WARN'}
                      </span>
                    )}
                  </div>
                  <div className="text-[#CBD5E1] break-all mt-0.5">{entry.hex}</div>
                  <div className="text-[#94A3B8] text-[10px] mt-0.5">{entry.summary}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
