import {
  LOW_VOLTAGE_LOADS_W,
  PHYLION_7224B_SPEC,
  WHEEL_CIRCUMFERENCE_M,
} from '../data/specs';
import type {
  ActiveFaults,
  GearMode,
  MotorSpec,
  TelemetryState,
  VehicleInputs,
  VotolParams,
} from '../types/ev';

/** Realistic 20S Li-ion NMC pack OCV curve (54.0V at 0% to 84.0V at 100%). */
export function socToOcv(socPct: number): number {
  const s = Math.max(0, Math.min(100, socPct)) / 100;
  // Piecewise smooth curve calibrated to 3.7V/cell nominal (74V @ ~52%)
  if (s <= 0.05) return 54.0 + (s / 0.05) * 9.5; // 54.0 -> 63.5
  if (s <= 0.15) return 63.5 + ((s - 0.05) / 0.10) * 5.2; // 63.5 -> 68.7
  if (s <= 0.50) return 68.7 + ((s - 0.15) / 0.35) * 5.1; // 68.7 -> 73.8
  if (s <= 0.85) return 73.8 + ((s - 0.50) / 0.35) * 6.4; // 73.8 -> 80.2
  return 80.2 + ((s - 0.85) / 0.15) * 3.8; // 80.2 -> 84.0
}

export function createInitialTelemetry(ambientTempC = 28): TelemetryState {
  const socPct = 82;
  const ocv = socToOcv(socPct);
  return {
    socPct,
    packOcvV: ocv,
    packVoltageV: ocv,
    batteryCurrentA: 0,
    batteryTempC: ambientTempC,
    preDischargeProgress: 0,
    bmsOvercurrentTimerS: 0,
    bmsLevel2TimerS: 0,

    controllerPowered: false,
    controllerReady: false,
    controllerTempC: ambientTempC,
    busCurrentLimitActiveA: 50,
    phaseCurrentA: 0,
    dcPowerW: 0,
    effectiveVoltageV: 0,
    throttleVoltageV: 0.85,
    fluxWeakeningActivePct: 0,
    sportLogoutRemainingS: 60,

    motorRpm: 0,
    motorTorqueNm: 0,
    motorPowerW: 0,
    motorEfficiencyPct: 0,
    motorTempC: ambientTempC,
    hallState: [1, 0, 1],
    wheelRpm: 0,
    wheelTorqueNm: 0,
    speedKph: 0,
    wheelAngleDeg: 0,
    motorAngleDeg: 0,

    dcdcActive: false,
    dcdcOutputV: 0,
    dcdcLoadW: 0,
    dcdcOutputA: 0,
    dcdcInputA: 0,
    blinkPhaseOn: false,

    tripKm: 0,
    odoKm: 124.6,
    estimatedRangeKm: 64,
    whConsumed: 0,
    whRegen: 0,

    faultCodeHex: '00000000',
    faults: {
      hallFault: false,
      brakeCut: false,
      throttleError: false,
      undervoltage: false,
      softUndervoltage: false,
      overvoltage: false,
      overcurrent: false,
      bmsCutoff: false,
      bmsTripReason: null,
      mcbTripped: false,
      controllerFailure: false,
      overheating: false,
    },
    regenActive: false,
    sideStandLock: false,
  };
}

/** Encode Votol-style hex fault code matching EM_V3 Display page semantics. */
function computeFaultCodeHex(f: ActiveFaults): string {
  let code = 0;
  if (f.hallFault) code |= 0x0001;
  if (f.brakeCut) code |= 0x0002;
  if (f.throttleError) code |= 0x0004;
  if (f.undervoltage) code |= 0x0008;
  if (f.overvoltage) code |= 0x0010;
  if (f.overcurrent || f.bmsCutoff) code |= 0x0020;
  if (f.controllerFailure || f.mcbTripped) code |= 0x0040;
  if (f.overheating) code |= 0x0080;
  return code.toString(16).toUpperCase().padStart(8, '0');
}

/** 120° Hall sensor 6-step sequence from electrical angle. */
function getHallState(mechanicalAngleDeg: number, polePairs: number): [number, number, number] {
  const elecDeg = (((mechanicalAngleDeg * polePairs) % 360) + 360) % 360;
  const sector = Math.floor(elecDeg / 60);
  const table: Array<[number, number, number]> = [
    [1, 0, 1],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 1, 1],
    [0, 0, 1],
  ];
  return table[sector] ?? [1, 0, 1];
}

function getGearLimits(
  gear: GearMode,
  votol: VotolParams,
): { speedPct: number; currentLimitA: number; fluxVal: number } {
  let speedPct = votol.midSpeedLowPct;
  let currentLimitA = votol.busbarCurrentA;
  let fluxVal = 0;

  switch (gear) {
    case 'L':
      speedPct = votol.lowSpeedLowPct;
      currentLimitA = votol.busbarCurrentA * 0.65;
      fluxVal = 0;
      break;
    case 'M':
      speedPct = votol.midSpeedLowPct;
      currentLimitA = votol.busbarCurrentA * 0.85;
      fluxVal = votol.midFluxWeakening;
      break;
    case 'H':
      speedPct = votol.highSpeedLowPct;
      currentLimitA = votol.busbarCurrentA;
      fluxVal = votol.highFluxWeakening;
      break;
    case 'S':
      speedPct = 100;
      currentLimitA = votol.sportCurrentLimitA;
      fluxVal = votol.sportFluxWeakening;
      break;
    case 'R':
      speedPct = Math.min(25, votol.reverseSpeedLimitPct);
      currentLimitA = Math.min(25, votol.busbarCurrentA * 0.45);
      fluxVal = 0;
      break;
  }

  if (votol.speedLimitEnabled && gear !== 'R') {
    speedPct = Math.min(speedPct, votol.speedLimitRatioPct);
  }

  return {
    speedPct: Math.max(10, Math.min(120, speedPct)),
    currentLimitA: Math.max(10, Math.min(150, currentLimitA)),
    fluxVal: Math.max(0, Math.min(3000, fluxVal)),
  };
}

/** Generate theoretical Motor Torque (Nm) & Power (W) vs RPM curve for the Dyno chart. */
export function computeDynoCurve(
  motor: MotorSpec,
  votol: VotolParams,
  gear: GearMode,
  packVoltageV: number,
): Array<{ rpm: number; torqueNm: number; powerW: number; speedKph: number }> {
  const { speedPct, currentLimitA, fluxVal } = getGearLimits(gear, votol);
  const vFactor = Math.max(0.7, Math.min(1.18, packVoltageV / motor.ratedVoltageV));
  const baseNoLoadRpm = motor.noLoadRpm * vFactor * (speedPct / 100);
  const fluxBonus = gear === 'L' || gear === 'R' ? 0 : Math.min(1, fluxVal / 1600);
  const maxRpm = Math.min(
    motor.fluxWeakeningMaxRpm * vFactor * (speedPct / 100) + 120,
    baseNoLoadRpm * (1 + fluxBonus * 0.56),
  );

  // Peak torque proportional to phase current setting and bus current limit
  const phaseScale = Math.min(1.35, Math.max(0.45, votol.phaseCurrentParam / 2500));
  const busScale = Math.min(1.5, Math.max(0.35, currentLimitA / Math.max(35, motor.continuousCurrentA * 1.15)));
  const maxTorque = motor.maxShaftTorqueNm * Math.min(1.35, phaseScale * 0.55 + busScale * 0.55);

  const maxPowerFromBus = packVoltageV * currentLimitA * (motor.maxEfficiencyPct / 100);
  const pts: Array<{ rpm: number; torqueNm: number; powerW: number; speedKph: number }> = [];
  const steps = 28;
  const maxAxisRpm = Math.max(4600, maxRpm);
  for (let i = 0; i <= steps; i++) {
    const rpm = (maxAxisRpm / steps) * i;
    if (rpm > maxRpm) {
      pts.push({ rpm, torqueNm: 0, powerW: 0, speedKph: 0 });
      continue;
    }
    const omega = (rpm * 2 * Math.PI) / 60;
    let torque = maxTorque;

    // Constant power knee where power hits bus current limit
    if (omega > 1) {
      const powerLimitedTorque = maxPowerFromBus / omega;
      torque = Math.min(torque, powerLimitedTorque);
    }

    // Back-EMF taper near no-load / flux-weakened ceiling
    const emfRatio = rpm / Math.max(100, maxRpm);
    if (emfRatio > 0.72) {
      const taper = Math.max(0, 1 - (emfRatio - 0.72) / 0.28);
      torque *= Math.pow(taper, 0.85);
    }

    const powerW = torque * omega;
    pts.push({
      rpm: Math.round(rpm),
      torqueNm: Number(torque.toFixed(1)),
      powerW: Math.round(powerW),
      speedKph: 0,
    });
  }
  return pts;
}

export function stepSimulation(
  prev: TelemetryState,
  inputs: VehicleInputs,
  votol: VotolParams,
  motor: MotorSpec,
  dtS: number,
  timeS: number,
): TelemetryState {
  const dt = Math.min(0.1, Math.max(0.01, dtS));
  const spec = PHYLION_7224B_SPEC;

  // Blinker timer (1.5 Hz standard motorcycle flasher)
  const blinkPhaseOn = Math.floor(timeS * 2.6) % 2 === 0;

  // Copy faults
  let mcbTripped = prev.faults.mcbTripped;
  let bmsCutoff = prev.faults.bmsCutoff;
  let bmsTripReason = prev.faults.bmsTripReason;

  // Reset MCB/BMS trips when user switches MCB OFF
  if (!inputs.mcbOn) {
    mcbTripped = false;
    bmsCutoff = false;
    bmsTripReason = null;
  }

  // OCV from current SOC
  const packOcvV = socToOcv(prev.socPct);

  // Pre-discharge logic (Phylion 7224B spec: ~1.0s pre-discharge on ignition wake)
  const circuitConnected = inputs.mcbOn && !mcbTripped && !bmsCutoff;
  let preDischargeProgress = prev.preDischargeProgress;
  if (circuitConnected && inputs.ignitionOn) {
    preDischargeProgress = Math.min(1, preDischargeProgress + dt / spec.preDischargeTimeS);
  } else {
    preDischargeProgress = Math.max(0, preDischargeProgress - dt * 4);
  }

  const controllerPowered = circuitConnected && inputs.ignitionOn;
  const controllerReady = controllerPowered && preDischargeProgress >= 1;

  // 12V DC-DC Low Voltage System Load
  const lv = inputs.lowVoltage;
  let dcdcLoadW = 0;
  const dcdcActive = controllerPowered;
  if (dcdcActive) {
    dcdcLoadW += LOW_VOLTAGE_LOADS_W.midDisplay;
    dcdcLoadW += LOW_VOLTAGE_LOADS_W.drlTail;
    if (lv.headlight === 'low') dcdcLoadW += LOW_VOLTAGE_LOADS_W.headlightLow;
    if (lv.headlight === 'high') dcdcLoadW += LOW_VOLTAGE_LOADS_W.headlightHigh;
    if (inputs.brakeActive) dcdcLoadW += LOW_VOLTAGE_LOADS_W.brakeLight;
    if (lv.turnSignal === 'left' || lv.turnSignal === 'right') {
      if (blinkPhaseOn) dcdcLoadW += LOW_VOLTAGE_LOADS_W.turnSignalPerSide;
    } else if (lv.turnSignal === 'hazard') {
      if (blinkPhaseOn) dcdcLoadW += LOW_VOLTAGE_LOADS_W.turnSignalPerSide * 2;
    }
    if (lv.hornPressed) dcdcLoadW += LOW_VOLTAGE_LOADS_W.horn;
    if (lv.usbCharging) dcdcLoadW += LOW_VOLTAGE_LOADS_W.usbCharger;
  }
  const dcdcOutputV = dcdcActive ? 12.6 : 0;
  const dcdcOutputA = dcdcActive ? dcdcLoadW / dcdcOutputV : 0;
  const dcdcEff = 0.88;
  const dcdcInputA = dcdcActive && prev.packVoltageV > 10 ? dcdcLoadW / (dcdcEff * prev.packVoltageV) : 0;

  // Throttle voltage output (Hall sensor typical 0.85V - 4.30V)
  let throttleVoltageV = 0.85 + (inputs.throttleRawPct / 100) * 3.45;
  if (inputs.throttleFaultMode === 'short_low') throttleVoltageV = 0.12;
  if (inputs.throttleFaultMode === 'short_high') throttleVoltageV = 5.18;

  const throttleError =
    controllerPowered &&
    (throttleVoltageV < votol.throttleLowProtectV || throttleVoltageV > votol.throttleHighProtectV);

  let throttleNorm = 0;
  if (!throttleError && controllerReady) {
    const span = Math.max(0.5, votol.throttleEndV - votol.throttleStartV);
    throttleNorm = Math.max(0, Math.min(1, (throttleVoltageV - votol.throttleStartV) / span));
  }

  // Sport auto-logout timer (jog mode simulation)
  let sportLogoutRemainingS = prev.sportLogoutRemainingS;
  if (inputs.gear === 'S' && controllerReady && throttleNorm > 0.05 && votol.sportAutoLogout) {
    sportLogoutRemainingS = Math.max(0, sportLogoutRemainingS - dt);
  } else {
    sportLogoutRemainingS = votol.sportLogoutTimeS;
  }
  const effectiveGear: GearMode =
    inputs.gear === 'S' && votol.sportAutoLogout && sportLogoutRemainingS <= 0 ? 'H' : inputs.gear;

  // Controller Fault Checks (using previous sagged voltage with slight hysteresis)
  const vCheck = prev.packVoltageV;
  const overvoltage = controllerPowered && vCheck > votol.overvoltageV;
  const undervoltage = controllerPowered && vCheck < votol.undervoltageV;
  const softUndervoltage = controllerPowered && !undervoltage && vCheck < votol.softUndervoltageV;
  const overheating =
    controllerPowered &&
    (prev.controllerTempC > 95 || prev.motorTempC > votol.extTempOverC);
  const sideStandLock = votol.secureBoot && inputs.sideStandDown;
  const driveBlocked =
    !controllerReady ||
    throttleError ||
    inputs.brakeActive ||
    inputs.parkMode ||
    sideStandLock ||
    overvoltage ||
    undervoltage ||
    overheating;

  // Gear limits
  const { speedPct, currentLimitA, fluxVal } = getGearLimits(effectiveGear, votol);
  let activeCurrentLimitA = currentLimitA;

  // Soft undervoltage linear power foldback (matches Votol manual p.11-12)
  if (softUndervoltage) {
    const span = Math.max(1, votol.softUndervoltageV - votol.undervoltageV);
    const ratio = Math.max(0.2, (vCheck - votol.undervoltageV) / span);
    activeCurrentLimitA *= ratio;
  }

  // External motor temperature derating (manual p.13)
  if (prev.motorTempC > votol.extTempStartC && votol.extTempOverC > votol.extTempStartC) {
    const ratio = Math.max(
      0.15,
      1 - (prev.motorTempC - votol.extTempStartC) / (votol.extTempOverC - votol.extTempStartC),
    );
    activeCurrentLimitA *= ratio;
  }

  // Soft start ramp scaling
  const effectiveThrottle = votol.softStartEnabled
    ? Math.pow(throttleNorm, 1 + Math.max(0, 20 - votol.softStartGrade) * 0.045)
    : throttleNorm;

  // Kinematics
  const circM = WHEEL_CIRCUMFERENCE_M[inputs.wheelInches];
  const wheelRadiusM = circM / (2 * Math.PI);
  const ratio = Math.max(1.0, inputs.reductionRatio);
  const absSpeedKph = Math.abs(prev.speedKph);
  const speedMs = prev.speedKph / 3.6;

  // Signed motor RPM (negative if reversing)
  const vFactor = Math.max(0.7, Math.min(1.18, packOcvV / motor.ratedVoltageV));
  const baseNoLoadRpm = motor.noLoadRpm * vFactor * (speedPct / 100);
  const fluxBonus = effectiveGear === 'L' || effectiveGear === 'R' ? 0 : Math.min(1, fluxVal / 1600);
  const maxAllowedRpm = Math.min(
    motor.fluxWeakeningMaxRpm * vFactor * (speedPct / 100),
    baseNoLoadRpm * (1 + fluxBonus * 0.56),
  );

  // Motor Torque & Current calculation
  const phaseScale = Math.min(1.35, Math.max(0.45, votol.phaseCurrentParam / 2500));
  const busScale = Math.min(1.5, Math.max(0.35, activeCurrentLimitA / Math.max(35, motor.continuousCurrentA * 1.15)));
  const maxMotorTorque = motor.maxShaftTorqueNm * Math.min(1.35, phaseScale * 0.55 + busScale * 0.55);

  const absMotorRpm = Math.abs(prev.motorRpm);
  const omegaMotor = (absMotorRpm * 2 * Math.PI) / 60;
  let motorTorqueNm = 0;
  let motorBusCurrentA = 0;
  let phaseCurrentA = 0;
  let regenActive = false;

  if (!driveBlocked && effectiveThrottle > 0.01) {
    const dir = effectiveGear === 'R' ? -1 : 1;
    const targetRpm = effectiveThrottle * maxAllowedRpm;
    const emfRatio = Math.min(1.05, absMotorRpm / Math.max(100, targetRpm));

    let rawTorque = maxMotorTorque * effectiveThrottle;

    // Taper smoothly near target throttle speed ceiling
    if (emfRatio > 0.78) {
      rawTorque *= Math.max(0, 1 - (emfRatio - 0.78) / 0.24);
    }

    // Power / bus current ceiling
    const maxElecPowerW = packOcvV * activeCurrentLimitA;
    const eff = Math.max(0.68, motor.maxEfficiencyPct / 100 - (absMotorRpm / 5000) * 0.04);
    if (omegaMotor > 12) {
      const powerLimitedTorque = (maxElecPowerW * eff) / omegaMotor;
      rawTorque = Math.min(rawTorque, powerLimitedTorque);
    }

    // Torque smoothing
    motorTorqueNm = rawTorque * dir;
    const mechPowerW = Math.abs(motorTorqueNm * omegaMotor);
    // Low-speed I²R copper loss adds bus current draw even at launch
    const launchCopperLossW = Math.pow(rawTorque / Math.max(10, motor.maxShaftTorqueNm), 2) * 140;
    const elecPowerW = mechPowerW / eff + launchCopperLossW;
    motorBusCurrentA = Math.min(activeCurrentLimitA, elecPowerW / Math.max(40, vCheck));

    // Estimate realistic sinusoidal phase current peak (higher than bus current at low RPM)
    const duty = Math.max(0.18, Math.min(1.0, absMotorRpm / Math.max(1, baseNoLoadRpm)));
    phaseCurrentA = Math.min(
      Math.max(80, votol.phaseCurrentParam / 10),
      motorBusCurrentA / duty,
    );
  } else if (controllerReady && inputs.brakeActive && absSpeedKph > 4.0 && votol.ebsRatioPct > 0 && !overvoltage) {
    // EBS Regenerative braking (returns negative current to battery!)
    regenActive = true;
    const ebsStrength = Math.min(0.7, votol.ebsRatioPct / 100);
    const regenTorque = motor.maxShaftTorqueNm * 0.45 * ebsStrength * Math.min(1, absSpeedKph / 25);
    motorTorqueNm = prev.speedKph >= 0 ? -regenTorque : regenTorque;
    const regenPowerW = Math.min(packOcvV * 24, Math.abs(motorTorqueNm * omegaMotor) * 0.72);
    motorBusCurrentA = -(regenPowerW / Math.max(40, vCheck));
    phaseCurrentA = Math.abs(motorBusCurrentA) * 1.4;
  }

  // Charging mode (only when MCB ON and stopped / plugged in)
  let chargeInA = 0;
  if (inputs.charging && !bmsCutoff && prev.socPct < 100) {
    chargeInA = Math.min(spec.maxChargeCurrentA, Math.max(0, inputs.chargeCurrentA));
  }

  // Total battery current (+ discharge, - charge)
  const rawBatteryCurrentA = motorBusCurrentA + dcdcInputA - chargeInA;

  // Vehicle Longitudinal Forces
  const massKg = Math.max(60, inputs.totalMassKg);
  const g = 9.81;
  const gradeRad = Math.atan(inputs.roadGradePct / 100);
  const Fgravity = massKg * g * Math.sin(gradeRad);
  const Froll = massKg * g * 0.015 * Math.cos(gradeRad) * (speedMs > 0.1 ? 1 : speedMs < -0.1 ? -1 : 0);
  const Faero = 0.5 * 1.225 * 0.62 * speedMs * Math.abs(speedMs);

  // Mechanical brake force
  const FmechBrake = inputs.brakeActive && absSpeedKph > 0.05 ? 360 * Math.sign(speedMs) : 0;

  // Drive force at tire contact patch
  const driveEff = 0.94; // belt/chain reduction efficiency
  const wheelTorqueNm = motorTorqueNm * ratio * driveEff;
  const Fdrive = wheelTorqueNm / wheelRadiusM;

  let Fnet = Fdrive - Fgravity - Froll - Faero - FmechBrake;

  // Static friction / hold when near zero speed with brake or low drive
  if (absSpeedKph < 0.15 && Math.abs(Fdrive) < Math.abs(Fgravity) + 18) {
    Fnet = 0;
  }
  let nextSpeedMs = speedMs + (Fnet / massKg) * dt;
  // Prevent brake from reversing motion
  if (inputs.brakeActive && Math.sign(nextSpeedMs) !== Math.sign(speedMs) && absSpeedKph < 2) {
    nextSpeedMs = 0;
  }
  // Gentle stop when coasting down very slowly
  if (Math.abs(motorTorqueNm) < 0.2 && !inputs.brakeActive && Math.abs(inputs.roadGradePct) < 1 && Math.abs(nextSpeedMs) < 0.05) {
    nextSpeedMs = 0;
  }
  // Clamp reverse speed nicely
  if (effectiveGear === 'R') {
    nextSpeedMs = Math.max(-4.5, Math.min(2, nextSpeedMs));
  } else {
    nextSpeedMs = Math.max(-3, Math.min(34, nextSpeedMs));
  }

  const speedKph = nextSpeedMs * 3.6;
  const wheelRpm = (nextSpeedMs / circM) * 60;
  const motorRpm = wheelRpm * ratio;

  // Advance spinning angles for SVG animations
  const wheelAngleDeg = (prev.wheelAngleDeg + wheelRpm * 6 * dt) % 360;
  const motorAngleDeg = (prev.motorAngleDeg + motorRpm * 6 * dt) % 360;

  // Battery Voltage Sag (V = OCV - I * Rint)
  const sagVoltage = packOcvV - rawBatteryCurrentA * spec.internalResistanceOhm;
  const packVoltageV = circuitConnected
    ? Math.max(42, Math.min(86.5, sagVoltage))
    : inputs.charging
    ? Math.min(84.5, packOcvV + chargeInA * 0.08)
    : 0;

  // Smart BMS Over-Current & Protection Timers (exact Phylion 7224B spec!)
  let bmsOvercurrentTimerS = prev.bmsOvercurrentTimerS;
  let bmsLevel2TimerS = prev.bmsLevel2TimerS;

  if (circuitConnected && rawBatteryCurrentA > spec.bmsShortCircuitA) {
    bmsCutoff = true;
    mcbTripped = true;
    bmsTripReason = `Short circuit > ${spec.bmsShortCircuitA}A`;
  } else if (circuitConnected && rawBatteryCurrentA > spec.bmsLevel2OvercurrentA) {
    bmsLevel2TimerS += dt;
    bmsOvercurrentTimerS += dt;
    if (bmsLevel2TimerS >= spec.bmsLevel2DelayS) {
      bmsCutoff = true;
      bmsTripReason = `BMS L2 Over-current (> ${spec.bmsLevel2OvercurrentA}A / ${spec.bmsLevel2DelayS}s)`;
    }
  } else if (circuitConnected && rawBatteryCurrentA > spec.bmsLevel1OvercurrentA) {
    bmsOvercurrentTimerS += dt;
    bmsLevel2TimerS = Math.max(0, bmsLevel2TimerS - dt * 2);
    if (bmsOvercurrentTimerS >= spec.bmsLevel1DelayS) {
      bmsCutoff = true;
      bmsTripReason = `BMS L1 Over-current (> ${spec.bmsLevel1OvercurrentA}A / ${spec.bmsLevel1DelayS}s)`;
    }
  } else {
    bmsOvercurrentTimerS = Math.max(0, bmsOvercurrentTimerS - dt * 1.5);
    bmsLevel2TimerS = Math.max(0, bmsLevel2TimerS - dt * 2);
  }

  // MCB Trip (DC Breaker sustained heavy over-current > 1.35× rating)
  if (circuitConnected && rawBatteryCurrentA > inputs.mcbRatingA * 1.35 && bmsOvercurrentTimerS > 2.2) {
    mcbTripped = true;
  }

  // BMS UVP / OVP / High Temp cut-off
  if (circuitConnected && packVoltageV > 0 && packVoltageV <= spec.minVoltage) {
    bmsCutoff = true;
    bmsTripReason = `BMS Under-voltage (≤ ${spec.minVoltage}V)`;
  }
  if (prev.batteryTempC >= spec.highTempDischargeCutoffC && rawBatteryCurrentA > 1) {
    bmsCutoff = true;
    bmsTripReason = `BMS Over-temp Discharge (≥ ${spec.highTempDischargeCutoffC}°C)`;
  }

  // SOC coulomb counting (24Ah pack)
  const deltaAh = (rawBatteryCurrentA * dt) / 3600;
  const socPct = Math.max(0, Math.min(100, prev.socPct - (deltaAh / spec.capacityAh) * 100));

  // Energy & Distance counters
  const dcPowerW = packVoltageV * motorBusCurrentA;
  const distKmStep = (Math.abs(nextSpeedMs) * dt) / 1000;
  const tripKm = prev.tripKm + distKmStep;
  const odoKm = prev.odoKm + distKmStep;
  const whConsumed = prev.whConsumed + (rawBatteryCurrentA > 0 ? (packVoltageV * rawBatteryCurrentA * dt) / 3600 : 0);
  const whRegen = prev.whRegen + (regenActive ? (packVoltageV * Math.abs(motorBusCurrentA) * dt) / 3600 : 0);

  // Realistic range estimate for 74V 24Ah (~1776 Wh usable ~1550 Wh, ~22 Wh/km typical)
  const gradePenalty = Math.min(0.8, Math.max(0, inputs.roadGradePct) * 0.022);
  const estimatedRangeKm = Math.max(0, Math.round((socPct / 100) * 76 * (1 - gradePenalty)));

  // Thermal models (simplified first-order RC heating & convection cooling)
  const battHeatW = Math.pow(rawBatteryCurrentA, 2) * spec.internalResistanceOhm;
  const batteryTempC = prev.batteryTempC + ((battHeatW * 0.03 - (prev.batteryTempC - inputs.ambientTempC) * 0.08) * dt);

  const ctrlHeatW = Math.abs(motorBusCurrentA) * 1.45 + Math.pow(phaseCurrentA, 2) * 0.0022;
  const ctrlCooling = (prev.controllerTempC - inputs.ambientTempC) * (0.06 + Math.abs(speedKph) * 0.003);
  const controllerTempC = prev.controllerTempC + (ctrlHeatW * 0.025 - ctrlCooling) * dt;

  const mechPowerOutW = Math.abs(motorTorqueNm * ((motorRpm * 2 * Math.PI) / 60));
  const motorLossW = dcPowerW > 20 ? Math.max(10, dcPowerW - mechPowerOutW) : 0;
  const motorCooling = (prev.motorTempC - inputs.ambientTempC) * (0.05 + Math.abs(speedKph) * 0.0025);
  const motorTempC = prev.motorTempC + (motorLossW * 0.018 - motorCooling) * dt;

  const motorEfficiencyPct =
    dcPowerW > 40 ? Math.min(motor.maxEfficiencyPct, Math.max(18, (mechPowerOutW / dcPowerW) * 100)) : 0;

  const fluxWeakeningActivePct =
    absMotorRpm > baseNoLoadRpm && !driveBlocked
      ? Math.min(100, Math.round(((absMotorRpm - baseNoLoadRpm) / Math.max(100, maxAllowedRpm - baseNoLoadRpm)) * 100))
      : 0;

  const faults: ActiveFaults = {
    hallFault: false,
    brakeCut: inputs.brakeActive,
    throttleError,
    undervoltage,
    softUndervoltage,
    overvoltage,
    overcurrent: rawBatteryCurrentA > spec.bmsLevel1OvercurrentA,
    bmsCutoff,
    bmsTripReason,
    mcbTripped,
    controllerFailure: false,
    overheating,
  };

  return {
    socPct,
    packOcvV,
    packVoltageV,
    batteryCurrentA: circuitConnected ? rawBatteryCurrentA : inputs.charging ? -chargeInA : 0,
    batteryTempC,
    preDischargeProgress,
    bmsOvercurrentTimerS,
    bmsLevel2TimerS,

    controllerPowered,
    controllerReady,
    controllerTempC,
    busCurrentLimitActiveA: activeCurrentLimitA,
    phaseCurrentA,
    dcPowerW,
    effectiveVoltageV: packVoltageV,
    throttleVoltageV,
    fluxWeakeningActivePct,
    sportLogoutRemainingS,

    motorRpm,
    motorTorqueNm,
    motorPowerW: mechPowerOutW,
    motorEfficiencyPct,
    motorTempC,
    hallState: getHallState(motorAngleDeg, votol.polePairs),
    wheelRpm,
    wheelTorqueNm,
    speedKph,
    wheelAngleDeg,
    motorAngleDeg,

    dcdcActive,
    dcdcOutputV,
    dcdcLoadW,
    dcdcOutputA,
    dcdcInputA,
    blinkPhaseOn,

    tripKm,
    odoKm,
    estimatedRangeKm,
    whConsumed,
    whRegen,

    faultCodeHex: computeFaultCodeHex(faults),
    faults,
    regenActive,
    sideStandLock,
  };
}
