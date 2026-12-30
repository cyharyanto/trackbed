// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Writes vehicles and trains as engine, wagon and consist files.

import { join } from 'node:path';
import { keep, n, root, write } from './files.mjs';

// The air brake of the European rules, which need 5 bar in the brake pipe, 1.5 bar less for full service, and then 3.8 bar in the brake cylinders:
// Commission Decision 2006/861/EC, annex I. https://www.legislation.gov.uk/eudn/2006/861/annex/annex/I/2006-07-28
const PIPE = 5;
const FULL_SERVICE = 1.5;
const CYLINDER = 3.8;
const EMPTY = 0.4; // where the rules stop the clock of a release
// The middle of what the same rules allow vehicles of passenger trains, in seconds: 3 to 5 to fill the cylinders, 15 to 20 to empty them.
const PASSENGER_TIMES = { fill: 4, empty: 17.5 };
// In metres. An ordinary size for one cylinder on each vehicle, assumed.
const PASSENGER_CYLINDER = { diameter: 0.355, stroke: 0.1 };
const RESERVOIR = 10; // the auxiliary reservoir holds the air of so many cylinders. Assumed
const PIPING = 0.2; // the pipes to the cylinder hold this share of its own air. Assumed
// The main reservoir: the compressor stops when it is full, and starts again when so little is left. In bar.
const MAIN = { full: 10, restart: 8 };
// A train with a second pipe fills the reservoirs of its wagons from that one, at this pressure. The brake pipe then only carries the command. In bar.
const FEED = 6;
const ATMOSPHERE = 1.013; // bar
const psi = bar => n(bar * 14.504);
const cubicFeet = ({ diameter, stroke }) => (Math.PI / 4) * diameter ** 2 * stroke * 35.315;

/**
 * A wagon: the distributor lets air from the auxiliary reservoir into the cylinder, and out of it through a fixed hole, the release choke. The air leaves
 * fast at first, then ever slower. Open Rails then lets the pressure fall by 2.5 times the given rate, times the pressure's share of the full one.
 * To fill the cylinder takes more air than its pressure says: the space that the piston leaves behind must first get the pressure of the atmosphere.
 */
function wagonBrake({ fill, empty }, cylinder) {
  const air = cubicFeet(cylinder);
  return `	TripleValveRatio ( ${n(CYLINDER / FULL_SERVICE)} )
	ORTSBrakeCylinderDiameter ( ${cylinder.diameter}m )
	ORTSBrakeCylinderPistonTravel ( ${cylinder.stroke}m )
	ORTSBrakeCylinderPipingVolume ( ${n(air * PIPING)} )
	ORTSAuxiliaryResCapacity ( ${n(air * RESERVOIR)} )
	MaxApplicationRate ( ${psi((0.95 * CYLINDER + ATMOSPHERE / (1 + PIPING)) / fill)} )
	MaxReleaseRate ( ${psi((CYLINDER * Math.log(CYLINDER / EMPTY)) / 2.5 / empty)} )`;
}

/**
 * A locomotive: the distributor works with a small volume of air, and a relay valve makes its pressure RELAY times as high for the cylinders, out of the main
 * reservoir. Without the relay valve Open Rails would stop at 3.6 bar, because there the distributor's own reservoir is always 2.5 times its volume.
 */
const RELAY = 1.25;
function engineBrake({ fill, empty }, cylinder) {
  const air = cubicFeet(cylinder);
  return `	TripleValveRatio ( ${n(CYLINDER / FULL_SERVICE / RELAY)} )
	ORTSMaxTripleValveCylinderPressure ( ${psi(CYLINDER / RELAY)} )
	ORTSBrakeRelayValveRatio ( ${RELAY} )
	ORTSBrakeCylinderVolume ( ${n(air)} )
	ORTSAuxiliaryResCapacity ( ${n(air)} )
	MaxApplicationRate ( ${psi((0.95 * CYLINDER) / fill / RELAY)} )
	MaxReleaseRate ( ${psi((CYLINDER - EMPTY) / empty / RELAY)} )`;
}

const brakeController = `	TrainBrakesControllerMinPressureReduction ( ${psi(0.5)} )
	TrainBrakesControllerMaxSystemPressure ( ${psi(PIPE)} )
	TrainBrakesControllerMaxReleaseRate ( 20 )
	TrainBrakesControllerMaxQuickReleaseRate ( 25 )
	TrainBrakesControllerMaxApplicationRate ( 10 )
	TrainBrakesControllerEmergencyApplicationRate ( 40 )
	TrainBrakesControllerFullServicePressureDrop ( ${psi(FULL_SERVICE)} )
	TrainPipeLeakRate ( 0 )
	EngineBrakesControllerMaxSystemPressure ( 50 )
	EngineBrakesControllerMaxReleaseRate ( 12 )
	EngineBrakesControllerMaxApplicationRate ( 12 )
	EngineBrakesControllerEmergencyApplicationRate ( 20 )
	EngineBrakesControllerFullServicePressureDrop ( 50 )`;
const brakeLevers = `		Brake_Train ( 0 1 0.05 0 NumNotches ( 3
			Notch ( 0 0 TrainBrakesControllerReleaseStart )
			Notch ( 0.04 1 TrainBrakesControllerGraduatedSelfLapLimitedStart )
			Notch ( 0.95 0 TrainBrakesControllerEmergencyStart )
		) )
		Brake_Engine ( 0 1 0.05 0 NumNotches ( 2
			Notch ( 0 0 EngineBrakesControllerReleaseStart )
			Notch ( 0.05 1 EngineBrakesControllerGraduatedSelfLapLimitedStart )
		) )`;

// What Open Rails takes at a standstill on dry rail, as a share of the weight: the formula of Curtius and Kniffler, 7.5 / (speed + 44) + 0.161.
/** The air in a vehicle's brake pipe, in cubic feet, for the inner width of the pipe in metres. */
const pipeVolume = ({ brakePipe, length }) => (Math.PI / 4) * brakePipe ** 2 * length * 35.315;
const STANDARD_GRIP = 7.5 / 44 + 0.161;

function vehicle(v) {
  const axles = v.axles ?? 4;
  const brake = (v.engine ? engineBrake : wagonBrake)(
    v.brakeTimes ?? PASSENGER_TIMES,
    v.brakeCylinder ?? PASSENGER_CYLINDER,
  );
  return `Wagon ( "${v.id}"
	Type ( ${v.engine ? 'Engine' : v.kind === 'freight' ? 'Freight' : 'Carriage'} )
	Name ( "${v.name}" )
	WagonShape ( none.s )
	Size ( ${v.width}m ${v.height}m ${v.length}m )
	Mass ( ${v.mass}t )
	WheelRadius ( ${v.wheel}m )
	NumWheels ( ${axles} )
	ORTSNumberAxles ( ${axles} )
	ORTSTrackGauge ( ${v.gauge}m )
	ORTSRigidWheelBase ( ${v.wheelbase}m )
	CentreOfGravity ( 0m ${v.gravity}m 0m )
	ORTSBearingType ( Roller )
	ORTSDavis_A ( ${v.davis[0]}N )
	ORTSDavis_B ( ${v.davis[1]} )
	ORTSDavis_C ( ${v.davis[2]} )
	Coupling (
		Type ( ${v.barCoupling ? 'Bar' : 'Automatic'} )
		Spring (
			Stiffness ( ${v.coupling.stiffness.map(s => s + 'N/m').join(' ')} )
			Damping ( ${v.coupling.damping.map(s => s + 'N/m/s').join(' ')} )
			Break ( ${v.coupling.strength.map(s => s + 'N').join(' ')} )
			r0 ( ${v.coupling.slack.map(s => s + 'm').join(' ')} )
		)
		CouplingHasRigidConnection ( ${v.barCoupling ? 1 : 0} )
	)
	BrakeSystemType ( "${v.feedPipe ? 'Air_twin_pipe' : 'Air_single_pipe'}" )
	BrakeEquipmentType ( "Distributor, Auxilary_reservoir" )
	MaxBrakeForce ( ${v.brake}N )
	MaxHandbrakeForce ( ${v.brake / 3}N )
	NumberOfHandbrakeLeverSteps ( 100 )
	BrakeCylinderPressureForMaxBrakeBrakeForce ( ${psi(CYLINDER)} )
${v.brakePipe ? `	BrakePipeVolume ( ${n(pipeVolume(v))} )\n` : ''}${brake}
	EmergencyBrakeResMaxPressure ( ${psi(PIPE)} )
	BrakeDistributorNormalFullReleasePressure ( 50 )
${v.grip ? `	ORTSAdhesion ( ORTSCurtius_Kniffler ( ${[7.5, 0.161].map(part => n((part * v.grip) / STANDARD_GRIP)).join(' 44 ')} 0.7 ) )` : ''}
${
  v.axleInertia
    ? `	ORTSAdhesion ( Wheelset (
		${Array.from({ length: v.engine ? 1 : 0 }, () => `Axle ( ORTSRadius ( ${v.wheel}m ) NumberWheelsetAxles ( ${axles} ) ORTSInertia ( ${v.axleInertia} ) Weight ( ${v.mass}t ) )`).join(' ')}
	) )`
    : ''
}
)`;
}

const feedPipe = v => (v.feedPipe ? `	AirBrakeMaxMainResPipePressure ( ${psi(FEED)} )\n` : '');

/**
 * The pull in one notch: a share of the most at a standstill, and from some speed on what its power allows, pull = power / speed.
 * As pairs of metres a second and newtons.
 */
function pullCurve({ force, power, speedKmh }, lever, share) {
  const most = force * 1000 * lever;
  const watts = power * 1000 * share;
  const fastest = speedKmh / 3.6;
  const points = [[0, most]];
  for (let speed = watts / most; speed < fastest; speed *= 1.25) {
    points.push([speed, watts / speed]);
  }
  points.push([fastest, Math.min(most, watts / fastest)], [fastest + 0.3, 0]);
  return points;
}

/** The notches of the power lever. Open Rails reads the engine's speed and power in each from the engine's own block, and the pull from curves. */
function notched(v) {
  const { rpm, power } = v.notches;
  const lever = i => (i + 1) / rpm.length;
  const row = pairs => pairs.map(pair => pair.map(value => n(value)).join(' ')).join(' ');
  const curve = (at, pairs) => `		${n(at)} ( ${row(pairs)} )`;
  // At idle the engine may turn as fast as in the first notch. A table needs speeds that rise.
  const speeds = rpm.map((speed, i) => [speed, v.power * 1000 * power[i]]);
  const table = rpm[0] > v.rpm[0] ? [[v.rpm[0], 0], ...speeds] : speeds;
  return `	ORTSDieselEngines ( 1
		Diesel (
			IdleRPM ( ${v.rpm[0]} )
			MaxRPM ( ${v.rpm[1]} )
			MaximalPower ( ${v.power}kW )
			DieselPowerTab ( ${row(table)} )
			ThrottleRPMTab ( ${row([[0, v.rpm[0]], ...rpm.map((speed, i) => [lever(i) * 100, speed])])} )
		)
	)
	ORTSMaxTractiveForceCurves (
${[
  curve(0, [
    [0, 0],
    [100, 0],
  ]),
  ...rpm.map((_, i) => curve(lever(i), pullCurve(v, lever(i), power[i]))),
].join('\n')}
	)
`;
}

/** The places of the power lever: notches, or a lever that slides. */
const throttle = ({ notches }) => {
  const count = notches?.rpm.length ?? 0;
  const places = Array.from({ length: count + 1 }, (_, i) => `Notch ( ${n(i / count)} 0 Dummy )`);
  return count
    ? `Throttle ( 0 1 ${n(1 / count)} 0 NumNotches ( ${count + 1} ${places.join(' ')} ) )`
    : 'Throttle ( 0 1 0.05 0 NumNotches ( 0 ) )';
};

function engine(v) {
  return `${vehicle({ ...v, engine: true })}
Engine ( "${v.id}"
	Wagon ( "${v.id}" )
	Type ( Diesel )
	Name ( "${v.name}" )
	MaxPower ( ${v.power}kW )
	MaxForce ( ${v.force}kN )
	MaxContinuousForce ( ${v.force * 0.7}kN )
${v.slipControl ? '	ORTSSlipControlSystem ( Full )\n' : ''}	MaxVelocity ( ${v.speedKmh}km/h )
	WheelRadius ( ${v.wheel}m )
	NumWheels ( ${v.axles ?? 4} )
	DieselEngineIdleRPM ( ${v.rpm[0]} )
	DieselEngineMaxRPM ( ${v.rpm[1]} )
	DieselEngineMaxRPMChangeRate ( ${v.rpm[2]} )
	DieselUsedPerHourAtMaxPower ( ${v.power * 0.27}L )
	DieselUsedPerHourAtIdle ( ${Math.max(0.2, v.power * 0.01)}L )
	MaxDieselLevel ( ${v.fuel}L )
${v.notches ? notched(v) : ''}${v.pipeFeed ? `	ORTSBrakePipeChargingRate ( ${v.pipeFeed} )\n` : ''}	AirBrakesMainresvolume ( ${v.reservoir} )
${feedPipe(v)}	AirBrakesMainMaxAirPressure ( ${psi(MAIN.full)} )
	AirBrakesCompressorRestartPressure ( ${psi(MAIN.restart)} )
	AirBrakesAirCompressorPowerRating ( ${v.compressor} )
${brakeController}
	EngineControllers (
		${throttle(v)}
${brakeLevers}
		DirControl ( -1 1 1 0 NumNotches ( 0 ) )
	)
)`;
}

// A small two-cylinder engine with its own water and coal. Open Rails works out the boiler and fire from these.
function steamEngine(v) {
  const s = v.steam;
  return `${vehicle({ ...v, engine: true })}
Engine ( "${v.id}"
	Wagon ( "${v.id}" )
	Type ( Steam )
	Name ( "${v.name}" )
	MaxPower ( ${v.power}kW )
	MaxForce ( ${v.force}kN )
	MaxContinuousForce ( ${v.force}kN )
	MaxVelocity ( ${v.speedKmh}km/h )
	WheelRadius ( ${v.driver}m )
	NumWheels ( ${s.drivenAxles} )
	ORTSNumberDriveAxles ( ${s.drivenAxles} )
	ORTSDriveWheelWeight ( ${s.adhesiveMass}t )
	NumCylinders ( 2 )
	CylinderStroke ( ${s.stroke}m )
	CylinderDiameter ( ${s.bore}m )
	BoilerVolume ( ${s.boilerVolume}m^3 )
${
  s.shell
    ? `	BoilerLength ( ${s.shell[0]}m )
	ORTSBoilerLength ( ${s.shell[0]}m )
	ORTSBoilerDiameter ( ${s.shell[1]}m )
	ORTSBoilerCrownHeight ( ${s.shell[2]}m )
	ORTSBoilerCrownCoverageHeight ( ${s.shell[3]}m )
	SteamGaugeGlassHeight ( ${s.shell[4]}m )
	ORTSWaterGaugeGlassHeight ( ${s.shell[4]}m )
`
    : ''
}	MaxBoilerPressure ( ${s.pressure} )
	MaxTenderCoalMass ( ${s.coal}kg )
	MaxTenderWaterMass ( ${s.water}kg )
	IsTenderRequired ( 0 )
	ORTSGrateArea ( ${s.grate}m^2 )
	ORTSEvaporationArea ( ${s.heating}m^2 )
	ORTSFuelCalorific ( 29000kJ/kg )
	ORTSSteamLocomotiveType ( Simple )
	ORTSSteamBoilerType ( Saturated )
	ORTSSteamFiremanMaxPossibleFiringRate ( ${s.firing}lb/h )
	SteamFiremanIsMechanicalStoker ( 0 )
	SafetyValvesSteamUsage ( ${s.safety}lb/h )
${v.pipeFeed ? `	ORTSBrakePipeChargingRate ( ${v.pipeFeed} )\n` : ''}	AirBrakesMainresvolume ( ${v.reservoir} )
${feedPipe(v)}	AirBrakesMainMaxAirPressure ( ${psi(MAIN.full)} )
	AirBrakesCompressorRestartPressure ( ${psi(MAIN.restart)} )
	AirBrakesAirCompressorPowerRating ( ${v.compressor} )
${brakeController}
	EngineControllers (
		Regulator ( 0 1 0.05 0 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		Cutoff ( -0.75 0.75 0.05 0.6 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		Injector1Water ( 0 1 0.05 0.5 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		Injector2Water ( 0 1 0.05 0.5 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		Blower ( 0 1 0.05 0 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		DampersFront ( 0 1 0.05 1 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
		FireDoor ( 0 1 0.1 0 NumNotches ( 1 Notch ( 0 1 Dummy ) ) )
${brakeLevers}
	)
)`;
}

export function train({ id, name, set, vehicles, speedKmh }) {
  for (const v of vehicles) {
    if (v.steam) {
      write(`TRAINS/TRAINSET/${set}/${v.id}.eng`, 'JINX0D0t______', steamEngine(v));
    } else if (v.power) {
      write(`TRAINS/TRAINSET/${set}/${v.id}.eng`, 'JINX0D0t______', engine(v));
    } else {
      write(`TRAINS/TRAINSET/${set}/${v.id}.wag`, 'JINX0D0t______', vehicle(v));
    }
  }
  // How a vehicle sounds and looks, for the page. Open Rails ignores these files.
  for (const v of vehicles) {
    for (const what of ['sound', 'look']) {
      if (v[what]) {
        keep(
          join(root, 'TRAINS', 'TRAINSET', set, `${v.id}.trackbed-${what}.json`),
          Buffer.from(JSON.stringify(v[what]) + '\n'),
        );
      }
    }
  }
  const cars = vehicles.map((v, i) =>
    v.power
      ? `\t\tEngine ( UiD ( ${i} ) EngineData ( ${v.id} ${set} ) )`
      : `\t\tWagon ( WagonData ( ${v.id} ${set} ) UiD ( ${i} ) )`,
  );
  write(
    `TRAINS/CONSISTS/${id}.con`,
    'JINX0D0t______',
    `Train (\n\tTrainCfg ( "${id}"\n\t\tName ( "${name}" )\n\t\tSerial ( 1 )\n\t\tMaxVelocity ( ${n(speedKmh / 3.6)} 1 )\n\t\tNextWagonUID ( ${vehicles.length} )\n\t\tDurability ( 1 )\n${cars.join('\n')}\n\t)\n)`,
  );
  return { id, name };
}
