import type {
  BatterySpec,
  ControllerSpec,
  GpioPortSetting,
  MotorId,
  MotorSpec,
  VotolParams,
} from '../types/ev';

export const PHYLION_7224B_SPEC: BatterySpec = {
  name: 'Phylion 7224B Lithium Pack',
  model: '7224B (M25 CHOGORI)',
  cellType: 'IMP15/119/129(24)EA — Prismatic Al 3.7V 24Ah',
  configuration: '20S1P',
  nominalVoltage: 74.0,
  maxVoltage: 84.0,
  minVoltage: 54.0,
  capacityAh: 24.0,
  internalResistanceOhm: 0.10, // spec ≤ 120 mΩ
  maxContinuousDischargeA: 50,
  bmsLevel1OvercurrentA: 70, // 70 ± 5A
  bmsLevel1DelayS: 5.0, // 4–6 s
  bmsLevel2OvercurrentA: 80, // 75–85A
  bmsLevel2DelayS: 2.0, // 500–2000 ms
  bmsShortCircuitA: 160,
  recommendedControllerCurrentA: 50,
  recommendedUndervoltageV: 64.0,
  maxChargeCurrentA: 24.0,
  nominalChargeCurrentA: 4.8,
  highTempChargeCutoffC: 55,
  highTempDischargeCutoffC: 70,
  preDischargeMaxA: 1.0,
  preDischargeTimeS: 1.0,
  weightKg: 13.6,
  dimensionsMm: '184 × 165 × 300 mm',
  connector: 'CHOGORI M25 (8-pin + CAN)',
  lifecycles: 1000,
};

export const EM_100_2_GTS_SPEC: ControllerSpec = {
  name: 'VOTOL EM-100-2-GTS',
  model: 'EM-100-2-GTS',
  variants: 'Air cool / Flat base / Forced-air cool',
  maxSpeedKph: '80 / 100 km/h',
  ratedPowerW: 6000,
  ratedBusCurrentA: 85,
  peakBusCurrentA: 150,
  adaptiveMotorW: 4000,
  nominalVoltageV: 72,
};

export const MOTOR_SPECS: Record<MotorId, MotorSpec> = {
  qs2000: {
    id: 'qs2000',
    name: 'QS Motor 2000W 120 70H Mid Drive',
    shortName: 'QS 2000W 120 70H',
    type: 'BLDC Permanent Magnet Inner Rotor',
    ratedPowerW: 2000,
    ratedVoltageV: 72,
    noLoadRpm: 2900,
    fluxWeakeningMaxRpm: 4500,
    maxEfficiencyPct: 89.2,
    // Spec: 187.9 N·m wheel torque with 1:4.7 reduction => ~40.0 N·m motor shaft torque
    maxShaftTorqueNm: 40.0,
    defaultReductionRatio: 4.7,
    defaultWheelInches: 12,
    polePairs: 5,
    hallAngleDeg: 120,
    continuousCurrentA: 35,
    peakCurrentA: 60,
    suggestedPhaseCurrentA: 250,
    weightKg: 7.8,
    waterproof: 'IP54',
    maxTempC: 150,
    wireInfo: 'Phase 8 mm² · Single Hall Plate (120°)',
    sourceLabel: 'WhatsApp Image 2026-12-16 at 06.28.02',
  },
  azn2000: {
    id: 'azn2000',
    name: 'AZN Motor 2000W Mid Drive',
    shortName: 'AZN 2000W Mid Drive',
    type: 'BLDC Mid Drive (Class H Winding)',
    ratedPowerW: 2000,
    ratedVoltageV: 72,
    noLoadRpm: 3200,
    fluxWeakeningMaxRpm: 4500,
    maxEfficiencyPct: 91.8,
    maxShaftTorqueNm: 42.0,
    defaultReductionRatio: 4.7,
    defaultWheelInches: 12,
    polePairs: 10,
    hallAngleDeg: 120,
    continuousCurrentA: 50,
    peakCurrentA: 80,
    suggestedPhaseCurrentA: 250,
    weightKg: 8.0,
    waterproof: 'IP66',
    maxTempC: 180,
    wireInfo: 'Phase U:Kuning V:Biru W:Hijau · Hall A:Hijau B:Oranye C:Kuning',
    sourceLabel: 'SPESIFIKASI_MOTOR_AZN_short',
  },
};

export const VOTOL_GPIO_FUNCTIONS: Array<{ code: number; label: string }> = [
  { code: 1, label: 'empty_func' },
  { code: 2, label: 'low_speed_sw' },
  { code: 6, label: 'high_speed_sw' },
  { code: 7, label: 'egear_button' },
  { code: 8, label: 'stealavoid' },
  { code: 9, label: 'lamehome' },
  { code: 10, label: 'reverse_set' },
  { code: 11, label: 'single_wire_cc' },
  { code: 12, label: 'side_sustain' },
  { code: 13, label: 'hall_simulat_out' },
  { code: 16, label: 'high_break' },
  { code: 18, label: 'sport_input' },
  { code: 36, label: 'Ext_temp_KT' },
  { code: 43, label: 'can_no_topsp' },
];

export const DEFAULT_GPIO_PORTS: GpioPortSetting[] = [
  { pin: 'PD0', io: false, sw: false, la: false, mode: 'F', funcCode: 2, funcName: 'low_speed_sw' },
  { pin: 'JTCK', io: false, sw: false, la: false, mode: 'F', funcCode: 1, funcName: 'empty_func' },
  { pin: 'SWD', io: false, sw: false, la: false, mode: 'F', funcCode: 1, funcName: 'empty_func' },
  { pin: 'PA11', io: false, sw: false, la: false, mode: 'F', funcCode: 1, funcName: 'empty_func' },
  { pin: 'PB3', io: false, sw: false, la: false, mode: 'F', funcCode: 18, funcName: 'sport_input' },
  { pin: 'PD1', io: true, sw: false, la: false, mode: 'U', funcCode: 6, funcName: 'high_speed_sw' },
  { pin: 'PA12', io: false, sw: false, la: false, mode: 'F', funcCode: 8, funcName: 'stealavoid' },
  { pin: 'PC15', io: false, sw: false, la: false, mode: 'F', funcCode: 9, funcName: 'lamehome' },
  { pin: 'PA0', io: false, sw: false, la: false, mode: 'F', funcCode: 36, funcName: 'Ext_temp_KT' },
  { pin: 'PB9', io: true, sw: false, la: false, mode: 'U', funcCode: 11, funcName: 'single_wire_cc' },
  { pin: 'PB4', io: false, sw: false, la: false, mode: 'F', funcCode: 12, funcName: 'side_sustain' },
  { pin: 'PA15', io: false, sw: false, la: false, mode: 'F', funcCode: 1, funcName: 'empty_func' },
  { pin: 'PB2', io: false, sw: false, la: false, mode: 'F', funcCode: 1, funcName: 'empty_func' },
  { pin: 'PC14', io: false, sw: false, la: false, mode: 'F', funcCode: 10, funcName: 'reverse_set' },
  { pin: 'PB5', io: false, sw: false, la: false, mode: 'F', funcCode: 16, funcName: 'high_break' },
  { pin: 'PD15(empty)', io: false, sw: false, la: false, mode: 'F', funcCode: 43, funcName: 'can_no_topsp' },
];

export function createDefaultVotolParams(motorId: MotorId = 'qs2000'): VotolParams {
  const motor = MOTOR_SPECS[motorId];
  return {
    canEnable: false,
    baudrate: 115200,
    model: 'EM-100',
    batteryVoltageV: 72,
    overvoltageV: 87, // manual p.12: real 84V + 3V = 87V
    undervoltageV: 64, // Phylion 7224B Appendix 4 recommends 64V ±0.5V
    softUndervoltageV: 67, // UVP + 3V
    undervoltageVariationV: 1,
    busbarCurrentA: 50, // Safe continuous current for Phylion 7224B
    phaseCurrentParam: 2500, // ~250A peak phase current for QS/AZN 2000W
    throttleLowProtectV: 0.45,
    throttleStartV: 0.85,
    throttleEndV: 4.10,
    throttleHighProtectV: 4.80,
    startTorque: 0,
    combinativeTorque: 0,
    rateOfRise: 0,
    rateOfDecline: 2,
    extTempStartC: 110,
    extTempOverC: 135,
    extTempRecoveryC: 95,
    extTempMaxC: 150,

    sportCurrentLimitA: 65, // Safe peak below BMS 70±5A trip
    sportFluxWeakening: 1100,
    sportFluxWeakening2: 1100,
    sportAutoLogout: true,
    sportLogoutTimeS: 60,
    sportRecoveryTimeS: 10,
    fluxWeakeningComp: 95,
    lowSpeedLowPct: 55,
    lowSpeedHighPct: 55,
    midSpeedLowPct: 76,
    midSpeedHighPct: 76,
    highSpeedLowPct: 100,
    highSpeedHighPct: 100,
    midFluxWeakening: 0,
    midFluxWeakening2: 0,
    highFluxWeakening: 850,
    highFluxWeakening2: 850,
    threeSpeedType: 'switch',
    defaultGear: 'M',
    softStartEnabled: true,
    softStartGrade: 12,
    hhcEnabled: false,
    hdcEnabled: false,
    hdcLowestSpeed: 350,
    speedLimitEnabled: false,
    speedLimitRatioPct: 55,

    polePairs: 10,
    hallShiftAngleDeg: -120,
    exchangeHallYellowBlue: false,
    exchangePhaseBlueGreen: false,
    motorType: 'surface',
    speedoOutput: 'one-lin',
    reverseSpeedLimitPct: 15,
    ebsRatioPct: 28, // Recommended ≤30% for lithium pack safety
    lowBrake: false,
    secureBoot: true,
    movingBooster: false,
    movingBoosterSpeedPct: 10,
    movingBoosterTorque: 12,
    cruiseEnabled: false,
    doubleVoltage: false,
    doubleVoltageDefault: 'low',

    tempCoefficient: 0,
    volCal: 1131,
    curCal: 43,
    weakFluxCal: 7,

    ports: DEFAULT_GPIO_PORTS.map((p) => ({ ...p })),
  };
}

export const VOTOL_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  patch: Partial<VotolParams>;
}> = [
  {
    id: 'safe_phylion',
    label: 'Aman Phylion 7224B',
    description: 'Busbar 50A · Sport 65A · EBS 28% · UVP 64V (rekomendasi datasheet baterai)',
    patch: {
      model: 'EM-100',
      batteryVoltageV: 72,
      overvoltageV: 87,
      undervoltageV: 64,
      softUndervoltageV: 67,
      busbarCurrentA: 50,
      phaseCurrentParam: 2500,
      sportCurrentLimitA: 65,
      sportFluxWeakening: 1000,
      highFluxWeakening: 750,
      ebsRatioPct: 28,
    },
  },
  {
    id: 'balanced_70a',
    label: 'Performa Harian (70A)',
    description: 'Busbar 60A · Sport 72A (mendekati batas trip BMS 70±5A setelah 5 detik)',
    patch: {
      model: 'EM-100',
      busbarCurrentA: 60,
      phaseCurrentParam: 3200,
      sportCurrentLimitA: 72,
      sportFluxWeakening: 1300,
      highFluxWeakening: 950,
      ebsRatioPct: 35,
    },
  },
  {
    id: 'em100_max_test',
    label: 'Uji Maks EM-100 (85A/100A)',
    description: 'Setting bawaan EM-100 penuh untuk menguji proteksi BMS Phylion & MCB trip',
    patch: {
      model: 'EM-100',
      busbarCurrentA: 85,
      phaseCurrentParam: 4500,
      sportCurrentLimitA: 100,
      sportFluxWeakening: 1600,
      highFluxWeakening: 1200,
      ebsRatioPct: 45,
    },
  },
];

export const WHEEL_CIRCUMFERENCE_M: Record<10 | 12 | 14 | 17, number> = {
  10: 1.38, // ~100/90-10 outer dia ~439mm
  12: 1.56, // ~110/70-12 / 120/70-12 outer dia ~496mm (matches QS 2900rpm / 4.7 => ~58 km/h, 4500rpm => ~89 km/h theoretical, 70km/h loaded)
  14: 1.72,
  17: 1.98,
};

export const CHOGORI_M25_PINOUT = [
  { pin: 1, name: 'P+', desc: 'Anoda charge / discharge baterai (+74V)' },
  { pin: 2, name: 'P-', desc: 'Katoda charge / discharge baterai (0V / GND)' },
  { pin: 3, name: 'ID1', desc: 'Alamat identifikasi paralel (Pack 1 short ke P+)' },
  { pin: 4, name: 'CAN-H', desc: 'CAN Bus High (komunikasi Smart BMS & SOC dua pack)' },
  { pin: 5, name: 'CAN-L', desc: 'CAN Bus Low' },
  { pin: 6, name: 'ID2', desc: 'Alamat identifikasi paralel (Pack 2 short ke P+)' },
  { pin: 7, name: 'COMM', desc: 'Komunikasi satu kabel (single-line meter SOC)' },
  { pin: 8, name: 'CHG-ID', desc: 'Deteksi charger (pull-up 1kΩ ke 5V bangun BMS UVP)' },
];

export const LOW_VOLTAGE_LOADS_W = {
  headlightLow: 15,
  headlightHigh: 30,
  drlTail: 5,
  brakeLight: 10,
  turnSignalPerSide: 10,
  horn: 18,
  usbCharger: 10,
  midDisplay: 4,
};
