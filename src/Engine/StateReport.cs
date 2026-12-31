// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// A moment of the drive as one flat list of numbers, sixty times a second: first the train that is driven, then every vehicle.

using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xna.Framework;
using Orts.Formats.Msts;
using Orts.Simulation;
using Orts.Simulation.Physics;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems.Brakes.MSTS;
using Orts.Simulation.Signalling;
using ORTS.Common;

namespace Trackbed.Engine
{
    sealed class StateReport
    {
        /// <summary>The train that is driven, at the moment that is reported.</summary>
        readonly record struct Moment(MSTSLocomotive Locomotive, double Clock, int RosterVersion)
        {
            public Train Train => Locomotive.Train;
            public SignalObject Signal => Train.NextSignalObject[0];
            public bool HasAir => Locomotive.BrakeSystem is AirSinglePipe;
            public MSTSSteamLocomotive Boiler => Locomotive as MSTSSteamLocomotive;
        }

        /// <summary>
        /// The numbers of the train, each with its name. They are sent in this order, before those of the vehicles. types/engine.ts says what each one means,
        /// and scripts/check-types.mjs compares the names.
        /// </summary>
        static readonly (string Name, Func<Moment, double> Read)[] trainNumbers =
        {
            ("time", now => now.Clock),
            ("speed", now => now.Locomotive.SpeedMpS),
            ("throttle", now => now.Locomotive.ThrottlePercent),
            ("reverser", now => WayOf(now.Locomotive)),
            ("trainBrake", now => BrakeValve.Position(now.Locomotive)),
            ("engineBrake", now => (now.Locomotive.EngineBrakeController?.CurrentValue ?? 0) * 100),
            ("brakePipe", now => Readings.Pascals(now.Locomotive.BrakeSystem.BrakeLine1PressurePSI)),
            ("brakeCylinder", now => Readings.Pascals(now.Locomotive.BrakeSystem.GetCylPressurePSI())),
            ("force", now => PullOf(now.Locomotive)),
            ("gradient", now => now.Locomotive.CurrentElevationPercent * (now.Locomotive.Flipped ? 1 : -1)),
            ("speedLimit", now => now.Train.AllowedMaxSpeedMpS),
            ("distance", now => now.Train.DistanceTravelledM),
            ("signalAspect", now => now.Signal == null ? -1 : (int)now.Signal.this_sig_lr(MstsSignalFunction.NORMAL)),
            ("signalDistance", now => now.Signal == null ? -1 : now.Train.DistanceToSignal ?? -1),
            ("engineSpeed", now => TurnsOf(now.Locomotive)),
            ("rosterVersion", now => now.RosterVersion),
            // 0 without a boiler.
            ("boilerPressure", now => Readings.Pascals(now.Boiler?.BoilerPressurePSI ?? 0)),
            ("boilerLimit", now => Readings.Pascals(now.Boiler?.MaxBoilerPressurePSI ?? 0)),
            ("waterLevel", now => now.Boiler == null ? 0 : Readings.WaterLevel(now.Boiler)),
            ("fire", now => now.Boiler?.FireRatio ?? 0),
            ("cutoff", now => (now.Boiler?.CutoffController.CurrentValue ?? 0) * 100),
            // What the brake screen of a cab shows besides the pipe and the cylinder. -1 for a train without air brakes.
            ("equalizing", now => now.HasAir ? Readings.Pascals(now.Train.EqualReservoirPressurePSIorInHg) : -1),
            ("pipeRear", now => now.HasAir ? Readings.Pascals(now.Train.Cars[^1].BrakeSystem.BrakeLine1PressurePSI) : -1),
            ("mainReservoir", now => now.HasAir ? Readings.Pascals(now.Locomotive.MainResPressurePSI) : -1),
            ("pipeFlow", now => now.HasAir ? now.Locomotive.FilteredBrakePipeFlowM3pS : -1),
        };

        public static readonly string[] StateFields = trainNumbers.Select(number => number.Name).ToArray();

        /// <summary>The numbers of each vehicle, in the order that WriteVehicle writes them.</summary>
        public static readonly string[] VehicleFields =
        {
            "x", "y", "z", "qx", "qy", "qz", "qw", "travelled", "exhaust", "darkness", "safetyValve", "cylinderCocks",
            "speed", "revs", "pull", "brake", "compressor",
        };

        /// <summary>Where a number of the train stands in the list.</summary>
        public static int IndexOf(string name)
        {
            var index = Array.IndexOf(StateFields, name);
            return index >= 0 ? index : throw new ArgumentException($"The state has no number called {name}.");
        }

        readonly Simulator simulator;
        readonly Origin origin;
        readonly Dictionary<TrainCar, double> travelled = new();

        public StateReport(Simulator simulator, Origin origin)
        {
            this.simulator = simulator;
            this.origin = origin;
        }

        /// <summary>Counts how far the wheels of each vehicle have rolled. Call it once after each step.</summary>
        public void Advance(IReadOnlyList<TrainCar> roster, double seconds)
        {
            foreach (var car in roster)
            {
                travelled[car] = travelled.GetValueOrDefault(car) + car.SpeedMpS * seconds;
            }
        }

        /// <param name="locomotive">The one that is driven now.</param>
        public double[] Numbers(MSTSLocomotive locomotive, IReadOnlyList<TrainCar> roster, int rosterVersion)
        {
            var numbers = new double[trainNumbers.Length + roster.Count * VehicleFields.Length];
            var now = new Moment(locomotive, simulator.ClockTime, rosterVersion);
            for (var i = 0; i < trainNumbers.Length; i++)
            {
                numbers[i] = trainNumbers[i].Read(now);
            }
            for (var i = 0; i < roster.Count; i++)
            {
                WriteVehicle(numbers.AsSpan(trainNumbers.Length + i * VehicleFields.Length), roster[i]);
            }
            return numbers;
        }

        static int WayOf(TrainCar locomotive) => locomotive.Direction switch
        {
            Direction.Forward => 1,
            Direction.Reverse => -1,
            _ => 0,
        };

        static float TurnsOf(TrainCar car) => car is MSTSDieselLocomotive { DieselEngines.Count: > 0 } diesel ? diesel.DieselEngines[0].RealRPM : 0;

        /// <summary>The numbers of one vehicle, in the order of VehicleFields. One reckoning gives several of them, so they are written as a row.</summary>
        void WriteVehicle(Span<double> numbers, TrainCar car)
        {
            var place = car.WorldPosition;
            var matrix = place.XNAMatrix;
            var rotation = Quaternion.CreateFromRotationMatrix(matrix);
            var (exhaust, darkness, safety, cocks) = Exhaust(car);
            numbers[0] = origin.East(place.TileX, matrix.Translation.X);
            numbers[1] = matrix.Translation.Y;
            numbers[2] = origin.South(place.TileZ, matrix.Translation.Z);
            numbers[3] = rotation.X;
            numbers[4] = rotation.Y;
            numbers[5] = rotation.Z;
            numbers[6] = rotation.W;
            numbers[7] = travelled.GetValueOrDefault(car);
            numbers[8] = exhaust;
            numbers[9] = darkness;
            numbers[10] = safety;
            numbers[11] = cocks;
            numbers[12] = car.SpeedMpS;
            numbers[13] = TurnsOf(car);
            numbers[14] = PullOf(car);
            numbers[15] = Readings.Pascals(car.BrakeSystem?.GetCylPressurePSI() ?? 0);
            numbers[16] = car is MSTSLocomotive { CompressorIsOn: true } ? 1 : 0;
        }

        static float PullOf(TrainCar car) => car is MSTSSteamLocomotive ? car.MotiveForceN : (car as MSTSLocomotive)?.TractiveForceN ?? 0;

        /// <summary>Amounts from 0 to 1, taken from what each engine is doing. How that looks and sounds is up to the page.</summary>
        static (double Exhaust, double Darkness, double Safety, double Cocks) Exhaust(TrainCar car) => car switch
        {
            MSTSDieselLocomotive { DieselEngines.Count: > 0 } diesel => ExhaustOf(diesel),
            MSTSSteamLocomotive steam => ExhaustOf(steam),
            _ => (0, 0, 0, 0),
        };

        static (double Exhaust, double Darkness, double Safety, double Cocks) ExhaustOf(MSTSDieselLocomotive diesel)
        {
            var engine = diesel.DieselEngines[0];
            var pace = engine.MaxRPM > 0 ? engine.RealRPM / engine.MaxRPM : 0;
            var load = Math.Clamp(Math.Abs(diesel.TractiveForceN * diesel.SpeedMpS) / Math.Max(1, diesel.MaxPowerW), 0, 1);
            var exhaust = engine.RealRPM > 0 ? 0.15 + 0.35 * pace + 0.5 * load : 0;
            return (exhaust, 0.25 + 0.5 * load, 0, 0);
        }

        static (double Exhaust, double Darkness, double Safety, double Cocks) ExhaustOf(MSTSSteamLocomotive steam)
        {
            var hasBoiler = steam.MaxBoilerPressurePSI > 0;
            var work = hasBoiler ? steam.ThrottlePercent / 100 * steam.BoilerPressurePSI / steam.MaxBoilerPressurePSI : 0;
            var smoke = steam.SmokeColor.SmoothedValue;
            var darkness = float.IsFinite(smoke) ? Math.Clamp(smoke, 0, 1) : 0;
            var safety = steam.SafetyValves1SteamVolumeM3pS > 0 ? 1 : 0;
            var cocks = steam.CylinderCocksAreOpen ? Math.Clamp(work + 0.15, 0, 1) : 0;
            return (Math.Clamp(work, 0, 1), darkness, safety, cocks);
        }
    }
}
