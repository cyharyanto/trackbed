// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What the sounds of a vehicle follow: numbers such as its speed, and events such as the horn. The simulation announces both to its viewer, and this listens
// in the viewer's place. It changes nothing.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Orts.Common;
using Orts.Simulation.RollingStocks;
using EventHandler = Orts.Common.EventHandler;

namespace Trackbed.Engine
{
    /// <summary>Notes the events of one vehicle until somebody asks for them.</summary>
    sealed class VehicleEar : EventHandler
    {
        readonly List<Event> heard = new();

        public void HandleEvent(Event evt) => heard.Add(evt);
        public void HandleEvent(Event evt, object viewer) => heard.Add(evt);

        public Event[] Take()
        {
            if (heard.Count == 0) return Array.Empty<Event>();
            var all = heard.ToArray();
            heard.Clear();
            return all;
        }
    }

    sealed class VehicleSounds
    {
        /// <summary>The names are those of the sound files, with the number of the engine or cylinder where there can be several.</summary>
        static readonly (string Name, Func<MSTSWagon, float> Read)[] fields =
        {
            ("Speed", car => car.AbsSpeedMpS),
            ("Variable10", car => car.Variable1.ElementAtOrDefault(0)),
            ("Variable11", car => car.Variable1.ElementAtOrDefault(1)),
            ("Variable12", car => car.Variable1.ElementAtOrDefault(2)),
            ("Variable13", car => car.Variable1.ElementAtOrDefault(3)),
            ("Variable2", car => car.Variable2),
            ("Variable2Booster", car => car.Variable2_Booster),
            ("Variable3", car => car.Variable3),
            ("BrakeCyl", car => car.BrakeSystem?.GetCylPressurePSI() ?? 0),
            ("CurveForce", car => car.CurveForceNFiltered),
            ("AngleofAttack", car => car.CurveSquealAoAmRadFiltered),
            ("CarFriction", car => car.Train.WagonCoefficientFriction),
            ("WheelRPM", car => TurnsPerMinute(car.AbsWheelSpeedMpS, car.WheelRadiusM)),
            ("DriveWheelRPM", car => TurnsPerMinute(Math.Abs(car.DriveWheelSpeedMpS), car.DriverWheelRadiusM)),
            ("SteamLocomotiveNormalisedMEP", car => car.SteamLocomotiveNormalisedMEP),
            ("BackPressure", car => car.BackPressurePSIG),
            ("TractiveEffort", car => car.LocomotiveAxles.DriveForceN * Math.Sign(car.WheelSpeedMpS)),
            ("TractivePower", car => car.LocomotiveAxles.DrivePowerW),
            ("EngineRPM0", car => car.EnginesRPM.ElementAtOrDefault(0)),
            ("EnginePower0", car => car.EnginesPower.ElementAtOrDefault(0)),
            ("EngineTorque0", car => car.EnginesTorque.ElementAtOrDefault(0)),
        };

        readonly Dictionary<TrainCar, VehicleEar> ears = new();
        IReadOnlyList<TrainCar> followed;

        public static string[] Fields => fields.Select(one => one.Name).ToArray();

        static float TurnsPerMinute(float speed, float radius) => radius > 0 ? speed / (2 * MathF.PI * radius) * 60 : 0;

        void Follow(IReadOnlyList<TrainCar> roster)
        {
            foreach (var gone in ears.Keys.Except(roster).ToList())
            {
                (gone as MSTSWagon)?.EventHandlers.Remove(ears[gone]);
                ears.Remove(gone);
            }
            foreach (var car in roster.OfType<MSTSWagon>())
                if (!ears.ContainsKey(car)) car.EventHandlers.Add(ears[car] = new VehicleEar());
        }

        /// <summary>The numbers of all vehicles, one vehicle after the other.</summary>
        public static double[] Values(IReadOnlyList<TrainCar> roster)
        {
            var values = new double[roster.Count * fields.Length];
            for (var i = 0; i < roster.Count; i++)
                if (roster[i] is MSTSWagon car)
                    for (var k = 0; k < fields.Length; k++)
                    {
                        var value = fields[k].Read(car);
                        values[i * fields.Length + k] = float.IsFinite(value) ? value : 0;
                    }
            return values;
        }

        /// <summary>
        /// What happened since the last question, as [vehicle, event, vehicle, event, ...]. Listening starts with the first question, so that a drive without such
        /// sounds gathers nothing.
        /// </summary>
        public string Events(IReadOnlyList<TrainCar> roster)
        {
            if (!ReferenceEquals(followed, roster)) Follow(followed = roster);
            return SoundFiles.Json(writer =>
            {
                writer.WriteStartArray();
                for (var i = 0; i < roster.Count; i++)
                    if (ears.TryGetValue(roster[i], out var ear))
                        foreach (var heard in ear.Take())
                        {
                            writer.WriteNumberValue(i);
                            writer.WriteStringValue(heard.ToString());
                        }
                writer.WriteEndArray();
            });
        }

        /// <summary>The sound files that a vehicle names, as paths from the content folder. Which of them exist is for the reader to find out.</summary>
        public static void Describe(Utf8JsonWriter writer, MSTSWagon wagon, string folder)
        {
            var names = new[] { wagon.MainSoundFileNames, wagon.InteriorSoundFileNames, (wagon as MSTSLocomotive)?.CabSoundFileNames }
                .Where(list => list != null).SelectMany(list => list).Where(name => !string.IsNullOrWhiteSpace(name)).Distinct(StringComparer.OrdinalIgnoreCase);
            writer.WriteStartArray("sounds");
            foreach (var name in names) writer.WriteStringValue($@"{folder}\sound\{name}");
            writer.WriteEndArray();
        }
    }
}
