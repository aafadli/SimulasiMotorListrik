export type MotorId = 'qs2000' | 'azn2000';

export type GearMode = 'L' | 'M' | 'H' | 'S' | 'R';

export type ThreeSpeedType = 'switch' | 'button';

export type HeadlightMode = 'off' | 'low' | 'high';

export type TurnSignalMode = 'off' | 'left' | 'right' | 'hazard';

export type AppTab = 'simulasi' | 'votol' | 'serial' | 'spesifikasi';

export type SelectedComponentId =
  | 'battery'
  | 'mcb'
  | 'ignition'
  | 'controller'
  | 'motor'
  | 'transmission'
  | 'dcdc'
  | 'mid'
  | 'throttle'
  | 'lowvoltage';

export interface BatterySpec {
  name: string;
  model: string;
  cellType: string;
  configuration: string;
  nominalVoltage: number;
  maxVoltage: number;
  minVoltage: number;
  capacityAh: number;
  internalResistanceOhm: number;
  maxContinuousDischargeA: number;
  bmsLevel1OvercurrentA: number;
  bmsLevel1DelayS: number;
  bmsLevel2OvercurrentA: number;
  bmsLevel2DelayS: number;
  bmsShortCircuitA: number;
  recommendedControllerCurrentA: number;
  recommendedUndervoltageV: number;
  maxChargeCurrentA: number;
  nominalChargeCurrentA: number;
  highTempChargeCutoffC: number;
  highTempDischargeCutoffC: number;
  preDischargeMaxA: number;
  preDischargeTimeS: number;
  weightKg: number;
  dimensionsMm: string;
  connector: string;
  lifecycles: number;
}

export interface ControllerSpec {
  name: string;
  model: string;
  variants: string;
  maxSpeedKph: string;
  ratedPowerW: number;
  ratedBusCurrentA: number;
  peakBusCurrentA: number;
  adaptiveMotorW: number;
  nominalVoltageV: number;
}

export interface MotorSpec {
  id: MotorId;
  name: string;
  shortName: string;
  type: string;
  ratedPowerW: number;
  ratedVoltageV: number;
  noLoadRpm: number;
  fluxWeakeningMaxRpm: number;
  maxEfficiencyPct: number;
  maxShaftTorqueNm: number;
  defaultReductionRatio: number;
  defaultWheelInches: number;
  polePairs: number;
  hallAngleDeg: number;
  continuousCurrentA: number;
  peakCurrentA: number;
  suggestedPhaseCurrentA: number;
  weightKg: number;
  waterproof: string;
  maxTempC: number;
  wireInfo: string;
  sourceLabel: string;
}

export interface GpioPortSetting {
  pin: string;
  io: boolean;
  sw: boolean;
  la: boolean;
  mode: 'F' | 'C' | 'U' | 'D';
  funcCode: number;
  funcName: string;
}

export interface VotolParams {
  // Connection header fields
  canEnable: boolean;
  baudrate: 115200 | 57600 | 9600;

  // Page 1 — Basic Settings
  model: 'EM-100' | 'EM-100S' | 'EM-150';
  batteryVoltageV: 48 | 60 | 72 | 84 | 96;
  overvoltageV: number;
  undervoltageV: number;
  softUndervoltageV: number;
  undervoltageVariationV: number;
  busbarCurrentA: number;
  phaseCurrentParam: number; // Votol EM scale (e.g. 2500..9960; real peak A displayed alongside)
  throttleLowProtectV: number;
  throttleStartV: number;
  throttleEndV: number;
  throttleHighProtectV: number;
  startTorque: number;
  combinativeTorque: number;
  rateOfRise: number;
  rateOfDecline: number;
  extTempStartC: number;
  extTempOverC: number;
  extTempRecoveryC: number;
  extTempMaxC: number;

  // Page 2 — Speed, Sport & Flux Weakening
  sportCurrentLimitA: number;
  sportFluxWeakening: number;
  sportFluxWeakening2: number;
  sportAutoLogout: boolean; // true = jog, false = long press
  sportLogoutTimeS: number;
  sportRecoveryTimeS: number;
  fluxWeakeningComp: number;
  lowSpeedLowPct: number;
  lowSpeedHighPct: number;
  midSpeedLowPct: number;
  midSpeedHighPct: number;
  highSpeedLowPct: number;
  highSpeedHighPct: number;
  midFluxWeakening: number;
  midFluxWeakening2: number;
  highFluxWeakening: number;
  highFluxWeakening2: number;
  threeSpeedType: ThreeSpeedType;
  defaultGear: 'L' | 'M' | 'H';
  softStartEnabled: boolean;
  softStartGrade: number; // smaller = softer
  hhcEnabled: boolean;
  hdcEnabled: boolean;
  hdcLowestSpeed: number;
  speedLimitEnabled: boolean;
  speedLimitRatioPct: number;

  // Page 3 — Motor & Output
  polePairs: number;
  hallShiftAngleDeg: number;
  exchangeHallYellowBlue: boolean;
  exchangePhaseBlueGreen: boolean;
  motorType: 'surface' | 'v-type';
  speedoOutput: 'one-lin' | 'hall';
  reverseSpeedLimitPct: number;
  ebsRatioPct: number;
  lowBrake: boolean;
  secureBoot: boolean;
  movingBooster: boolean;
  movingBoosterSpeedPct: number;
  movingBoosterTorque: number;
  cruiseEnabled: boolean;
  doubleVoltage: boolean;
  doubleVoltageDefault: 'low' | 'high';

  // Display / Extended calibration
  tempCoefficient: number;
  volCal: number;
  curCal: number;
  weakFluxCal: number;

  // Port settings
  ports: GpioPortSetting[];
}

export interface LowVoltageState {
  headlight: HeadlightMode;
  turnSignal: TurnSignalMode;
  hornPressed: boolean;
  usbCharging: boolean;
}

export interface VehicleInputs {
  mcbOn: boolean;
  mcbRatingA: 63 | 80 | 100;
  ignitionOn: boolean;
  charging: boolean;
  chargeCurrentA: number;
  throttleRawPct: number; // 0..100
  throttleFaultMode: 'none' | 'short_low' | 'short_high';
  gear: GearMode;
  brakeActive: boolean;
  sideStandDown: boolean;
  parkMode: boolean;
  lowVoltage: LowVoltageState;
  roadGradePct: number; // -10..20
  totalMassKg: number; // bike + rider
  reductionRatio: number; // default 4.7
  wheelInches: 10 | 12 | 14 | 17;
  ambientTempC: number;
}

export interface ActiveFaults {
  hallFault: boolean;
  brakeCut: boolean;
  throttleError: boolean;
  undervoltage: boolean;
  softUndervoltage: boolean;
  overvoltage: boolean;
  overcurrent: boolean;
  bmsCutoff: boolean;
  bmsTripReason: string | null;
  mcbTripped: boolean;
  controllerFailure: boolean;
  overheating: boolean;
}

export interface TelemetryState {
  // Battery
  socPct: number;
  packOcvV: number;
  packVoltageV: number;
  batteryCurrentA: number; // + discharge, - charge/regen
  batteryTempC: number;
  preDischargeProgress: number; // 0..1
  bmsOvercurrentTimerS: number;
  bmsLevel2TimerS: number;

  // Controller
  controllerPowered: boolean;
  controllerReady: boolean;
  controllerTempC: number;
  busCurrentLimitActiveA: number;
  phaseCurrentA: number;
  dcPowerW: number;
  effectiveVoltageV: number;
  throttleVoltageV: number;
  fluxWeakeningActivePct: number;
  sportLogoutRemainingS: number;

  // Motor & Transmission
  motorRpm: number;
  motorTorqueNm: number;
  motorPowerW: number;
  motorEfficiencyPct: number;
  motorTempC: number;
  hallState: [number, number, number]; // A, B, C (0/1)
  wheelRpm: number;
  wheelTorqueNm: number;
  speedKph: number;
  wheelAngleDeg: number;
  motorAngleDeg: number;

  // DC-DC & 12V Low Voltage
  dcdcActive: boolean;
  dcdcOutputV: number;
  dcdcLoadW: number;
  dcdcOutputA: number;
  dcdcInputA: number;
  blinkPhaseOn: boolean;

  // Counters
  tripKm: number;
  odoKm: number;
  estimatedRangeKm: number;
  whConsumed: number;
  whRegen: number;

  // Faults & Status
  faultCodeHex: string;
  faults: ActiveFaults;
  regenActive: boolean;
  sideStandLock: boolean;
}

export interface HistoryPoint {
  t: number;
  speedKph: number;
  batteryCurrentA: number;
  packVoltageV: number;
  powerW: number;
}

export interface SerialLogEntry {
  id: number;
  timestamp: string;
  direction: 'RX' | 'TX' | 'SYS';
  hex: string;
  summary: string;
  checksumOk?: boolean;
}

export interface VotolProfile {
  id: string;
  name: string;
  savedAt: string;
  motorId: MotorId;
  params: VotolParams;
}

export interface VotolDiffEntry {
  key: string;
  label: string;
  from: string;
  to: string;
}

