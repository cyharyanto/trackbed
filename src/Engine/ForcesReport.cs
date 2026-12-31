// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What the player's train is doing, in SI units, for anyone who wants to look behind the picture.

using System;
using System.Linq;
using System.Text.Json;
using Orts.Simulation.Physics;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems.PowerTransmissions;

namespace Trackbed.Engine
{
    /// <summary>
    /// Motive and gravity forces are positive when they push the train the way its engine faces, and negative when they hold it back, so a climb gives a
    /// negative gravity force. The other forces are sizes: they always resist movement.
    /// </summary>
    static class ForcesReport
    {
        /// <summary>Slower to make than the state, so ask a few times a second and only while it is being read.</summary>
        public static string Of(MSTSLocomotive locomotive) => JsonText.OfObject(writer =>
        {
            var train = locomotive.Train;
            writer.WriteString("control", train.ControlMode.ToString());
            WriteTrain(writer, train, locomotive);
            WriteWheels(writer, locomotive);
            if (locomotive is MSTSDieselLocomotive diesel && diesel.DieselEngines.Count > 0)
            {
                WriteDiesel(writer, diesel);
            }
            if (locomotive is MSTSSteamLocomotive steam)
            {
                WriteSteam(writer, steam);
            }
            writer.WriteStartArray("vehicles");
            foreach (var car in train.Cars)
            {
                WriteVehicle(writer, car, locomotive);
            }
            writer.WriteEndArray();
        });

        static void WriteTrain(Utf8JsonWriter writer, Train train, TrainCar locomotive) => WriteGroup(writer, "train",
            ("mass", train.Cars.Sum(car => car.MassKG)),
            ("length", train.Length),
            ("speed", train.SpeedMpS),
            ("acceleration", train.AccelerationMpSpS.SmoothedValue),
            ("motive", train.Cars.Sum(car => Along(locomotive, car, car.MotiveForceN))),
            ("rolling", train.Cars.Sum(car => car.FrictionForceN)),
            ("gravity", train.Cars.Sum(car => Along(locomotive, car, car.GravityForceN))),
            ("curve", train.Cars.Sum(car => car.CurveForceN)),
            ("tunnel", train.Cars.Sum(car => car.TunnelForceN)),
            ("wind", train.Cars.Sum(car => car.WindForceN)),
            ("brake", train.Cars.Sum(car => car.BrakeForceN)));

        static void WriteWheels(Utf8JsonWriter writer, MSTSLocomotive locomotive)
        {
            var axles = locomotive.LocomotiveAxles;
            if (axles.Count == 0)
            {
                return;
            }
            var driven = axles.AxleList.Where(axle => axle.DriveType != AxleDriveType.NotDriven);
            WriteGroup(writer, "wheels",
                ("adhesiveWeight", driven.Sum(axle => axle.AxleWeightN)),
                ("adhesion", axles[0].AdhesionLimit),
                ("slipSpeed", axles[0].SlipSpeedMpS),
                ("slipping", locomotive.WheelSlip ? 1 : 0));
        }

        static void WriteDiesel(Utf8JsonWriter writer, MSTSDieselLocomotive diesel) => WriteGroup(writer, "diesel",
            ("speed", diesel.DieselEngines[0].RealRPM),
            ("power", diesel.DieselEngines[0].OutputPowerW),
            ("fuel", diesel.DieselLevelL));

        static void WriteSteam(Utf8JsonWriter writer, MSTSSteamLocomotive steam) => WriteGroup(writer, "steam",
            ("pressure", Readings.Pascals(steam.BoilerPressurePSI)),
            ("limit", Readings.Pascals(steam.MaxBoilerPressurePSI)),
            ("glass", Readings.WaterLevel(steam)),
            ("fire", steam.FireMassKG),
            ("cutoff", steam.CutoffController.CurrentValue),
            ("chest", Readings.Pascals(steam.SteamEngines[0].LogSteamChestPressurePSI)),
            ("meanPressure", Readings.Pascals(steam.SteamEngines[0].MeanEffectivePressurePSI)));

        static void WriteVehicle(Utf8JsonWriter writer, TrainCar car, TrainCar locomotive)
        {
            writer.WriteStartObject();
            writer.WriteString("name", (car as MSTSWagon)?.WagFilePath is { } path ? ContentPaths.StemOf(path) : car.CarID);
            WriteNumbers(writer,
                ("mass", car.MassKG),
                ("motive", Along(locomotive, car, car.MotiveForceN)),
                ("rolling", car.FrictionForceN),
                ("gravity", Along(locomotive, car, car.GravityForceN)),
                ("curve", car.CurveForceN),
                ("brake", car.BrakeForceN),
                ("pipe", Readings.Pascals(car.BrakeSystem?.BrakeLine1PressurePSI ?? 0)),
                ("cylinder", Readings.Pascals(car.BrakeSystem?.GetCylPressurePSI() ?? 0)),
                ("coupler", car.CouplerForceU),
                ("slack", car.CouplerSlackM));
            writer.WriteEndObject();
        }

        // Open Rails gives some forces in each vehicle's own direction, and a vehicle may stand the other way round.
        static double Along(TrainCar locomotive, TrainCar car, double force) => car.Flipped == locomotive.Flipped ? force : -force;

        static void WriteGroup(Utf8JsonWriter writer, string name, params (string Name, double Value)[] values)
        {
            writer.WriteStartObject(name);
            WriteNumbers(writer, values);
            writer.WriteEndObject();
        }

        static void WriteNumbers(Utf8JsonWriter writer, params (string Name, double Value)[] values)
        {
            foreach (var (name, value) in values)
            {
                writer.WriteNumber(name, double.IsFinite(value) ? Math.Round(value, 4) : 0);
            }
        }
    }
}
