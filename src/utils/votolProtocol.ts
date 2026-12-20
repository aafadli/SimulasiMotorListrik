import type { GearMode, SerialLogEntry, TelemetryState, VotolParams } from '../types/ev';

/** Format byte array to uppercase spaced HEX string. */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

/** Parse hex string like "C9 14 02 ..." into Uint8Array. */
export function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 0 || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Standard Votol EM_V3 24-byte frame XOR checksum over bytes 0..21 (byte 22 = XOR, byte 23 = 0x0D). */
export function computeVotolChecksum(frame: Uint8Array): number {
  let x = 0;
  const limit = Math.min(22, frame.length);
  for (let i = 0; i < limit; i++) {
    x ^= frame[i];
  }
  return x & 0xff;
}

/** Build a standard 24-byte Votol EM_V3 Telemetry Display Request frame (Host -> Controller). */
export function buildVotolTelemetryRequestFrame(): Uint8Array {
  // C9 14 02 53 48 4F 57 00 ... 0D ("SHOW" request in Votol EM protocol)
  const frame = new Uint8Array(24);
  frame[0] = 0xc9;
  frame[1] = 0x14;
  frame[2] = 0x02;
  frame[3] = 0x53; // 'S'
  frame[4] = 0x48; // 'H'
  frame[5] = 0x4f; // 'O'
  frame[6] = 0x57; // 'W'
  frame[22] = computeVotolChecksum(frame);
  frame[23] = 0x0d;
  return frame;
}

/** Build a 24-byte Votol EM_V3 Display Telemetry Response frame (Controller -> Host). */
export function buildVotolTelemetryResponseFrame(
  telemetry: TelemetryState,
  gear: GearMode,
): Uint8Array {
  const frame = new Uint8Array(24);
  frame[0] = 0xc0;
  frame[1] = 0x14;
  frame[2] = 0x0d;
  frame[3] = 0x59;
  frame[4] = 0x42;

  // Pack Voltage (×10, big-endian uint16)
  const v10 = Math.max(0, Math.min(1500, Math.round(telemetry.packVoltageV * 10)));
  frame[5] = (v10 >> 8) & 0xff;
  frame[6] = v10 & 0xff;

  // Battery Current (×10, signed int16 big-endian)
  const i10 = Math.max(-1000, Math.min(3000, Math.round(telemetry.batteryCurrentA * 10)));
  const iUnsigned = i10 < 0 ? 0x10000 + i10 : i10;
  frame[7] = (iUnsigned >> 8) & 0xff;
  frame[8] = iUnsigned & 0xff;

  // Fault flags byte (matches EM_V3 Display status bits)
  let faultByte = 0;
  if (telemetry.faults.hallFault) faultByte |= 0x01;
  if (telemetry.faults.brakeCut) faultByte |= 0x02;
  if (telemetry.faults.throttleError) faultByte |= 0x04;
  if (telemetry.faults.undervoltage) faultByte |= 0x08;
  if (telemetry.faults.overvoltage) faultByte |= 0x10;
  if (telemetry.faults.overcurrent || telemetry.faults.bmsCutoff) faultByte |= 0x20;
  if (telemetry.faults.overheating) faultByte |= 0x80;
  frame[10] = faultByte;

  // RPM (signed int16 big-endian)
  const rpmInt = Math.max(-500, Math.min(10000, Math.round(telemetry.motorRpm)));
  const rpmU = rpmInt < 0 ? 0x10000 + rpmInt : rpmInt;
  frame[14] = (rpmU >> 8) & 0xff;
  frame[15] = rpmU & 0xff;

  // Controller Temp (+50 offset in Votol protocol)
  frame[16] = Math.max(0, Math.min(255, Math.round(telemetry.controllerTempC + 50)));
  // External / Motor Temp (+50 offset)
  frame[17] = Math.max(0, Math.min(255, Math.round(telemetry.motorTempC + 50)));

  // Gear status bits
  const gearCode = gear === 'L' ? 0 : gear === 'M' ? 1 : gear === 'H' ? 2 : gear === 'S' ? 3 : 4;
  frame[20] =
    (gearCode & 0x07) |
    (telemetry.regenActive ? 0x08 : 0) |
    (telemetry.sideStandLock ? 0x10 : 0) |
    (telemetry.faults.brakeCut ? 0x20 : 0);

  // SOC %
  frame[21] = Math.max(0, Math.min(100, Math.round(telemetry.socPct)));

  frame[22] = computeVotolChecksum(frame);
  frame[23] = 0x0d;
  return frame;
}

/** Build a 24-byte Votol EM_V3 Parameter Summary ACK frame. */
export function buildVotolParamAckFrame(params: VotolParams): Uint8Array {
  const frame = new Uint8Array(24);
  frame[0] = 0xc0;
  frame[1] = 0x14;
  frame[2] = 0x05;
  frame[3] = 0x4f; // 'O'
  frame[4] = 0x4b; // 'K'
  frame[5] = params.batteryVoltageV & 0xff;
  frame[6] = Math.round(params.overvoltageV) & 0xff;
  frame[7] = Math.round(params.undervoltageV) & 0xff;
  frame[8] = Math.round(params.softUndervoltageV) & 0xff;
  frame[9] = Math.round(params.busbarCurrentA) & 0xff;
  frame[10] = (Math.round(params.phaseCurrentParam) >> 8) & 0xff;
  frame[11] = Math.round(params.phaseCurrentParam) & 0xff;
  frame[12] = Math.round(params.sportCurrentLimitA) & 0xff;
  frame[13] = (Math.round(params.sportFluxWeakening) >> 8) & 0xff;
  frame[14] = Math.round(params.sportFluxWeakening) & 0xff;
  frame[15] = params.lowSpeedLowPct & 0xff;
  frame[16] = params.midSpeedLowPct & 0xff;
  frame[17] = params.highSpeedLowPct & 0xff;
  frame[18] = params.polePairs & 0xff;
  frame[19] = params.ebsRatioPct & 0xff;
  frame[22] = computeVotolChecksum(frame);
  frame[23] = 0x0d;
  return frame;
}

/** Decode an incoming frame from EM_V3 host app & generate appropriate response. */
export function handleIncomingVotolFrame(
  rx: Uint8Array,
  telemetry: TelemetryState,
  params: VotolParams,
  gear: GearMode,
): { summary: string; checksumOk: boolean; response?: Uint8Array; updatedParams?: Partial<VotolParams> } {
  const checksumOk =
    rx.length >= 24 && rx[23] === 0x0d && computeVotolChecksum(rx) === rx[22];

  // Telemetry poll ("SHOW" / C9 14 02)
  if (rx[0] === 0xc9 && rx[1] === 0x14 && rx[2] === 0x02) {
    return {
      summary: 'Poll Telemetri EM_V3 (SHOW) -> kirim RPM/V/A/Temp/Gear',
      checksumOk,
      response: buildVotolTelemetryResponseFrame(telemetry, gear),
    };
  }

  // Param read/handshake (C9 14 05 / C9 14 01)
  if (rx[0] === 0xc9 && rx[1] === 0x14 && (rx[2] === 0x01 || rx[2] === 0x05)) {
    return {
      summary: 'Permintaan Handshake / Baca Parameter EM_V3',
      checksumOk,
      response: buildVotolParamAckFrame(params),
    };
  }

  // Param write frame (C9 14 0A) — safely apply valid subset
  if (rx[0] === 0xc9 && rx[1] === 0x14 && rx[2] === 0x0a && rx.length >= 24) {
    const patch: Partial<VotolParams> = {};
    if (rx[9] >= 20 && rx[9] <= 150) patch.busbarCurrentA = rx[9];
    if (rx[15] >= 20 && rx[15] <= 100) patch.lowSpeedLowPct = rx[15];
    if (rx[16] >= 30 && rx[16] <= 100) patch.midSpeedLowPct = rx[16];
    if (rx[17] >= 40 && rx[17] <= 120) patch.highSpeedLowPct = rx[17];
    if (rx[18] >= 2 && rx[18] <= 40) patch.polePairs = rx[18];
    if (rx[19] >= 0 && rx[19] <= 70) patch.ebsRatioPct = rx[19];
    return {
      summary: `Param Write diterima (Busbar ${rx[9]}A, L/M/H ${rx[15]}/${rx[16]}/${rx[17]}%)`,
      checksumOk,
      response: buildVotolParamAckFrame({ ...params, ...patch }),
      updatedParams: patch,
    };
  }

  // Fallback telemetry echo so any EM_V3 connect probe gets answered
  if (rx.length >= 2) {
    return {
      summary: `Frame tidak dikenal (header ${rx[0].toString(16).toUpperCase()} ${rx[1].toString(16).toUpperCase()})`,
      checksumOk,
    };
  }

  return { summary: 'Byte fragmen masuk (<24 byte)', checksumOk: false };
}

/** Export current Votol configuration to an EM_V3-compatible INI text file. */
export function serializeVotolIni(params: VotolParams, motorName: string): string {
  const lines: string[] = [
    '; EVLab Votol EM_V3-EMsport-SIA-1 Configuration File',
    `; Hardware: Phylion 7224B + Votol EM-100-2-GTS + ${motorName}`,
    `[Connection]`,
    `Baudrate=${params.baudrate}`,
    `CANEnable=${params.canEnable ? 1 : 0}`,
    '',
    `[BasicSettings]`,
    `Model=${params.model}`,
    `BatteryVoltage=${params.batteryVoltageV}`,
    `Overvoltage=${params.overvoltageV}`,
    `Undervoltage=${params.undervoltageV}`,
    `SoftUndervoltage=${params.softUndervoltageV}`,
    `UndervoltageVariation=${params.undervoltageVariationV}`,
    `BusbarCurrent=${params.busbarCurrentA}`,
    `PhaseCurrent=${params.phaseCurrentParam}`,
    `ThrottleLowProtect=${params.throttleLowProtectV.toFixed(2)}`,
    `ThrottleStart=${params.throttleStartV.toFixed(2)}`,
    `ThrottleEnd=${params.throttleEndV.toFixed(2)}`,
    `ThrottleHighProtect=${params.throttleHighProtectV.toFixed(2)}`,
    `StartTorque=${params.startTorque}`,
    `CombinativeTorque=${params.combinativeTorque}`,
    `RateOfRise=${params.rateOfRise}`,
    `RateOfDecline=${params.rateOfDecline}`,
    `ExtTempStart=${params.extTempStartC}`,
    `ExtTempOver=${params.extTempOverC}`,
    `ExtTempRecovery=${params.extTempRecoveryC}`,
    `ExtTempMax=${params.extTempMaxC}`,
    '',
    `[Page2_SpeedSport]`,
    `SportCurrentLimit=${params.sportCurrentLimitA}`,
    `SportFluxWeakening=${params.sportFluxWeakening}`,
    `SportFluxWeakening2=${params.sportFluxWeakening2}`,
    `SportAutoLogout=${params.sportAutoLogout ? 1 : 0}`,
    `SportLogoutTime=${params.sportLogoutTimeS}`,
    `SportRecoveryTime=${params.sportRecoveryTimeS}`,
    `FluxWeakeningComp=${params.fluxWeakeningComp}`,
    `LowSpeedLow=${params.lowSpeedLowPct}`,
    `LowSpeedHigh=${params.lowSpeedHighPct}`,
    `MidSpeedLow=${params.midSpeedLowPct}`,
    `MidSpeedHigh=${params.midSpeedHighPct}`,
    `HighSpeedLow=${params.highSpeedLowPct}`,
    `HighSpeedHigh=${params.highSpeedHighPct}`,
    `MidFluxWeakening=${params.midFluxWeakening}`,
    `MidFluxWeakening2=${params.midFluxWeakening2}`,
    `HighFluxWeakening=${params.highFluxWeakening}`,
    `HighFluxWeakening2=${params.highFluxWeakening2}`,
    `ThreeSpeedType=${params.threeSpeedType}`,
    `DefaultGear=${params.defaultGear}`,
    `SoftStartEnabled=${params.softStartEnabled ? 1 : 0}`,
    `SoftStartGrade=${params.softStartGrade}`,
    `HHCEnabled=${params.hhcEnabled ? 1 : 0}`,
    `HDCEnabled=${params.hdcEnabled ? 1 : 0}`,
    `HDCLowestSpeed=${params.hdcLowestSpeed}`,
    `SpeedLimitEnabled=${params.speedLimitEnabled ? 1 : 0}`,
    `SpeedLimitRatio=${params.speedLimitRatioPct}`,
    '',
    `[Page3_Motor]`,
    `PolePairs=${params.polePairs}`,
    `HallShiftAngle=${params.hallShiftAngleDeg}`,
    `ExchangeHallYB=${params.exchangeHallYellowBlue ? 1 : 0}`,
    `ExchangePhaseBG=${params.exchangePhaseBlueGreen ? 1 : 0}`,
    `MotorType=${params.motorType}`,
    `SpeedoOutput=${params.speedoOutput}`,
    `ReverseSpeedLimit=${params.reverseSpeedLimitPct}`,
    `EBSRatio=${params.ebsRatioPct}`,
    `LowBrake=${params.lowBrake ? 1 : 0}`,
    `SecureBoot=${params.secureBoot ? 1 : 0}`,
    `MovingBooster=${params.movingBooster ? 1 : 0}`,
    `MovingBoosterSpeed=${params.movingBoosterSpeedPct}`,
    `MovingBoosterTorque=${params.movingBoosterTorque}`,
    `CruiseEnabled=${params.cruiseEnabled ? 1 : 0}`,
    `DoubleVoltage=${params.doubleVoltage ? 1 : 0}`,
    `DoubleVoltageDefault=${params.doubleVoltageDefault}`,
    '',
    `[Calibration]`,
    `TempCoefficient=${params.tempCoefficient}`,
    `VolCal=${params.volCal}`,
    `CurCal=${params.curCal}`,
    `WeakFluxCal=${params.weakFluxCal}`,
    '',
    `[PortSettings]`,
    ...params.ports.map(
      (p) =>
        `${p.pin}=${p.funcCode}:${p.funcName}:${p.io ? 1 : 0}:${p.sw ? 1 : 0}:${p.la ? 1 : 0}:${p.mode}`,
    ),
  ];
  return lines.join('\r\n');
}

/** Parse an imported .INI file back into a VotolParams partial object. */
export function parseVotolIni(
  text: string,
  basePorts?: VotolParams['ports'],
): { patch: Partial<VotolParams>; loadedCount: number } {
  const kv: Record<string, string> = {};
  const portEntries: Record<string, string> = {};
  let section = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim().toLowerCase();
      continue;
    }
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim();
    if (section === 'portsettings') {
      portEntries[k] = v;
    } else {
      kv[k.toLowerCase()] = v;
    }
  }

  const num = (key: string): number | undefined => {
    const v = kv[key.toLowerCase()];
    if (v === undefined) return undefined;
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  };
  const bool = (key: string): boolean | undefined => {
    const v = kv[key.toLowerCase()];
    if (v === undefined) return undefined;
    return v === '1' || v.toLowerCase() === 'true';
  };

  const out: Partial<VotolParams> = {};
  let loadedCount = 0;
  const assign = <K extends keyof VotolParams>(key: K, val: VotolParams[K] | undefined) => {
    if (val !== undefined) {
      out[key] = val;
      loadedCount += 1;
    }
  };

  const baud = num('Baudrate');
  if (baud === 115200 || baud === 57600 || baud === 9600) assign('baudrate', baud);
  assign('canEnable', bool('CANEnable'));

  if (kv['model'] === 'EM-100' || kv['model'] === 'EM-100S' || kv['model'] === 'EM-150') {
    assign('model', kv['model']);
  }
  const bv = num('BatteryVoltage');
  if (bv === 48 || bv === 60 || bv === 72 || bv === 84 || bv === 96) assign('batteryVoltageV', bv);
  assign('overvoltageV', num('Overvoltage'));
  assign('undervoltageV', num('Undervoltage'));
  assign('softUndervoltageV', num('SoftUndervoltage'));
  assign('undervoltageVariationV', num('UndervoltageVariation'));
  assign('busbarCurrentA', num('BusbarCurrent'));
  assign('phaseCurrentParam', num('PhaseCurrent'));
  assign('throttleLowProtectV', num('ThrottleLowProtect'));
  assign('throttleStartV', num('ThrottleStart'));
  assign('throttleEndV', num('ThrottleEnd'));
  assign('throttleHighProtectV', num('ThrottleHighProtect'));
  assign('startTorque', num('StartTorque'));
  assign('combinativeTorque', num('CombinativeTorque'));
  assign('rateOfRise', num('RateOfRise'));
  assign('rateOfDecline', num('RateOfDecline'));
  assign('extTempStartC', num('ExtTempStart'));
  assign('extTempOverC', num('ExtTempOver'));
  assign('extTempRecoveryC', num('ExtTempRecovery'));
  assign('extTempMaxC', num('ExtTempMax'));

  assign('sportCurrentLimitA', num('SportCurrentLimit'));
  assign('sportFluxWeakening', num('SportFluxWeakening'));
  assign('sportFluxWeakening2', num('SportFluxWeakening2'));
  assign('sportAutoLogout', bool('SportAutoLogout'));
  assign('sportLogoutTimeS', num('SportLogoutTime'));
  assign('sportRecoveryTimeS', num('SportRecoveryTime'));
  assign('fluxWeakeningComp', num('FluxWeakeningComp'));
  assign('lowSpeedLowPct', num('LowSpeedLow'));
  assign('lowSpeedHighPct', num('LowSpeedHigh'));
  assign('midSpeedLowPct', num('MidSpeedLow'));
  assign('midSpeedHighPct', num('MidSpeedHigh'));
  assign('highSpeedLowPct', num('HighSpeedLow'));
  assign('highSpeedHighPct', num('HighSpeedHigh'));
  assign('midFluxWeakening', num('MidFluxWeakening'));
  assign('midFluxWeakening2', num('MidFluxWeakening2'));
  assign('highFluxWeakening', num('HighFluxWeakening'));
  assign('highFluxWeakening2', num('HighFluxWeakening2'));
  if (kv['threespeedtype'] === 'switch' || kv['threespeedtype'] === 'button') {
    assign('threeSpeedType', kv['threespeedtype']);
  }
  if (kv['defaultgear'] === 'L' || kv['defaultgear'] === 'M' || kv['defaultgear'] === 'H') {
    assign('defaultGear', kv['defaultgear']);
  }
  assign('softStartEnabled', bool('SoftStartEnabled'));
  assign('softStartGrade', num('SoftStartGrade'));
  assign('hhcEnabled', bool('HHCEnabled'));
  assign('hdcEnabled', bool('HDCEnabled'));
  assign('hdcLowestSpeed', num('HDCLowestSpeed'));
  assign('speedLimitEnabled', bool('SpeedLimitEnabled'));
  assign('speedLimitRatioPct', num('SpeedLimitRatio'));

  assign('polePairs', num('PolePairs'));
  assign('hallShiftAngleDeg', num('HallShiftAngle'));
  assign('exchangeHallYellowBlue', bool('ExchangeHallYB'));
  assign('exchangePhaseBlueGreen', bool('ExchangePhaseBG'));
  if (kv['motortype'] === 'surface' || kv['motortype'] === 'v-type') {
    assign('motorType', kv['motortype']);
  }
  if (kv['speedooutput'] === 'one-lin' || kv['speedooutput'] === 'hall') {
    assign('speedoOutput', kv['speedooutput']);
  }
  assign('reverseSpeedLimitPct', num('ReverseSpeedLimit'));
  assign('ebsRatioPct', num('EBSRatio'));
  assign('lowBrake', bool('LowBrake'));
  assign('secureBoot', bool('SecureBoot'));
  assign('movingBooster', bool('MovingBooster'));
  assign('movingBoosterSpeedPct', num('MovingBoosterSpeed'));
  assign('movingBoosterTorque', num('MovingBoosterTorque'));
  assign('cruiseEnabled', bool('CruiseEnabled'));
  assign('doubleVoltage', bool('DoubleVoltage'));
  if (kv['doublevoltagedefault'] === 'low' || kv['doublevoltagedefault'] === 'high') {
    assign('doubleVoltageDefault', kv['doublevoltagedefault']);
  }

  assign('tempCoefficient', num('TempCoefficient'));
  assign('volCal', num('VolCal'));
  assign('curCal', num('CurCal'));
  assign('weakFluxCal', num('WeakFluxCal'));

  if (basePorts && Object.keys(portEntries).length > 0) {
    let portChanged = false;
    const nextPorts = basePorts.map((bp) => {
      const raw = portEntries[bp.pin];
      if (!raw) return bp;
      const parts = raw.split(':');
      const code = Number(parts[0]);
      if (!Number.isFinite(code)) return bp;
      portChanged = true;
      loadedCount += 1;
      if (parts.length >= 6) {
        const modeRaw = parts[5];
        const mode = modeRaw === 'F' || modeRaw === 'C' || modeRaw === 'U' || modeRaw === 'D' ? modeRaw : bp.mode;
        return {
          ...bp,
          funcCode: code,
          funcName: parts[1] || bp.funcName,
          io: parts[2] === '1',
          sw: parts[3] === '1',
          la: parts[4] === '1',
          mode,
        };
      }
      const modeRaw = parts[3];
      const mode = modeRaw === 'F' || modeRaw === 'C' || modeRaw === 'U' || modeRaw === 'D' ? modeRaw : bp.mode;
      return {
        ...bp,
        funcCode: code,
        funcName: parts[1] || bp.funcName,
        io: parts[2] === '1',
        mode,
      };
    });
    if (portChanged) {
      out.ports = nextPorts;
    }
  }

  return { patch: out, loadedCount };
}

const PARAM_LABELS: Partial<Record<Exclude<keyof VotolParams, 'ports'>, string>> = {
  baudrate: 'Baudrate',
  canEnable: 'CAN Enable',
  model: 'Model ECU',
  batteryVoltageV: 'Battery Voltage (V)',
  overvoltageV: 'Overvoltage (V)',
  undervoltageV: 'Undervoltage (V)',
  softUndervoltageV: 'Soft Undervoltage (V)',
  undervoltageVariationV: 'Undervoltage Variation',
  busbarCurrentA: 'Busbar Current (A)',
  phaseCurrentParam: 'Phase Current',
  throttleLowProtectV: 'Throttle Low Protect (V)',
  throttleStartV: 'Throttle Start (V)',
  throttleEndV: 'Throttle End (V)',
  throttleHighProtectV: 'Throttle High Protect (V)',
  startTorque: 'Start Torque',
  combinativeTorque: 'Combinative Torque',
  rateOfRise: 'Rate of Rise',
  rateOfDecline: 'Rate of Decline',
  extTempStartC: 'Ext Temp Start (°C)',
  extTempOverC: 'Ext Temp Over (°C)',
  extTempRecoveryC: 'Ext Temp Recovery (°C)',
  extTempMaxC: 'Ext Temp Max (°C)',
  sportCurrentLimitA: 'Sport Current Limit (A)',
  sportFluxWeakening: 'Sport Flux-Weakening #1',
  sportFluxWeakening2: 'Sport Flux-Weakening #2',
  sportAutoLogout: 'Sport Auto Logout',
  sportLogoutTimeS: 'Sport Logout Time (s)',
  sportRecoveryTimeS: 'Sport Recovery Time (s)',
  fluxWeakeningComp: 'Flux-Weakening Comp',
  lowSpeedLowPct: 'Low Speed #1 (%)',
  lowSpeedHighPct: 'Low Speed #2 (%)',
  midSpeedLowPct: 'Mid Speed #1 (%)',
  midSpeedHighPct: 'Mid Speed #2 (%)',
  highSpeedLowPct: 'High Speed #1 (%)',
  highSpeedHighPct: 'High Speed #2 (%)',
  midFluxWeakening: 'Mid Flux-Weakening #1',
  midFluxWeakening2: 'Mid Flux-Weakening #2',
  highFluxWeakening: 'High Flux-Weakening #1',
  highFluxWeakening2: 'High Flux-Weakening #2',
  threeSpeedType: 'Tipe 3-Speed',
  defaultGear: 'Default Gear',
  softStartEnabled: 'Soft Start Enable',
  softStartGrade: 'Soft Start Grade',
  hhcEnabled: 'HHC Enable',
  hdcEnabled: 'HDC Enable',
  hdcLowestSpeed: 'HDC Lowest Speed',
  speedLimitEnabled: 'Speed Limit Enable',
  speedLimitRatioPct: 'Speed Limit Ratio (%)',
  polePairs: 'Pole Pairs',
  hallShiftAngleDeg: 'Hall Shift Angle (°)',
  exchangeHallYellowBlue: 'Swap Hall Y-B',
  exchangePhaseBlueGreen: 'Swap Phase B-G',
  motorType: 'Motor Type',
  speedoOutput: 'Output Speedometer',
  reverseSpeedLimitPct: 'Reverse Limit (%)',
  ebsRatioPct: 'EBS Regen (%)',
  lowBrake: 'Low Brake',
  secureBoot: 'Secure Boot',
  movingBooster: 'Moving Booster',
  movingBoosterSpeedPct: 'Booster Speed (%)',
  movingBoosterTorque: 'Booster Torque',
  cruiseEnabled: 'Cruise Control',
  doubleVoltage: 'Double Voltage',
  doubleVoltageDefault: 'Double Voltage Default',
  tempCoefficient: 'Temp Coefficient',
  volCal: 'Vol Cal',
  curCal: 'Cur Cal',
  weakFluxCal: 'Weak Flux Cal',
};

function fmtVal(v: unknown): string {
  if (typeof v === 'boolean') return v ? 'ON' : 'OFF';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  return String(v);
}

/** Compute list of differences between active (committed) and draft Votol parameters. */
export function diffVotolParams(
  active: VotolParams,
  draft: VotolParams,
): Array<{ key: string; label: string; from: string; to: string }> {
  const diffs: Array<{ key: string; label: string; from: string; to: string }> = [];
  (Object.keys(PARAM_LABELS) as Array<Exclude<keyof VotolParams, 'ports'>>).forEach((k) => {
    if (active[k] !== draft[k]) {
      diffs.push({
        key: k,
        label: PARAM_LABELS[k] || k,
        from: fmtVal(active[k]),
        to: fmtVal(draft[k]),
      });
    }
  });

  // Check GPIO ports
  for (const dp of draft.ports) {
    const ap = active.ports.find((p) => p.pin === dp.pin);
    if (!ap) continue;
    if (
      ap.funcCode !== dp.funcCode ||
      ap.io !== dp.io ||
      ap.sw !== dp.sw ||
      ap.la !== dp.la ||
      ap.mode !== dp.mode
    ) {
      diffs.push({
        key: `port_${dp.pin}`,
        label: `Port ${dp.pin}`,
        from: `${ap.funcCode}:${ap.funcName} (${ap.mode})`,
        to: `${dp.funcCode}:${dp.funcName} (${dp.mode})`,
      });
    }
  }
  return diffs;
}


export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function isWebSerialSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!window.isSecureContext) return false;
  const nav = navigator as unknown as { serial?: { requestPort?: unknown } };
  return 'serial' in navigator && typeof nav.serial?.requestPort === 'function';
}

export function getWebSerialUnsupportedInfo(): {
  supported: boolean;
  title: string;
  message: string;
} {
  if (isWebSerialSupported()) {
    return { supported: true, title: '', message: '' };
  }
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      title: 'Web Serial tidak tersedia',
      message: 'Fitur koneksi port COM hanya berjalan di browser desktop.',
    };
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (isMobile) {
    return {
      supported: false,
      title: 'Browser HP tidak mendukung Web Serial API',
      message:
        'Koneksi kabel/port COM ke aplikasi Votol EM_V3 hanya tersedia di browser desktop (Google Chrome atau Microsoft Edge). Di HP, seluruh simulasi motor, MID dashboard, tuning parameter, Uji Parser HEX, dan Ekspor/Impor .INI tetap berjalan normal.',
    };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      title: 'Koneksi tidak aman (bukan HTTPS)',
      message:
        'Web Serial API mewajibkan alamat HTTPS (atau localhost). Pastikan aplikasi diakses melalui URL HTTPS hasil deploy Vercel/Netlify untuk membuka port COM.',
    };
  }
  if (inIframe) {
    return {
      supported: false,
      title: 'Web Serial dibatasi di dalam iframe preview',
      message:
        'Buka URL aplikasi ini langsung di tab baru Google Chrome atau Microsoft Edge desktop untuk menghubungkan port COM sungguhan. Fitur simulasi dan Ekspor/Impor .INI tetap dapat dipakai di sini.',
    };
  }
  return {
    supported: false,
    title: 'Browser belum mendukung Web Serial API',
    message:
      'Browser ini (misalnya Firefox atau Safari) tidak mendukung akses port serial USB/COM. Gunakan Google Chrome atau Microsoft Edge versi terbaru di desktop. Sementara itu, simulasi powertrain, MID dashboard, Uji Parser HEX, dan Ekspor/Impor .INI tetap berfungsi penuh.',
  };
}

export function formatTimeStamp(): string {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

export function makeLogEntry(
  id: number,
  direction: SerialLogEntry['direction'],
  hex: string,
  summary: string,
  checksumOk?: boolean,
): SerialLogEntry {
  return { id, timestamp: formatTimeStamp(), direction, hex, summary, checksumOk };
}
