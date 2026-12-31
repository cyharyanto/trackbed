// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Describes one vehicle: what it is, how large, and how strong. VehicleLooks.cs adds how it looks, and VehicleSounds.cs which sound files it names.

using System;
using System.Collections.Generic;
using System.Text.Json;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems.Controllers;

namespace Trackbed.Engine
{
    static class VehicleReport
    {
        /// <param name="driven">The locomotive that the player drives.</param>
        public static void Write(Utf8JsonWriter writer, TrainCar car, MSTSLocomotive driven)
        {
            var wagon = car as MSTSWagon;
            var hasFile = wagon?.WagFilePath != null;
            writer.WriteStartObject();
            writer.WriteBoolean("player", car.Train == driven.Train);
            writer.WriteBoolean("driven", car == driven);
            writer.WriteNumber("train", car.Train.Number);
            writer.WriteString("name", hasFile ? ContentPaths.StemOf(wagon.WagFilePath).ToLowerInvariant() : "");
            writer.WriteString("power", PowerOf(car));
            writer.WriteString("kind", car is MSTSLocomotive ? "engine" : car.WagonType.ToString().ToLowerInvariant());
            writer.WriteNumber("length", car.CarLengthM);
            writer.WriteNumber("width", car.CarWidthM);
            writer.WriteNumber("height", car.CarHeightM);
            writer.WriteNumber("mass", car.MassKG);
            writer.WriteNumber("maxForce", car is MSTSLocomotive pulling ? pulling.MaxForceN : 0);
            writer.WriteNumber("wheelRadius", car is MSTSLocomotive engine ? engine.DriverWheelRadiusM : ((MSTSWagon)car).WheelRadiusM);
            if (car is MSTSDieselLocomotive { DieselEngines.Count: > 0 } diesel)
            {
                WriteDiesel(writer, diesel);
            }
            WriteNotches(writer, (car as MSTSLocomotive)?.ThrottleController);
            writer.WriteBoolean("flipped", car.Flipped);
            if (hasFile)
            {
                VehicleSounds.Describe(writer, wagon, ContentPaths.FolderOf(wagon));
                VehicleLooks.Write(writer, wagon);
            }
            writer.WriteEndObject();
        }

        static string PowerOf(TrainCar car) => car switch
        {
            MSTSSteamLocomotive => "steam",
            MSTSDieselLocomotive => "diesel",
            MSTSLocomotive => "electric",
            _ => "none",
        };

        static void WriteDiesel(Utf8JsonWriter writer, MSTSDieselLocomotive diesel)
        {
            writer.WriteStartArray("revs");
            writer.WriteNumberValue(diesel.DieselEngines[0].IdleRPM);
            writer.WriteNumberValue(diesel.DieselEngines[0].MaxRPM);
            writer.WriteEndArray();
            writer.WriteNumber("watts", diesel.MaxPowerW);
        }

        static void WriteNotches(Utf8JsonWriter writer, MSTSNotchController lever)
        {
            var places = PlacesOf(lever);
            if (places.Count == 0)
            {
                return;
            }
            writer.WriteStartArray("notches");
            foreach (var place in places)
            {
                writer.WriteNumberValue(Math.Round(place, 4));
            }
            writer.WriteEndArray();
        }

        /// <summary>The only places where a lever stays, from 0 to 1. None for a lever that slides, all the way or in part.</summary>
        static List<float> PlacesOf(MSTSNotchController lever)
        {
            var places = new List<float>();
            if (lever == null || lever.NotchCount() < 2)
            {
                return places;
            }
            // The controller tells only about the notch where it stands, so a copy is put in one after the other.
            var copy = new MSTSNotchController(lever);
            for (var i = 0; i < lever.NotchCount(); i++)
            {
                copy.CurrentNotch = i;
                var notch = copy.GetCurrentNotch();
                if (notch == null || notch.Smooth)
                {
                    return new List<float>();
                }
                places.Add(notch.Value);
            }
            return places;
        }
    }
}
