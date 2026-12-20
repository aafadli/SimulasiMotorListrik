import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  PHYLION_7224B_SPEC,
  VOTOL_GPIO_FUNCTIONS,
  VOTOL_PRESETS,
} from '../data/specs';
import type {
  GearMode,
  GpioPortSetting,
  MotorSpec,
  TelemetryState,
  VehicleInputs,
  VotolDiffEntry,
  VotolParams,
  VotolProfile,
} from '../types/ev';
import { parseVotolIni } from '../utils/votolProtocol';

type VotolSubTab = 'PAGE1' | 'PAGE2' | 'PAGE3' | 'Display' | 'Port Settings';

interface Props {
  activeVotol: VotolParams;
  draftVotol: VotolParams;
  pendingDiffs: VotolDiffEntry[];
  lastWriteTime: string | null;
  savedProfiles: VotolProfile[];
  motor: MotorSpec;
  telemetry: TelemetryState;
  inputs: VehicleInputs;
  onUpdateDraft: (patch: Partial<VotolParams>) => void;
  onUpdateDraftPort: (pin: string, funcCode: number) => void;
  onCommitWrite: () => void;
  onDiscardDraft: () => void;
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: VotolProfile) => void;
  onDeleteProfile: (id: string) => void;
  onInputChange: (patch: Partial<VehicleInputs>) => void;
  onResetDraft: () => void;
  onExportIni: () => void;
}

export function VotolTunerView({
  activeVotol,
  draftVotol,
  pendingDiffs,
  lastWriteTime,
  savedProfiles,
  motor,
  telemetry,
  inputs,
  onUpdateDraft,
  onUpdateDraftPort,
  onCommitWrite,
  onDiscardDraft,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  onInputChange,
  onResetDraft,
  onExportIni,
}: Props) {
  const [subTab, setSubTab] = useState<VotolSubTab>('PAGE1');
  const [comPort, setComPort] = useState<string>('COM4');
  const [portOpen, setPortOpen] = useState<boolean>(true);
  const [ecuConnected, setEcuConnected] = useState<boolean>(true);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [showDiffs, setShowDiffs] = useState<boolean>(false);
  const [showSaveModal, setShowSaveModal] = useState<boolean>(false);
  const [showProfiles, setShowProfiles] = useState<boolean>(false);
  const [profileName, setProfileName] = useState<string>('');
  const [remoteSwitch, setRemoteSwitch] = useState<boolean>(false);
  const [showErrChecked, setShowErrChecked] = useState<boolean>(false);
  const [antitheftActive, setAntitheftActive] = useState<boolean>(false);
  const [successCount, setSuccessCount] = useState<number>(23);
  const [errorCount, setErrorCount] = useState<number>(0);
  const [binFileName, setBinFileName] = useState<string>('');
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'info'; text: string } | null>(null);

  const iniInputRef = useRef<HTMLInputElement | null>(null);
  const binInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (kind: 'ok' | 'warn' | 'info', text: string) => {
    setNotice({ kind, text });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4500);
  };

  // Fast lookup set for highlighting modified fields in the UI
  const dirtyKeys = useMemo(() => new Set(pendingDiffs.map((d) => d.key)), [pendingDiffs]);
  const isDirty = pendingDiffs.length > 0;

  // Real-time engineering warnings on the staged draft parameters
  const warnings = useMemo(() => {
    const w: string[] = [];
    if (draftVotol.busbarCurrentA > PHYLION_7224B_SPEC.maxContinuousDischargeA) {
      w.push(
        `Busbar current (${draftVotol.busbarCurrentA}A) melebihi batas kontinyu Phylion 7224B (${PHYLION_7224B_SPEC.maxContinuousDischargeA}A).`,
      );
    }
    if (draftVotol.sportCurrentLimitA > PHYLION_7224B_SPEC.bmsLevel1OvercurrentA) {
      w.push(
        `Sport Current-Limiting (${draftVotol.sportCurrentLimitA}A) melewati ambang trip BMS L1 (${PHYLION_7224B_SPEC.bmsLevel1OvercurrentA}±5A / 5s).`,
      );
    }
    if (draftVotol.undervoltageV < 60) {
      w.push(
        `Undervoltage (${draftVotol.undervoltageV}V) terlalu rendah; rekomendasi Phylion 7224B adalah 64V.`,
      );
    }
    if (draftVotol.ebsRatioPct > 35) {
      w.push(
        `EBS ratio (${draftVotol.ebsRatioPct}%) > 35%; manual Votol merekomendasikan ≤30% untuk baterai lithium.`,
      );
    }
    if (draftVotol.polePairs !== motor.polePairs) {
      w.push(
        `Pole pairs (${draftVotol.polePairs}) berbeda dengan ${motor.shortName} (${motor.polePairs}).`,
      );
    }
    return w;
  }, [draftVotol, motor.polePairs, motor.shortName]);

  const handleImportIni = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const { patch, loadedCount } = parseVotolIni(String(reader.result || ''), draftVotol.ports);
      if (loadedCount > 0) {
        onUpdateDraft(patch);
        setSuccessCount((c) => c + 1);
        showNotice(
          'info',
          `Berhasil impor ${loadedCount} parameter dari "${file.name}" ke Draft. Klik "param write" untuk menerapkan ke simulasi.`,
        );
      } else {
        setErrorCount((c) => c + 1);
        showNotice('warn', 'Format file .INI tidak dikenali atau kosong.');
      }
    };
    reader.readAsText(file);
  };

  const handleOpenToggle = () => {
    const next = !portOpen;
    setPortOpen(next);
    if (!next) {
      setEcuConnected(false);
      showNotice('info', `Port ${comPort} ditutup.`);
    } else {
      showNotice('info', `Port ${comPort} dibuka. Klik "conect" untuk terhubung ke controller.`);
    }
  };

  const handleConnectToggle = () => {
    if (!portOpen) {
      setErrorCount((c) => c + 1);
      showNotice('warn', 'Klik OPEN pada PORT terlebih dahulu sebelum conect.');
      return;
    }
    const next = !ecuConnected;
    setEcuConnected(next);
    if (next) {
      setSuccessCount((c) => c + 1);
      showNotice('ok', `Terhubung ke virtual ${activeVotol.model} (${comPort}, ${draftVotol.baudrate} bps).`);
    } else {
      showNotice('info', 'Koneksi controller diputus.');
    }
  };

  const handleParamWrite = () => {
    if (!portOpen) {
      setErrorCount((c) => c + 1);
      showNotice('warn', 'Port belum dibuka. Klik tombol OPEN terlebih dahulu.');
      return;
    }
    if (!ecuConnected) {
      setErrorCount((c) => c + 1);
      showNotice('warn', 'Controller belum terhubung. Klik tombol "conect" terlebih dahulu.');
      return;
    }
    const count = pendingDiffs.length;
    onCommitWrite();
    setSuccessCount((c) => c + 1);
    setShowDiffs(false);
    showNotice(
      'ok',
      count > 0
        ? `Param Write berhasil: ${count} perubahan parameter kini aktif di simulasi.`
        : 'Param Write berhasil: seluruh parameter tersinkron ke controller.',
    );
  };

  const handleSavePrarmClick = () => {
    setProfileName(`Set ${draftVotol.model} ${draftVotol.busbarCurrentA}A`);
    setShowSaveModal(true);
  };

  const confirmSaveIniAndProfile = (mode: 'both' | 'ini' | 'profile') => {
    const name = profileName.trim() || `Set ${draftVotol.model} ${draftVotol.busbarCurrentA}A`;
    if (mode === 'both' || mode === 'profile') {
      onSaveProfile(name);
    }
    if (mode === 'both' || mode === 'ini') {
      onExportIni();
    }
    setSuccessCount((c) => c + 1);
    setShowSaveModal(false);
    if (mode === 'both') {
      showNotice('ok', `Disimpan sebagai profil "${name}" dan file .INI berhasil diunduh.`);
    } else if (mode === 'profile') {
      showNotice('ok', `Profil "${name}" tersimpan di browser (bisa dimuat lewat "import prarm").`);
    } else {
      showNotice('ok', 'File konfigurasi .INI berhasil diunduh.');
    }
  };

  const handleSimulateDownload = () => {
    if (!binFileName) {
      showNotice('warn', 'Pilih file .BIN lewat "open file" terlebih dahulu.');
      return;
    }
    setDownloadPct(0);
    const id = window.setInterval(() => {
      setDownloadPct((p) => {
        if (p === null || p >= 100) {
          window.clearInterval(id);
          setSuccessCount((c) => c + 1);
          showNotice('ok', `Simulasi download firmware "${binFileName}" selesai 100%.`);
          return 100;
        }
        return Math.min(100, p + 20);
      });
    }, 180);
  };

  const updatePortEntry = (pin: string, patch: Partial<GpioPortSetting>) => {
    const nextPorts = draftVotol.ports.map((p) => (p.pin === pin ? { ...p, ...patch } : p));
    onUpdateDraft({ ports: nextPorts });
  };

  const controllerStatusLabel = !ecuConnected
    ? 'OFFLINE'
    : telemetry.faultCodeHex !== '00000000'
    ? 'FAULT'
    : Math.abs(telemetry.motorRpm) > 5
    ? 'RUN'
    : 'IDLE';

  const tabCounts = useMemo(() => {
    const p1 = ['baudrate', 'canEnable', 'model', 'batteryVoltageV', 'overvoltageV', 'undervoltageV', 'softUndervoltageV', 'undervoltageVariationV', 'busbarCurrentA', 'phaseCurrentParam', 'throttleLowProtectV', 'throttleStartV', 'throttleEndV', 'throttleHighProtectV', 'startTorque', 'combinativeTorque', 'rateOfRise', 'rateOfDecline'].filter((k) => dirtyKeys.has(k)).length;
    const p2 = ['sportCurrentLimitA', 'sportFluxWeakening', 'sportFluxWeakening2', 'sportAutoLogout', 'sportLogoutTimeS', 'sportRecoveryTimeS', 'fluxWeakeningComp', 'lowSpeedLowPct', 'lowSpeedHighPct', 'midSpeedLowPct', 'midSpeedHighPct', 'highSpeedLowPct', 'highSpeedHighPct', 'midFluxWeakening', 'midFluxWeakening2', 'highFluxWeakening', 'highFluxWeakening2', 'threeSpeedType', 'defaultGear', 'softStartEnabled', 'softStartGrade', 'hhcEnabled', 'hdcEnabled', 'hdcLowestSpeed', 'speedLimitEnabled', 'speedLimitRatioPct'].filter((k) => dirtyKeys.has(k)).length;
    const p3 = ['polePairs', 'hallShiftAngleDeg', 'exchangeHallYellowBlue', 'exchangePhaseBlueGreen', 'motorType', 'speedoOutput', 'reverseSpeedLimitPct', 'ebsRatioPct', 'lowBrake', 'secureBoot', 'movingBooster', 'movingBoosterSpeedPct', 'movingBoosterTorque', 'cruiseEnabled', 'doubleVoltage', 'doubleVoltageDefault', 'extTempStartC', 'extTempOverC', 'extTempRecoveryC', 'extTempMaxC'].filter((k) => dirtyKeys.has(k)).length;
    const disp = dirtyKeys.has('tempCoefficient') ? 1 : 0;
    const ports = pendingDiffs.filter((d) => d.key.startsWith('port_')).length;
    return { PAGE1: p1, PAGE2: p2, PAGE3: p3, Display: disp, 'Port Settings': ports };
  }, [dirtyKeys, pendingDiffs]);

  return (
    <div className="space-y-4">
      {/* Hidden file inputs */}
      <input
        ref={iniInputRef}
        type="file"
        accept=".ini,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportIni(f);
          e.target.value = '';
        }}
      />
      <input
        ref={binInputRef}
        type="file"
        accept=".bin"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setBinFileName(f.name);
            setDownloadPct(null);
          }
          e.target.value = '';
        }}
      />

      {/* 1. Workflow Status & Preset Bar */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              VOTOL-EM-V3 Software Debugging
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              1. Ubah parameter atau impor file · 2. Klik <strong>param write</strong> agar aktif di simulasi · 3. Klik <strong>save prarm</strong> agar tidak hilang
            </p>
          </div>

          {/* Sync Status Summary */}
          <div className="flex flex-wrap items-center gap-2">
            {isDirty ? (
              <>
                <span className="text-xs font-medium text-[#1D4ED8]">
                  {pendingDiffs.length} perubahan belum di-Write
                </span>
                <button
                  type="button"
                  onClick={() => setShowDiffs((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showDiffs ? 'Tutup Diff' : 'Lihat Perubahan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDiscardDraft();
                    setShowDiffs(false);
                    showNotice('info', 'Perubahan draft dibatalkan — kembali ke parameter aktif.');
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#475569] transition-colors whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Batalkan</span>
                </button>
              </>
            ) : (
              <span className="text-xs text-[#059669] font-medium">
                Tersinkron dengan simulasi{lastWriteTime ? ` · write ${lastWriteTime}` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Presets + Saved Profiles trigger */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#64748B] mr-1">Preset Cepat:</span>
            {VOTOL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onUpdateDraft({ ...preset.patch, polePairs: motor.polePairs });
                  showNotice(
                    'info',
                    `Preset "${preset.label}" dimuat ke Draft. Klik "param write" untuk mengaktifkan.`,
                  );
                }}
                title={preset.description}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-[#F8FAFC] hover:border-[#2563EB] hover:bg-[#EFF6FF] text-[#0F172A] transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onResetDraft();
                showNotice(
                  'info',
                  'Draft dikembalikan ke default aman. Klik "param write" untuk menerapkan.',
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F1F5F9] text-[#475569] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Default</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowProfiles((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#0F172A] transition-colors whitespace-nowrap"
          >
            <Bookmark className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Profil Tersimpan ({savedProfiles.length})</span>
          </button>
        </div>

        {/* Collapsible Diff Preview */}
        {showDiffs && pendingDiffs.length > 0 && (
          <div className="pt-3 border-t border-[#E2E6EC]">
            <div className="text-xs font-semibold text-[#0F172A] mb-2">
              Perubahan Draft Menunggu Param Write ({pendingDiffs.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {pendingDiffs.map((d) => (
                <div
                  key={d.key}
                  className="px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E6EC] flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[#475569] truncate">{d.label}</span>
                  <span className="font-mono tabular-nums shrink-0">
                    <span className="text-[#94A3B8] line-through mr-1.5">{d.from}</span>
                    <span className="text-[#1D4ED8] font-semibold">{d.to}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Saved Profiles Library */}
        {showProfiles && (
          <div className="pt-3 border-t border-[#E2E6EC] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#0F172A]">
                Daftar Settingan Tersimpan di Browser
              </div>
              <button
                type="button"
                onClick={handleSavePrarmClick}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Draft Saat Ini
              </button>
            </div>
            {savedProfiles.length === 0 ? (
              <div className="text-xs text-[#64748B] py-3 px-4 rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1]">
                Belum ada profil tersimpan. Klik <strong>save prarm</strong> di bawah untuk menyimpan settingan agar tidak hilang.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {savedProfiles.map((prof) => (
                  <div
                    key={prof.id}
                    className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E6EC] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0F172A] truncate">
                        {prof.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B] mt-0.5 tabular-nums">
                        {prof.params.model} · Bus {prof.params.busbarCurrentA}A · S {prof.params.sportCurrentLimitA}A
                      </div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">{prof.savedAt}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadProfile(prof);
                          showNotice(
                            'info',
                            `Profil "${prof.name}" dimuat ke Draft. Klik "param write" untuk mengaktifkan.`,
                          );
                        }}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-[#E2E6EC] bg-white hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                      >
                        Muat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProfile(prof.id);
                          showNotice('info', `Profil "${prof.name}" dihapus.`);
                        }}
                        aria-label={`Hapus profil ${prof.name}`}
                        className="p-1 text-[#94A3B8] hover:text-[#DC2626] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
            notice.kind === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : notice.kind === 'warn'
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]'
          }`}
        >
          {notice.kind === 'warn' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Save Prarm Modal (Save to .INI file and/or Browser Profile Library) */}
      {showSaveModal && (
        <div className="bg-white border border-[#2563EB] rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Simpan Settingan (save prarm)
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Simpan ke file <code className="font-mono">.INI</code> (kompatibel EM_V3 Windows) dan/atau simpan ke daftar profil browser supaya mudah dimuat kembali.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSaveModal(false)}
              className="text-xs text-[#64748B] hover:text-[#0F172A] px-2 py-1"
            >
              Tutup
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Nama profil, mis. Harian Hemat 50A"
              className="flex-1 min-w-[220px] px-3 py-2 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="button"
              onClick={() => confirmSaveIniAndProfile('both')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" /> Simpan Profil &amp; Unduh .INI
            </button>
            <button
              type="button"
              onClick={() => confirmSaveIniAndProfile('profile')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#0F172A] whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" /> Profil Saja
            </button>
            <button
              type="button"
              onClick={() => confirmSaveIniAndProfile('ini')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#0F172A] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> File .INI Saja
            </button>
          </div>
        </div>
      )}

      {/* Compatibility Warnings */}
      {warnings.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#92400E]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Peringatan Keamanan Baterai Phylion 7224B ({warnings.length})</span>
          </div>
          <ul className="space-y-0.5 text-xs text-[#92400E] pl-6 list-disc">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ==================== RESPONSIVE EM_V3 WORKBENCH WINDOW ==================== */}
      <div className="bg-white border border-[#CBD5E1] rounded-xl overflow-hidden shadow-xs">
        {/* Classic-Inspired Header Bar (clean & readable) */}
        <div className="bg-[#F1F5F9] border-b border-[#E2E6EC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#0F172A] text-white text-[10px] font-bold font-mono">
              V3
            </span>
            <div>
              <div className="text-xs font-semibold text-[#0F172A] leading-tight">
                VOTOL-EM-V3 Software Debugging
              </div>
              <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                SW: {ecuConnected ? '2.31' : '0'} · HW: {ecuConnected ? '1.63' : '0'} · ECU Aktif: {activeVotol.model}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[#334155]">
              <span>Baudrate</span>
              <select
                value={draftVotol.baudrate}
                onChange={(e) =>
                  onUpdateDraft({ baudrate: Number(e.target.value) as 115200 | 57600 | 9600 })
                }
                className={`px-2 py-1 rounded-md border text-xs font-mono bg-white ${
                  dirtyKeys.has('baudrate') ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[#CBD5E1]'
                }`}
              >
                <option value={115200}>115200</option>
                <option value={57600}>57600</option>
                <option value={9600}>9600</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#334155]">
              <input
                type="checkbox"
                checked={draftVotol.canEnable}
                onChange={(e) => onUpdateDraft({ canEnable: e.target.checked })}
                className="accent-[#2563EB] w-3.5 h-3.5"
              />
              <span>CAN enable</span>
            </label>
            <button
              type="button"
              onClick={() => setDrawerOpen((d) => !d)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] transition-colors whitespace-nowrap"
            >
              <span>Remote &amp; Kalibrasi</span>
              {drawerOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* EM_V3 Tab Navigation Bar */}
        <div className="flex items-center gap-1 px-3 pt-2.5 border-b border-[#E2E6EC] bg-[#F8FAFC] overflow-x-auto">
          {(['PAGE1', 'PAGE2', 'PAGE3', 'Display', 'Port Settings'] as VotolSubTab[]).map((tab) => {
            const active = subTab === tab;
            const changed = tabCounts[tab];
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setSubTab(tab)}
                className={`px-4 py-2 text-xs font-medium rounded-t-lg border-t border-l border-r transition-colors whitespace-nowrap shrink-0 -mb-px ${
                  active
                    ? 'bg-white text-[#0F172A] border-[#E2E6EC] font-semibold'
                    : 'bg-transparent text-[#64748B] border-transparent hover:text-[#0F172A] hover:bg-white/60'
                }`}
              >
                <span>{tab}</span>
                {changed > 0 && (
                  <span className="ml-1.5 text-[11px] font-mono font-semibold text-[#2563EB]">
                    ({changed})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body + Optional Collapsible Right Drawer */}
        <div className="flex flex-col xl:flex-row">
          {/* Primary Tab Form Area */}
          <div className="flex-1 p-5 min-w-0">
            {/* ---------------- PAGE 1 ---------------- */}
            {subTab === 'PAGE1' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Basic Settings */}
                <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3">
                  <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                    Basic Settings
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <FieldSelect
                      label="Model"
                      value={draftVotol.model}
                      dirty={dirtyKeys.has('model')}
                      activeHint={activeVotol.model}
                      options={[
                        { value: 'EM-100', label: 'EM-100' },
                        { value: 'EM-100S', label: 'EM-100S' },
                        { value: 'EM-150', label: 'EM-150' },
                      ]}
                      onChange={(v) => onUpdateDraft({ model: v as VotolParams['model'] })}
                    />
                    <FieldSelect
                      label="Battery Voltage (V)"
                      value={String(draftVotol.batteryVoltageV)}
                      dirty={dirtyKeys.has('batteryVoltageV')}
                      activeHint={`${activeVotol.batteryVoltageV}V`}
                      options={[48, 60, 72, 84, 96].map((v) => ({ value: String(v), label: `${v}V` }))}
                      onChange={(v) =>
                        onUpdateDraft({ batteryVoltageV: Number(v) as VotolParams['batteryVoltageV'] })
                      }
                    />
                    <FieldNum
                      label="Overvoltage (V)"
                      hint="Li-ion 84V + 3 = 87V"
                      value={draftVotol.overvoltageV}
                      activeVal={activeVotol.overvoltageV}
                      dirty={dirtyKeys.has('overvoltageV')}
                      min={55}
                      max={110}
                      onChange={(v) => onUpdateDraft({ overvoltageV: v })}
                    />
                    <FieldNum
                      label="Undervoltage (V)"
                      hint="Rekomendasi Phylion: 64V"
                      value={draftVotol.undervoltageV}
                      activeVal={activeVotol.undervoltageV}
                      dirty={dirtyKeys.has('undervoltageV')}
                      min={42}
                      max={80}
                      onChange={(v) => onUpdateDraft({ undervoltageV: v })}
                    />
                    <FieldNum
                      label="Soft undervoltage (V)"
                      hint="Biasanya UVP + 3V"
                      value={draftVotol.softUndervoltageV}
                      activeVal={activeVotol.softUndervoltageV}
                      dirty={dirtyKeys.has('softUndervoltageV')}
                      min={45}
                      max={82}
                      onChange={(v) => onUpdateDraft({ softUndervoltageV: v })}
                    />
                    <FieldNum
                      label="Undervoltage variation"
                      hint="Histeresis (default 1)"
                      value={draftVotol.undervoltageVariationV}
                      activeVal={activeVotol.undervoltageVariationV}
                      dirty={dirtyKeys.has('undervoltageVariationV')}
                      min={0}
                      max={5}
                      onChange={(v) => onUpdateDraft({ undervoltageVariationV: v })}
                    />
                    <FieldNum
                      label="Busbar current (A)"
                      hint="Aman Phylion ≤ 50A · EM-100 maks 85A"
                      value={draftVotol.busbarCurrentA}
                      activeVal={activeVotol.busbarCurrentA}
                      dirty={dirtyKeys.has('busbarCurrentA')}
                      min={15}
                      max={100}
                      onChange={(v) => onUpdateDraft({ busbarCurrentA: v })}
                    />
                    <FieldNum
                      label="Phase current"
                      hint={`≈ ${(draftVotol.phaseCurrentParam / 10).toFixed(0)} A puncak`}
                      value={draftVotol.phaseCurrentParam}
                      activeVal={activeVotol.phaseCurrentParam}
                      dirty={dirtyKeys.has('phaseCurrentParam')}
                      min={0}
                      max={9960}
                      step={100}
                      onChange={(v) => onUpdateDraft({ phaseCurrentParam: v })}
                    />
                  </div>
                </fieldset>

                {/* Right Column: Throttle + Start Setting */}
                <div className="space-y-5">
                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Throttle Voltage Set (max 5.5V)
                    </legend>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Low protect (V)"
                        hint="Error jika di bawah nilai ini"
                        value={draftVotol.throttleLowProtectV}
                        activeVal={activeVotol.throttleLowProtectV}
                        dirty={dirtyKeys.has('throttleLowProtectV')}
                        min={0}
                        max={2}
                        step={0.05}
                        onChange={(v) => onUpdateDraft({ throttleLowProtectV: v })}
                      />
                      <FieldNum
                        label="Start voltage (V)"
                        hint="Motor mulai berputar"
                        value={draftVotol.throttleStartV}
                        activeVal={activeVotol.throttleStartV}
                        dirty={dirtyKeys.has('throttleStartV')}
                        min={0}
                        max={2.5}
                        step={0.05}
                        onChange={(v) => onUpdateDraft({ throttleStartV: v })}
                      />
                      <FieldNum
                        label="End voltage (V)"
                        hint="Bukaaan gas penuh (100%)"
                        value={draftVotol.throttleEndV}
                        activeVal={activeVotol.throttleEndV}
                        dirty={dirtyKeys.has('throttleEndV')}
                        min={0}
                        max={5.5}
                        step={0.05}
                        onChange={(v) => onUpdateDraft({ throttleEndV: v })}
                      />
                      <FieldNum
                        label="High protect (V)"
                        hint="Error jika melebihi nilai ini"
                        value={draftVotol.throttleHighProtectV}
                        activeVal={activeVotol.throttleHighProtectV}
                        dirty={dirtyKeys.has('throttleHighProtectV')}
                        min={0}
                        max={5.5}
                        step={0.05}
                        onChange={(v) => onUpdateDraft({ throttleHighProtectV: v })}
                      />
                    </div>
                  </fieldset>

                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Start Setting
                    </legend>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Start torque"
                        value={draftVotol.startTorque}
                        activeVal={activeVotol.startTorque}
                        dirty={dirtyKeys.has('startTorque')}
                        min={0}
                        max={1000}
                        onChange={(v) => onUpdateDraft({ startTorque: v })}
                      />
                      <FieldNum
                        label="Combinative torque"
                        value={draftVotol.combinativeTorque}
                        activeVal={activeVotol.combinativeTorque}
                        dirty={dirtyKeys.has('combinativeTorque')}
                        min={0}
                        max={50000}
                        onChange={(v) => onUpdateDraft({ combinativeTorque: v })}
                      />
                      <FieldNum
                        label="Rate of rise"
                        value={draftVotol.rateOfRise}
                        activeVal={activeVotol.rateOfRise}
                        dirty={dirtyKeys.has('rateOfRise')}
                        min={0}
                        max={100}
                        onChange={(v) => onUpdateDraft({ rateOfRise: v })}
                      />
                      <FieldNum
                        label="Rate of decline"
                        value={draftVotol.rateOfDecline}
                        activeVal={activeVotol.rateOfDecline}
                        dirty={dirtyKeys.has('rateOfDecline')}
                        min={0}
                        max={100}
                        onChange={(v) => onUpdateDraft({ rateOfDecline: v })}
                      />
                    </div>
                  </fieldset>
                </div>
              </div>
            )}

            {/* ---------------- PAGE 2 ---------------- */}
            {subTab === 'PAGE2' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left Column */}
                <div className="space-y-5">
                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3.5">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Sport Mode Setup (S Gear)
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Current-Limiting (A)"
                        hint="Trip BMS Phylion: 70±5A"
                        value={draftVotol.sportCurrentLimitA}
                        activeVal={activeVotol.sportCurrentLimitA}
                        dirty={dirtyKeys.has('sportCurrentLimitA')}
                        min={0}
                        max={200}
                        onChange={(v) => onUpdateDraft({ sportCurrentLimitA: v })}
                      />
                      <FieldNum
                        label="Flux-Weakening Comp"
                        hint="Kompensasi (0–255)"
                        value={draftVotol.fluxWeakeningComp}
                        activeVal={activeVotol.fluxWeakeningComp}
                        dirty={dirtyKeys.has('fluxWeakeningComp')}
                        min={0}
                        max={255}
                        onChange={(v) => onUpdateDraft({ fluxWeakeningComp: v })}
                      />
                      <FieldNum
                        label="Sport Flux-Weakening #1"
                        hint="< 3000"
                        value={draftVotol.sportFluxWeakening}
                        activeVal={activeVotol.sportFluxWeakening}
                        dirty={dirtyKeys.has('sportFluxWeakening')}
                        min={0}
                        max={3000}
                        step={50}
                        onChange={(v) => onUpdateDraft({ sportFluxWeakening: v })}
                      />
                      <FieldNum
                        label="Sport Flux-Weakening #2"
                        hint="< 3000"
                        value={draftVotol.sportFluxWeakening2}
                        activeVal={activeVotol.sportFluxWeakening2}
                        dirty={dirtyKeys.has('sportFluxWeakening2')}
                        min={0}
                        max={3000}
                        step={50}
                        onChange={(v) => onUpdateDraft({ sportFluxWeakening2: v })}
                      />
                      <FieldNum
                        label="Logout time (S)"
                        value={draftVotol.sportLogoutTimeS}
                        activeVal={activeVotol.sportLogoutTimeS}
                        dirty={dirtyKeys.has('sportLogoutTimeS')}
                        min={0}
                        max={300}
                        onChange={(v) => onUpdateDraft({ sportLogoutTimeS: v })}
                      />
                      <FieldNum
                        label="Recovery time (S)"
                        value={draftVotol.sportRecoveryTimeS}
                        activeVal={activeVotol.sportRecoveryTimeS}
                        dirty={dirtyKeys.has('sportRecoveryTimeS')}
                        min={0}
                        max={120}
                        onChange={(v) => onUpdateDraft({ sportRecoveryTimeS: v })}
                      />
                    </div>
                    <FieldCheck
                      label="Automatic logout enablers (Jog mode)"
                      checked={draftVotol.sportAutoLogout}
                      dirty={dirtyKeys.has('sportAutoLogout')}
                      onChange={(v) => onUpdateDraft({ sportAutoLogout: v })}
                    />
                  </fieldset>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-2.5">
                      <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                        HDC / HHC Assist
                      </legend>
                      <FieldCheck
                        label="HHC Enable"
                        checked={draftVotol.hhcEnabled}
                        dirty={dirtyKeys.has('hhcEnabled')}
                        onChange={(v) => onUpdateDraft({ hhcEnabled: v })}
                      />
                      <FieldCheck
                        label="HDC Enable"
                        checked={draftVotol.hdcEnabled}
                        dirty={dirtyKeys.has('hdcEnabled')}
                        onChange={(v) => onUpdateDraft({ hdcEnabled: v })}
                      />
                      <FieldNum
                        label="HDC lowest speed"
                        value={draftVotol.hdcLowestSpeed}
                        activeVal={activeVotol.hdcLowestSpeed}
                        dirty={dirtyKeys.has('hdcLowestSpeed')}
                        min={0}
                        max={1500}
                        onChange={(v) => onUpdateDraft({ hdcLowestSpeed: v })}
                      />
                    </fieldset>

                    <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-2.5">
                      <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                        Speed Limit Setting
                      </legend>
                      <FieldCheck
                        label="Speed limit enable"
                        checked={draftVotol.speedLimitEnabled}
                        dirty={dirtyKeys.has('speedLimitEnabled')}
                        onChange={(v) => onUpdateDraft({ speedLimitEnabled: v })}
                      />
                      <FieldNum
                        label="Speed ratio (%)"
                        value={draftVotol.speedLimitRatioPct}
                        activeVal={activeVotol.speedLimitRatioPct}
                        dirty={dirtyKeys.has('speedLimitRatioPct')}
                        min={0}
                        max={100}
                        onChange={(v) => onUpdateDraft({ speedLimitRatioPct: v })}
                      />
                    </fieldset>
                  </div>
                </div>

                {/* Right Column: Three-Speed */}
                <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-4">
                  <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                    Three-Speed &amp; Flux Weakening
                  </legend>

                  <div className="grid grid-cols-[1.2fr_1fr_1fr] items-end gap-2.5 text-xs">
                    <span className="font-medium text-[#64748B] pb-1">Mode</span>
                    <span className="font-medium text-[#64748B] pb-1">Low V</span>
                    <span className="font-medium text-[#64748B] pb-1">High V</span>

                    <span className="text-[#0F172A] py-1.5">Low (%)</span>
                    <CompactNum value={draftVotol.lowSpeedLowPct} dirty={dirtyKeys.has('lowSpeedLowPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ lowSpeedLowPct: v })} />
                    <CompactNum value={draftVotol.lowSpeedHighPct} dirty={dirtyKeys.has('lowSpeedHighPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ lowSpeedHighPct: v })} />

                    <span className="text-[#0F172A] py-1.5">Mid (%)</span>
                    <CompactNum value={draftVotol.midSpeedLowPct} dirty={dirtyKeys.has('midSpeedLowPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ midSpeedLowPct: v })} />
                    <CompactNum value={draftVotol.midSpeedHighPct} dirty={dirtyKeys.has('midSpeedHighPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ midSpeedHighPct: v })} />

                    <span className="text-[#0F172A] py-1.5">High (%)</span>
                    <CompactNum value={draftVotol.highSpeedLowPct} dirty={dirtyKeys.has('highSpeedLowPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ highSpeedLowPct: v })} />
                    <CompactNum value={draftVotol.highSpeedHighPct} dirty={dirtyKeys.has('highSpeedHighPct')} min={0} max={120} onChange={(v) => onUpdateDraft({ highSpeedHighPct: v })} />

                    <span className="text-[#0F172A] py-1.5">Mid Flux-Weakening</span>
                    <CompactNum value={draftVotol.midFluxWeakening} dirty={dirtyKeys.has('midFluxWeakening')} min={0} max={3000} step={50} onChange={(v) => onUpdateDraft({ midFluxWeakening: v })} />
                    <CompactNum value={draftVotol.midFluxWeakening2} dirty={dirtyKeys.has('midFluxWeakening2')} min={0} max={3000} step={50} onChange={(v) => onUpdateDraft({ midFluxWeakening2: v })} />

                    <span className="text-[#0F172A] py-1.5">High Flux-Weakening</span>
                    <CompactNum value={draftVotol.highFluxWeakening} dirty={dirtyKeys.has('highFluxWeakening')} min={0} max={3000} step={50} onChange={(v) => onUpdateDraft({ highFluxWeakening: v })} />
                    <CompactNum value={draftVotol.highFluxWeakening2} dirty={dirtyKeys.has('highFluxWeakening2')} min={0} max={3000} step={50} onChange={(v) => onUpdateDraft({ highFluxWeakening2: v })} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#F1F5F9]">
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-[#475569] block">
                        Button / Switch 3 Speed
                      </span>
                      <div className={`grid grid-cols-2 gap-1 p-1 rounded-lg ${dirtyKeys.has('threeSpeedType') ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]' : 'bg-[#F1F5F9]'}`}>
                        {(['button', 'switch'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => onUpdateDraft({ threeSpeedType: t })}
                            className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                              draftVotol.threeSpeedType === t ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {t === 'button' ? 'Button' : 'Switch'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-[#475569] block">
                        Default Gear
                      </span>
                      <div className={`grid grid-cols-3 gap-1 p-1 rounded-lg ${dirtyKeys.has('defaultGear') ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]' : 'bg-[#F1F5F9]'}`}>
                        {(['L', 'M', 'H'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => onUpdateDraft({ defaultGear: g })}
                            className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                              draftVotol.defaultGear === g ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F1F5F9]">
                    <FieldCheck
                      label="Soft start enabled"
                      checked={draftVotol.softStartEnabled}
                      dirty={dirtyKeys.has('softStartEnabled')}
                      onChange={(v) => onUpdateDraft({ softStartEnabled: v })}
                    />
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#475569]">Soft start grade:</span>
                      <select
                        value={draftVotol.softStartGrade}
                        onChange={(e) => onUpdateDraft({ softStartGrade: Number(e.target.value) })}
                        className={`px-2 py-1.5 rounded-lg border font-mono text-xs bg-white ${
                          dirtyKeys.has('softStartGrade') ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[#CBD5E1]'
                        }`}
                      >
                        {[1, 2, 4, 6, 8, 10, 12, 16, 20].map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                      <span className="text-[11px] text-[#64748B]">(kecil = halus)</span>
                    </div>
                  </div>
                </fieldset>
              </div>
            )}

            {/* ---------------- PAGE 3 ---------------- */}
            {subTab === 'PAGE3' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Motor Setting */}
                <div className="space-y-5">
                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3.5">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Motor Setting
                    </legend>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Pole pairs"
                        hint={`${motor.shortName}: ${motor.polePairs}`}
                        value={draftVotol.polePairs}
                        activeVal={activeVotol.polePairs}
                        dirty={dirtyKeys.has('polePairs')}
                        min={1}
                        max={40}
                        onChange={(v) => onUpdateDraft({ polePairs: v })}
                      />
                      <FieldNum
                        label="Hall shift angle (°)"
                        hint="Standar -120°"
                        value={draftVotol.hallShiftAngleDeg}
                        activeVal={activeVotol.hallShiftAngleDeg}
                        dirty={dirtyKeys.has('hallShiftAngleDeg')}
                        min={-180}
                        max={180}
                        onChange={(v) => onUpdateDraft({ hallShiftAngleDeg: v })}
                      />
                    </div>
                    <div className="space-y-2">
                      <FieldCheck
                        label="Exchange hall wire color (Yellow–Blue)"
                        checked={draftVotol.exchangeHallYellowBlue}
                        dirty={dirtyKeys.has('exchangeHallYellowBlue')}
                        onChange={(v) => onUpdateDraft({ exchangeHallYellowBlue: v })}
                      />
                      <FieldCheck
                        label="Exchange phase wire color (Blue–Green)"
                        checked={draftVotol.exchangePhaseBlueGreen}
                        dirty={dirtyKeys.has('exchangePhaseBlueGreen')}
                        onChange={(v) => onUpdateDraft({ exchangePhaseBlueGreen: v })}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-[#475569] block">Motor type</span>
                        <div className={`grid grid-cols-2 gap-1 p-1 rounded-lg ${dirtyKeys.has('motorType') ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]' : 'bg-[#F1F5F9]'}`}>
                          {(['surface', 'v-type'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onUpdateDraft({ motorType: t })}
                              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                                draftVotol.motorType === t ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                              }`}
                            >
                              {t === 'surface' ? 'Surface' : 'V-type'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-[#475569] block">Speedo output</span>
                        <div className={`grid grid-cols-2 gap-1 p-1 rounded-lg ${dirtyKeys.has('speedoOutput') ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]' : 'bg-[#F1F5F9]'}`}>
                          {(['one-lin', 'hall'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onUpdateDraft({ speedoOutput: t })}
                              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                                draftVotol.speedoOutput === t ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                              }`}
                            >
                              {t === 'one-lin' ? 'One-Lin' : 'Hall'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </fieldset>

                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Moving Booster &amp; Double Voltage
                    </legend>
                    <div className="flex flex-wrap gap-4">
                      <FieldCheck
                        label="Moving vehicle booster"
                        checked={draftVotol.movingBooster}
                        dirty={dirtyKeys.has('movingBooster')}
                        onChange={(v) => onUpdateDraft({ movingBooster: v })}
                      />
                      <FieldCheck
                        label="Cruise control"
                        checked={draftVotol.cruiseEnabled}
                        dirty={dirtyKeys.has('cruiseEnabled')}
                        onChange={(v) => onUpdateDraft({ cruiseEnabled: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Booster speed ratio (%)"
                        value={draftVotol.movingBoosterSpeedPct}
                        activeVal={activeVotol.movingBoosterSpeedPct}
                        dirty={dirtyKeys.has('movingBoosterSpeedPct')}
                        min={0}
                        max={30}
                        onChange={(v) => onUpdateDraft({ movingBoosterSpeedPct: v })}
                      />
                      <FieldNum
                        label="Booster torque"
                        value={draftVotol.movingBoosterTorque}
                        activeVal={activeVotol.movingBoosterTorque}
                        dirty={dirtyKeys.has('movingBoosterTorque')}
                        min={0}
                        max={600}
                        onChange={(v) => onUpdateDraft({ movingBoosterTorque: v })}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
                      <FieldCheck
                        label="Double voltage auto-ID"
                        checked={draftVotol.doubleVoltage}
                        dirty={dirtyKeys.has('doubleVoltage')}
                        onChange={(v) => onUpdateDraft({ doubleVoltage: v })}
                      />
                      <div className="flex gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                        {(['low', 'high'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => onUpdateDraft({ doubleVoltageDefault: v })}
                            className={`px-3 py-1 text-xs font-medium rounded-md ${
                              draftVotol.doubleVoltageDefault === v ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                            }`}
                          >
                            {v === 'low' ? 'Low' : 'High'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </fieldset>
                </div>

                {/* Right Column: Reverse, EBS, Safety & External Temp */}
                <div className="space-y-5">
                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3.5">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      Reverse, EBS &amp; Proteksi Rem
                    </legend>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Reversing speed limit (%)"
                        hint="Saran: 5–15 km/h"
                        value={draftVotol.reverseSpeedLimitPct}
                        activeVal={activeVotol.reverseSpeedLimitPct}
                        dirty={dirtyKeys.has('reverseSpeedLimitPct')}
                        min={0}
                        max={25}
                        onChange={(v) => onUpdateDraft({ reverseSpeedLimitPct: v })}
                      />
                      <FieldNum
                        label="EBS regen ratio (%)"
                        hint="Li-ion rek. ≤ 30%"
                        value={draftVotol.ebsRatioPct}
                        activeVal={activeVotol.ebsRatioPct}
                        dirty={dirtyKeys.has('ebsRatioPct')}
                        min={0}
                        max={70}
                        onChange={(v) => onUpdateDraft({ ebsRatioPct: v })}
                      />
                    </div>
                    <div className="flex flex-wrap gap-5 pt-1">
                      <FieldCheck
                        label="Low brake"
                        checked={draftVotol.lowBrake}
                        dirty={dirtyKeys.has('lowBrake')}
                        onChange={(v) => onUpdateDraft({ lowBrake: v })}
                      />
                      <FieldCheck
                        label="Secure boot (cek standar samping)"
                        checked={draftVotol.secureBoot}
                        dirty={dirtyKeys.has('secureBoot')}
                        onChange={(v) => onUpdateDraft({ secureBoot: v })}
                      />
                    </div>
                  </fieldset>

                  <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-3.5">
                    <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                      External Temp Protection (°C)
                    </legend>
                    <div className="grid grid-cols-2 gap-3.5">
                      <FieldNum
                        label="Start derate (°C)"
                        value={draftVotol.extTempStartC}
                        activeVal={activeVotol.extTempStartC}
                        dirty={dirtyKeys.has('extTempStartC')}
                        min={60}
                        max={140}
                        onChange={(v) => onUpdateDraft({ extTempStartC: v })}
                      />
                      <FieldNum
                        label="Over temp cut (°C)"
                        value={draftVotol.extTempOverC}
                        activeVal={activeVotol.extTempOverC}
                        dirty={dirtyKeys.has('extTempOverC')}
                        min={90}
                        max={170}
                        onChange={(v) => onUpdateDraft({ extTempOverC: v })}
                      />
                      <FieldNum
                        label="Recovery (°C)"
                        value={draftVotol.extTempRecoveryC}
                        activeVal={activeVotol.extTempRecoveryC}
                        dirty={dirtyKeys.has('extTempRecoveryC')}
                        min={50}
                        max={130}
                        onChange={(v) => onUpdateDraft({ extTempRecoveryC: v })}
                      />
                      <FieldNum
                        label="Max (°C)"
                        value={draftVotol.extTempMaxC}
                        activeVal={activeVotol.extTempMaxC}
                        dirty={dirtyKeys.has('extTempMaxC')}
                        min={120}
                        max={180}
                        onChange={(v) => onUpdateDraft({ extTempMaxC: v })}
                      />
                    </div>
                  </fieldset>
                </div>
              </div>
            )}

            {/* ---------------- DISPLAY ---------------- */}
            {subTab === 'Display' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Large Telemetry Readouts */}
                <div className="lg:col-span-5 space-y-3">
                  {[
                    { label: 'RPM', value: ecuConnected ? Math.round(telemetry.motorRpm).toString() : '0', unit: 'rpm' },
                    { label: 'Voltage', value: ecuConnected ? telemetry.packVoltageV.toFixed(1) : '0', unit: 'V' },
                    { label: 'Current', value: ecuConnected ? telemetry.batteryCurrentA.toFixed(1) : '0', unit: 'A' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-xl px-5 py-4 flex items-center justify-between"
                    >
                      <span className="text-xs font-medium text-[#64748B]">{item.label}</span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {item.value}
                        </span>
                        <span className="text-xs font-mono text-[#64748B]">{item.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Status, Fault Display & Interactive Gears */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-semibold text-[#0F172A]">Controller Status</div>
                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="text-[#64748B]">Fault Code:</span>
                      <span className="px-2 py-1 rounded bg-white border border-[#E2E6EC] tabular-nums">
                        {ecuConnected ? `0x${telemetry.faultCodeHex}` : '----'}
                      </span>
                      <span
                        className={`font-semibold ${
                          controllerStatusLabel === 'FAULT'
                            ? 'text-[#DC2626]'
                            : controllerStatusLabel === 'RUN'
                            ? 'text-[#059669]'
                            : 'text-[#475569]'
                        }`}
                      >
                        {controllerStatusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <fieldset className="border border-[#E2E6EC] rounded-xl p-4 space-y-2">
                      <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                        Fault Display
                      </legend>
                      {(
                        [
                          ['Hall Fault', telemetry.faults.hallFault],
                          ['Brake', telemetry.faults.brakeCut],
                          ['Motor hall', telemetry.faults.hallFault],
                          ['Undervoltage', telemetry.faults.undervoltage],
                          ['Overvoltage', telemetry.faults.overvoltage],
                          ['Overcurrent', telemetry.faults.overcurrent || telemetry.faults.bmsCutoff],
                          ['Controller Failure', telemetry.faults.controllerFailure || telemetry.faults.mcbTripped],
                          ['Out of control', telemetry.faults.throttleError],
                          ['Overheating', telemetry.faults.overheating],
                        ] as Array<[string, boolean]>
                      ).map(([lbl, active]) => (
                        <div key={lbl} className="flex items-center justify-between text-xs">
                          <span className="text-[#475569]">{lbl}</span>
                          <span
                            className={`font-mono font-semibold ${
                              ecuConnected && active ? 'text-[#DC2626]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {ecuConnected && active ? 'FAULT' : 'OK'}
                          </span>
                        </div>
                      ))}
                    </fieldset>

                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E6EC]">
                          <div className="text-[11px] text-[#64748B]">Controller temp</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                            {ecuConnected ? `${Math.round(telemetry.controllerTempC)} °C` : '--'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E6EC]">
                          <div className="text-[11px] text-[#64748B]">External temp</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-[#0F172A] mt-0.5">
                            {ecuConnected ? `${Math.round(telemetry.motorTempC)} °C` : '--'}
                          </div>
                        </div>
                      </div>

                      <FieldNum
                        label="Temp coefficient"
                        value={draftVotol.tempCoefficient}
                        activeVal={activeVotol.tempCoefficient}
                        dirty={dirtyKeys.has('tempCoefficient')}
                        min={-100}
                        max={100}
                        onChange={(v) => onUpdateDraft({ tempCoefficient: v })}
                      />

                      <fieldset className="border border-[#E2E6EC] rounded-xl p-3 space-y-2">
                        <legend className="px-2 text-xs font-semibold text-[#0F172A]">
                          Gears &amp; Status
                        </legend>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['L', 'M', 'H', 'S'] as GearMode[]).map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() => onInputChange({ gear: g })}
                              className={`py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors ${
                                inputs.gear === g
                                  ? 'bg-[#0F172A] border-[#0F172A] text-white'
                                  : 'bg-white border-[#E2E6EC] text-[#475569] hover:bg-[#F8FAFC]'
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                          {[
                            { label: 'R', on: inputs.gear === 'R', click: () => onInputChange({ gear: inputs.gear === 'R' ? 'M' : 'R' }) },
                            { label: 'P', on: inputs.parkMode, click: () => onInputChange({ parkMode: !inputs.parkMode }) },
                            { label: 'BRAKE', on: inputs.brakeActive, click: () => onInputChange({ brakeActive: !inputs.brakeActive }) },
                            { label: 'STAND', on: inputs.sideStandDown, click: () => onInputChange({ sideStandDown: !inputs.sideStandDown }) },
                            { label: 'THEFT', on: antitheftActive, click: () => setAntitheftActive((a) => !a) },
                            { label: 'REGEN', on: telemetry.regenActive, click: () => {} },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={item.click}
                              className={`py-1 text-center rounded border transition-colors ${
                                item.on
                                  ? 'bg-[#2563EB] border-[#2563EB] text-white font-semibold'
                                  : 'bg-white border-[#E2E6EC] text-[#64748B]'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------- PORT SETTINGS ---------------- */}
            {subTab === 'Port Settings' && (
              <div className="space-y-3">
                <p className="text-xs text-[#64748B]">
                  Atur fungsi 16 pin GPIO sesuai manual EM_V3: pilih <code className="font-mono bg-[#F1F5F9] px-1 rounded">PB9 = 11:single_wire_cc</code> untuk One-Lin speedometer atau <code className="font-mono bg-[#F1F5F9] px-1 rounded">13:hall_simulat_out</code> untuk Hall speedometer. Jangan lupa klik <strong>param write</strong>.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {draftVotol.ports.map((port) => {
                    const portDirty = dirtyKeys.has(`port_${port.pin}`);
                    return (
                      <fieldset
                        key={port.pin}
                        className={`border rounded-lg p-2.5 space-y-2 ${
                          portDirty ? 'border-[#2563EB] bg-[#EFF6FF]/60' : 'border-[#E2E6EC] bg-[#FAFBFD]'
                        }`}
                      >
                        <legend className="px-1.5 text-xs font-mono font-semibold text-[#0F172A]">
                          {port.pin}
                        </legend>
                        <div className="flex items-center justify-between text-[11px] text-[#475569]">
                          {(['io', 'sw', 'la'] as const).map((flag) => (
                            <label key={flag} className="inline-flex items-center gap-1 cursor-pointer uppercase font-mono">
                              <input
                                type="checkbox"
                                checked={port[flag]}
                                onChange={(e) => updatePortEntry(port.pin, { [flag]: e.target.checked })}
                                className="accent-[#2563EB]"
                              />
                              <span>{flag}</span>
                            </label>
                          ))}
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {(['F', 'C', 'U', 'D'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => updatePortEntry(port.pin, { mode: m })}
                              className={`py-0.5 text-[10px] font-mono rounded border ${
                                port.mode === m
                                  ? 'bg-[#0F172A] border-[#0F172A] text-white'
                                  : 'bg-white border-[#E2E6EC] text-[#64748B]'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                        <select
                          value={port.funcCode}
                          onChange={(e) => onUpdateDraftPort(port.pin, Number(e.target.value))}
                          className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white font-mono text-[11px]"
                        >
                          {VOTOL_GPIO_FUNCTIONS.map((f) => (
                            <option key={f.code} value={f.code}>
                              {f.code}:{f.label}
                            </option>
                          ))}
                        </select>
                      </fieldset>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Extended Drawer: Communication, Remote Control, Calibration & Download */}
          {drawerOpen && (
            <aside className="xl:w-[300px] shrink-0 border-t xl:border-t-0 xl:border-l border-[#E2E6EC] bg-[#F8FAFC] p-4 space-y-4">
              <div className="text-xs font-semibold text-[#0F172A]">
                Communication &amp; Download Set
              </div>

              {/* Remote Control */}
              <fieldset className="border border-[#E2E6EC] bg-white rounded-xl p-3.5 space-y-3">
                <legend className="px-1.5 text-xs font-medium text-[#475569]">
                  Remote Control
                </legend>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#475569]">Throttle</span>
                    <span className="font-mono tabular-nums text-[#0F172A]">
                      {telemetry.throttleVoltageV.toFixed(2)} V
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={inputs.throttleRawPct}
                    disabled={!remoteSwitch}
                    onChange={(e) =>
                      onInputChange({
                        throttleRawPct: Number(e.target.value),
                        throttleFaultMode: 'none',
                      })
                    }
                    className="w-full ev-slider ev-slider-accent disabled:opacity-40"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {(['L', 'M', 'H', 'S'] as GearMode[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => onInputChange({ gear: g })}
                        className={`py-1 text-xs font-mono rounded ${
                          inputs.gear === g ? 'bg-[#0F172A] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <FieldCheck label="Switch" checked={remoteSwitch} dirty={false} onChange={setRemoteSwitch} />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <FieldCheck label="Brake" checked={inputs.brakeActive} dirty={false} onChange={(v) => onInputChange({ brakeActive: v })} />
                  <FieldCheck label="Reverse" checked={inputs.gear === 'R'} dirty={false} onChange={(v) => onInputChange({ gear: v ? 'R' : 'M' })} />
                  <FieldCheck label="Lock" checked={inputs.parkMode} dirty={false} onChange={(v) => onInputChange({ parkMode: v })} />
                </div>
              </fieldset>

              {/* Calibration */}
              <fieldset className="border border-[#E2E6EC] bg-white rounded-xl p-3.5 space-y-2.5">
                <legend className="px-1.5 text-xs font-medium text-[#475569]">
                  Calibration
                </legend>
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldNum label="Vol cal" value={draftVotol.volCal} activeVal={activeVotol.volCal} dirty={dirtyKeys.has('volCal')} min={800} max={1500} onChange={(v) => onUpdateDraft({ volCal: v })} />
                  <FieldNum label="Cur cal" value={draftVotol.curCal} activeVal={activeVotol.curCal} dirty={dirtyKeys.has('curCal')} min={1} max={120} onChange={(v) => onUpdateDraft({ curCal: v })} />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="flex-1">
                    <FieldNum label="Weak flux" value={draftVotol.weakFluxCal} activeVal={activeVotol.weakFluxCal} dirty={dirtyKeys.has('weakFluxCal')} min={0} max={100} onChange={(v) => onUpdateDraft({ weakFluxCal: v })} />
                  </div>
                  <div className="pb-2">
                    <FieldCheck label="Show err" checked={showErrChecked} dirty={false} onChange={setShowErrChecked} />
                  </div>
                </div>
              </fieldset>

              {/* Firmware Download */}
              <fieldset className="border border-[#E2E6EC] bg-white rounded-xl p-3.5 space-y-2.5">
                <legend className="px-1.5 text-xs font-medium text-[#475569]">
                  Firmware BIN
                </legend>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => binInputRef.current?.click()}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-[#F8FAFC] hover:bg-[#F1F5F9] whitespace-nowrap"
                  >
                    open file
                  </button>
                  <input
                    type="text"
                    readOnly
                    value={binFileName}
                    placeholder="firmware.bin"
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs font-mono rounded-lg border border-[#E2E6EC] bg-[#FAFBFD]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSimulateDownload}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-[#F8FAFC] hover:bg-[#F1F5F9] whitespace-nowrap"
                  >
                    download
                  </button>
                  <div className="flex-1 h-7 rounded-lg border border-[#E2E6EC] bg-[#FAFBFD] px-2 flex items-center text-xs font-mono tabular-nums text-[#0F172A]">
                    {downloadPct !== null ? `${downloadPct}%` : '—'}
                  </div>
                </div>
              </fieldset>
            </aside>
          )}
        </div>

        {/* ==================== PERSISTENT EM_V3 BOTTOM ACTION BAR ==================== */}
        <div className="border-t border-[#E2E6EC] bg-[#F8FAFC] px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          {/* Left: PORT / OPEN / conect / research */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
              <span className="font-mono">PORT:</span>
              <select
                value={comPort}
                onChange={(e) => setComPort(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-mono text-xs"
              >
                {['COM1', 'COM3', 'COM4', 'COM10', 'COM11'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleOpenToggle}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                portOpen
                  ? 'bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9]'
                  : 'bg-[#0F172A] border-[#0F172A] text-white'
              }`}
            >
              {portOpen ? 'CLOSE' : 'OPEN'}
            </button>
            <button
              type="button"
              onClick={handleConnectToggle}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                ecuConnected
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]'
                  : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              {ecuConnected ? 'disconnect' : 'conect'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSuccessCount((c) => c + 1);
                showNotice('info', `Scan port selesai: ${comPort} ditemukan (Virtual ${activeVotol.model}).`);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F1F5F9] text-[#475569] whitespace-nowrap"
            >
              research
            </button>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums ml-1">
              ok:{successCount} · err:{errorCount}
            </span>
          </div>

          {/* Right: Primary Action Group (import prarm · save prarm · param write) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => iniInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F172A] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>import prarm</span>
            </button>

            <button
              type="button"
              onClick={handleSavePrarmClick}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F172A] transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>save prarm</span>
            </button>

            <button
              type="button"
              onClick={handleParamWrite}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                isDirty
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs'
                  : 'bg-[#0F172A] hover:bg-[#1E293B] text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isDirty ? `param write (${pendingDiffs.length})` : 'param write'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldNum({
  label,
  value,
  activeVal,
  dirty,
  min,
  max,
  step = 1,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  activeVal: number;
  dirty: boolean;
  min: number;
  max: number;
  step?: number;
  hint?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="space-y-1 block">
      <span className="text-xs font-medium text-[#334155] flex items-center justify-between gap-1">
        <span className="truncate">{label}</span>
        {dirty && (
          <span className="text-[10px] font-mono text-[#2563EB] shrink-0">
            aktif: {activeVal}
          </span>
        )}
      </span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className={`w-full px-2.5 py-2 rounded-lg border font-mono text-xs tabular-nums focus:outline-none focus:border-[#2563EB] ${
          dirty
            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
            : 'border-[#CBD5E1] bg-white text-[#0F172A]'
        }`}
      />
      {hint && <span className="text-[11px] text-[#64748B] block">{hint}</span>}
    </label>
  );
}

function CompactNum({
  value,
  dirty,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number;
  dirty: boolean;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n)) onChange(n);
      }}
      className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs tabular-nums focus:outline-none focus:border-[#2563EB] ${
        dirty
          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
          : 'border-[#CBD5E1] bg-white text-[#0F172A]'
      }`}
    />
  );
}

function FieldSelect({
  label,
  value,
  activeHint,
  dirty,
  options,
  onChange,
}: {
  label: string;
  value: string;
  activeHint: string;
  dirty: boolean;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  return (
    <label className="space-y-1 block">
      <span className="text-xs font-medium text-[#334155] flex items-center justify-between gap-1">
        <span>{label}</span>
        {dirty && (
          <span className="text-[10px] font-mono text-[#2563EB] shrink-0">
            aktif: {activeHint}
          </span>
        )}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2.5 py-2 rounded-lg border font-mono text-xs focus:outline-none focus:border-[#2563EB] ${
          dirty
            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
            : 'border-[#CBD5E1] bg-white text-[#0F172A]'
        }`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </label>
  );
}

function FieldCheck({
  label,
  checked,
  dirty,
  onChange,
}: {
  label: string;
  checked: boolean;
  dirty: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 text-xs cursor-pointer rounded-md px-1.5 py-1 -mx-1.5 ${
        dirty ? 'bg-[#EFF6FF] text-[#1E3A8A] font-medium' : 'text-[#334155]'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[#2563EB] w-3.5 h-3.5"
      />
      <span>{label}</span>
    </label>
  );
}
