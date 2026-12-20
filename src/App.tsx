import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  Download,
  KeyRound,
  Pause,
  Play,
  Power,
  RotateCcw,
} from 'lucide-react';
import { CockpitControls } from './components/CockpitControls';
import { ComponentInspector } from './components/ComponentInspector';
import { DynoCharts } from './components/DynoCharts';
import { MidCluster } from './components/MidCluster';
import { PowertrainSchematic } from './components/PowertrainSchematic';
import { SerialBridgeView } from './components/SerialBridgeView';
import { SpecsView } from './components/SpecsView';
import { VotolTunerView } from './components/VotolTunerView';
import {
  createDefaultVotolParams,
  MOTOR_SPECS,
  VOTOL_GPIO_FUNCTIONS,
} from './data/specs';
import type {
  AppTab,
  HistoryPoint,
  MotorId,
  SelectedComponentId,
  TelemetryState,
  VehicleInputs,
  VotolParams,
  VotolProfile,
} from './types/ev';
import { createInitialTelemetry, stepSimulation } from './utils/physics';
import {
  diffVotolParams,
  downloadTextFile,
  serializeVotolIni,
} from './utils/votolProtocol';

const STORAGE_KEY = 'evlab_votol_state_v1';
const PROFILES_KEY = 'evlab_votol_profiles_v1';

function mergeWithDefaults(parsed: Partial<VotolParams>, motorId: MotorId = 'qs2000'): VotolParams {
  const defaults = createDefaultVotolParams(motorId);
  const mergedPorts = defaults.ports.map((dp) => {
    const existing = parsed.ports?.find((p) => p.pin === dp.pin);
    return existing ? { ...dp, ...existing } : dp;
  });
  return { ...defaults, ...parsed, ports: mergedPorts };
}

function loadSavedVotol(): VotolParams | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VotolParams>;
    return mergeWithDefaults(parsed, 'qs2000');
  } catch {
    return null;
  }
}

function loadSavedProfiles(): VotolProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      params: mergeWithDefaults(item.params || {}, item.motorId || 'qs2000'),
    }));
  } catch {
    return [];
  }
}

function cloneParams(p: VotolParams): VotolParams {
  return { ...p, ports: p.ports.map((port) => ({ ...port })) };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('simulasi');
  const [motorId, setMotorId] = useState<MotorId>('qs2000');
  const [selectedNode, setSelectedNode] = useState<SelectedComponentId>('controller');
  const [running, setRunning] = useState(true);

  // Active (committed) controller parameters used by physics simulation & schematic
  const [votol, setVotol] = useState<VotolParams>(
    () => loadSavedVotol() ?? createDefaultVotolParams('qs2000'),
  );
  // Draft (staged) parameters edited in Votol EM_V3 tab — only applied when user clicks "param write"
  const [draftVotol, setDraftVotol] = useState<VotolParams>(() => cloneParams(votol));
  const [lastWriteTime, setLastWriteTime] = useState<string | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<VotolProfile[]>(() => loadSavedProfiles());

  const [inputs, setInputs] = useState<VehicleInputs>({
    mcbOn: true,
    mcbRatingA: 80,
    ignitionOn: true,
    charging: false,
    chargeCurrentA: 4.8,
    throttleRawPct: 0,
    throttleFaultMode: 'none',
    gear: 'M',
    brakeActive: false,
    sideStandDown: false,
    parkMode: false,
    lowVoltage: {
      headlight: 'low',
      turnSignal: 'off',
      hornPressed: false,
      usbCharging: false,
    },
    roadGradePct: 0,
    totalMassKg: 155,
    reductionRatio: 4.7,
    wheelInches: 12,
    ambientTempC: 28,
  });

  const [telemetry, setTelemetry] = useState<TelemetryState>(() => createInitialTelemetry(28));
  const [history, setHistory] = useState<HistoryPoint[]>([]);

  // Persist committed Votol config to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(votol));
    } catch {
      // ignore storage quota
    }
  }, [votol]);

  // Persist saved profile slots to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(savedProfiles));
    } catch {
      // ignore storage quota
    }
  }, [savedProfiles]);

  const motor = MOTOR_SPECS[motorId];

  // Differences between active controller and staged draft editor
  const pendingDiffs = useMemo(() => diffVotolParams(votol, draftVotol), [votol, draftVotol]);

  // Keep fresh refs for the simulation timer so we never restart the interval on slider drags
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const votolRef = useRef(votol);
  votolRef.current = votol;
  const motorRef = useRef(motor);
  motorRef.current = motor;
  const simTimeRef = useRef(0);
  const histTickRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const dt = 0.05; // 50ms fixed physics step (20Hz)
    const timer = window.setInterval(() => {
      simTimeRef.current += dt;
      setTelemetry((prev) => {
        const next = stepSimulation(
          prev,
          inputsRef.current,
          votolRef.current,
          motorRef.current,
          dt,
          simTimeRef.current,
        );
        histTickRef.current += 1;
        if (histTickRef.current % 10 === 0) {
          // Sample every 0.5s => 60 points = 30s rolling window
          const pt: HistoryPoint = {
            t: simTimeRef.current,
            speedKph: next.speedKph,
            batteryCurrentA: next.batteryCurrentA,
            packVoltageV: next.packVoltageV,
            powerW: next.dcPowerW,
          };
          setHistory((h) => [...h, pt].slice(-60));
        }
        return next;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [running]);

  const updateInputs = useCallback((patch: Partial<VehicleInputs>) => {
    setInputs((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateLowVoltage = useCallback((patch: Partial<VehicleInputs['lowVoltage']>) => {
    setInputs((prev) => ({ ...prev, lowVoltage: { ...prev.lowVoltage, ...patch } }));
  }, []);

  // Updates ONLY the staged draft inside Votol EM_V3 tab
  const updateDraftVotol = useCallback((patch: Partial<VotolParams>) => {
    setDraftVotol((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateDraftPort = useCallback((pin: string, funcCode: number) => {
    const fn = VOTOL_GPIO_FUNCTIONS.find((f) => f.code === funcCode);
    setDraftVotol((prev) => {
      const ports = prev.ports.map((p) =>
        p.pin === pin ? { ...p, funcCode, funcName: fn?.label ?? 'empty_func' } : p,
      );
      const speedoOutput =
        pin === 'PB9' && funcCode === 13
          ? 'hall'
          : pin === 'PB9' && funcCode === 11
          ? 'one-lin'
          : prev.speedoOutput;
      return { ...prev, ports, speedoOutput };
    });
  }, []);

  // Commit draft -> active controller (triggered exclusively by "param write" button)
  const commitDraftToController = useCallback(() => {
    setVotol(cloneParams(draftVotol));
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour12: false });
    setLastWriteTime(timeStr);
  }, [draftVotol]);

  // Discard draft changes -> revert back to active controller values
  const discardDraftChanges = useCallback(() => {
    setDraftVotol(cloneParams(votol));
  }, [votol]);

  // Apply external patch from Serial Bridge directly to both active & draft
  const applySerialVotolPatch = useCallback((patch: Partial<VotolParams>) => {
    setVotol((prev) => ({ ...prev, ...patch }));
    setDraftVotol((prev) => ({ ...prev, ...patch }));
  }, []);

  // Save named profile into localStorage
  const handleSaveProfile = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const now = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      setSavedProfiles((prev) => {
        const existingIdx = prev.findIndex((p) => p.name.toLowerCase() === trimmed.toLowerCase());
        const entry: VotolProfile = {
          id: existingIdx >= 0 ? prev[existingIdx].id : `prof_${Date.now()}`,
          name: trimmed,
          savedAt: now,
          motorId,
          params: cloneParams(draftVotol),
        };
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = entry;
          return next;
        }
        return [entry, ...prev].slice(0, 12);
      });
    },
    [draftVotol, motorId],
  );

  const handleLoadProfileToDraft = useCallback((profile: VotolProfile) => {
    setDraftVotol(cloneParams(profile.params));
  }, []);

  const handleDeleteProfile = useCallback((id: string) => {
    setSavedProfiles((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const switchMotor = (nextId: MotorId) => {
    setMotorId(nextId);
    const nextMotor = MOTOR_SPECS[nextId];
    setVotol((prev) => ({ ...prev, polePairs: nextMotor.polePairs }));
    setDraftVotol((prev) => ({ ...prev, polePairs: nextMotor.polePairs }));
    setInputs((prev) => ({
      ...prev,
      reductionRatio: nextMotor.defaultReductionRatio,
    }));
  };

  const resetSimulation = () => {
    setTelemetry(createInitialTelemetry(inputs.ambientTempC));
    setHistory([]);
    simTimeRef.current = 0;
    setInputs((prev) => ({
      ...prev,
      throttleRawPct: 0,
      throttleFaultMode: 'none',
      brakeActive: false,
      charging: false,
    }));
  };

  const handleExportIni = (source: 'draft' | 'active' = 'active') => {
    const target = source === 'draft' ? draftVotol : votol;
    const ini = serializeVotolIni(target, motor.name);
    downloadTextFile(`votol_${target.model}_${motor.id}.ini`, ini);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0F172A]">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-[#E2E6EC] sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('simulasi')}
            className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            EVLab Votol
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar">
            {(
              [
                ['simulasi', 'Simulasi'],
                ['votol', pendingDiffs.length > 0 ? `Votol EM_V3 (${pendingDiffs.length})` : 'Votol EM_V3'],
                ['serial', 'Koneksi Serial'],
                ['spesifikasi', 'Spesifikasi'],
              ] as Array<[AppTab, string]>
            ).map(([id, label]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`text-sm font-medium py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0F172A] border-[#2563EB]'
                      : 'text-[#64748B] border-transparent hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={() => handleExportIni(pendingDiffs.length > 0 ? 'draft' : 'active')}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor .INI</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {activeTab === 'simulasi' && (
          <>
            {pendingDiffs.length > 0 && (
              <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#1E3A8A]">
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>
                    Ada <strong>{pendingDiffs.length} perubahan parameter</strong> di tab Votol EM_V3 yang belum di-<strong>param write</strong> ke simulasi.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('votol')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline cursor-pointer whitespace-nowrap"
                >
                  Buka Votol EM_V3
                </button>
              </div>
            )}

            {/* Workspace Control Ribbon (outside header, keeps top bar clean) */}
            <div className="bg-white border border-[#E2E6EC] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              {/* Left: Hardware selector + quiet metadata */}
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                  {(['qs2000', 'azn2000'] as MotorId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => switchMotor(id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        motorId === id
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {MOTOR_SPECS[id].shortName}
                    </button>
                  ))}
                </div>
                <span className="hidden xl:inline text-xs text-[#64748B]">
                  Phylion 7224B · Votol EM-100-2-GTS · Busbar aktif {votol.busbarCurrentA}A · {motor.polePairs} pole pairs
                </span>
              </div>

              {/* Right: Quick Master Power & Playback Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateInputs({ mcbOn: !inputs.mcbOn })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    telemetry.faults.mcbTripped
                      ? 'bg-[#DC2626] border-[#DC2626] text-white'
                      : inputs.mcbOn
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      : 'bg-white border-[#E2E6EC] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{telemetry.faults.mcbTripped ? 'MCB TRIP' : inputs.mcbOn ? 'MCB ON' : 'MCB OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateInputs({ ignitionOn: !inputs.ignitionOn })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    inputs.ignitionOn
                      ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#C2410C]'
                      : 'bg-white border-[#E2E6EC] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{inputs.ignitionOn ? 'Kontak ON' : 'Kontak OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateInputs({ charging: !inputs.charging })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    inputs.charging
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                      : 'bg-white border-[#E2E6EC] text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <BatteryCharging className="w-3.5 h-3.5" />
                  <span>{inputs.charging ? 'Charging ON' : 'Charger'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#0F172A] transition-colors whitespace-nowrap"
                >
                  {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{running ? 'Jeda' : 'Lanjut'}</span>
                </button>

                <button
                  type="button"
                  onClick={resetSimulation}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white hover:bg-[#F8FAFC] text-[#475569] transition-colors whitespace-nowrap"
                  aria-label="Reset Simulasi"
                  title="Reset Simulasi"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Balanced 2-Zone Sandbox Layout (65% Stage / 35% Cockpit) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left / Main Stage */}
              <div className="lg:col-span-8 space-y-5">
                <PowertrainSchematic
                  inputs={inputs}
                  telemetry={telemetry}
                  motor={motor}
                  votol={votol}
                  selected={selectedNode}
                  onSelect={setSelectedNode}
                  onToggleMcb={() => updateInputs({ mcbOn: !inputs.mcbOn })}
                  onToggleIgnition={() => updateInputs({ ignitionOn: !inputs.ignitionOn })}
                />

                <ComponentInspector
                  selected={selectedNode}
                  inputs={inputs}
                  telemetry={telemetry}
                  motor={motor}
                  votol={votol}
                  onChange={updateInputs}
                />

                <DynoCharts
                  motor={motor}
                  votol={votol}
                  gear={inputs.gear}
                  telemetry={telemetry}
                  history={history}
                />
              </div>

              {/* Right / MID Dashboard & Controls */}
              <div className="lg:col-span-4 space-y-4">
                <MidCluster inputs={inputs} telemetry={telemetry} />
                <CockpitControls
                  inputs={inputs}
                  telemetry={telemetry}
                  votol={votol}
                  onChange={updateInputs}
                  onLowVoltageChange={updateLowVoltage}
                />
              </div>
            </div>
          </>
        )}

        {activeTab === 'votol' && (
          <VotolTunerView
            activeVotol={votol}
            draftVotol={draftVotol}
            pendingDiffs={pendingDiffs}
            lastWriteTime={lastWriteTime}
            savedProfiles={savedProfiles}
            motor={motor}
            telemetry={telemetry}
            inputs={inputs}
            onUpdateDraft={updateDraftVotol}
            onUpdateDraftPort={updateDraftPort}
            onCommitWrite={commitDraftToController}
            onDiscardDraft={discardDraftChanges}
            onSaveProfile={handleSaveProfile}
            onLoadProfile={handleLoadProfileToDraft}
            onDeleteProfile={handleDeleteProfile}
            onInputChange={updateInputs}
            onResetDraft={() => setDraftVotol(createDefaultVotolParams(motorId))}
            onExportIni={() => handleExportIni('draft')}
          />
        )}

        {activeTab === 'serial' && (
          <SerialBridgeView
            telemetry={telemetry}
            votol={votol}
            gear={inputs.gear}
            onApplyVotolPatch={applySerialVotolPatch}
          />
        )}

        {activeTab === 'spesifikasi' && <SpecsView />}
      </main>
    </div>
  );
}
