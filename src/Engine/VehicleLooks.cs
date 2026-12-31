// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What a vehicle that brings its own pictures looks like: the shape files that show it, its lamps, and where its people look out from. Places are in metres
// from its middle, x to the right, y up and z to the back. Open Rails counts z to the front.

using System.Linq;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Orts.Formats.Msts;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems;

namespace Trackbed.Engine
{
    static class VehicleLooks
    {
        /// <summary>Writes nothing for a vehicle whose shape file is missing. The page then makes one.</summary>
        public static void Write(Utf8JsonWriter writer, MSTSWagon wagon)
        {
            if (string.IsNullOrEmpty(wagon.MainShapeFileName))
            {
                return;
            }
            WriteShapes(writer, wagon);
            if (!string.IsNullOrEmpty(wagon.InteriorShapeFileName))
            {
                writer.WriteString("inside", Beside(wagon, wagon.InteriorShapeFileName));
            }
            if (wagon.Lights != null)
            {
                WriteLights(writer, wagon.Lights);
            }
            if (wagon.PassengerViewpoints.Count > 0)
            {
                var seat = wagon.PassengerViewpoints[0];
                WriteEye(writer, "seat", seat.Location, seat.StartDirection);
            }
            if (wagon is MSTSLocomotive { CabViewList.Count: > 0 } engine)
            {
                WriteCab(writer, engine.CabViewList[0]);
            }
        }

        static string Beside(MSTSWagon wagon, string file) => ContentPaths.FolderOf(wagon) + "\\" + file;

        // The vehicle itself, and what it carries.
        static void WriteShapes(Utf8JsonWriter writer, MSTSWagon wagon)
        {
            writer.WriteStartArray("shapes");
            WriteShape(writer, Beside(wagon, wagon.MainShapeFileName));
            if (!string.IsNullOrEmpty(wagon.FreightShapeFileName))
            {
                WriteShape(writer, Beside(wagon, wagon.FreightShapeFileName));
            }
            foreach (var load in wagon.FreightAnimations?.Animations ?? new())
            {
                if (string.IsNullOrEmpty(load.ShapeFileName))
                {
                    continue;
                }
                if (load is FreightAnimationStatic still)
                {
                    WriteShape(writer, Beside(wagon, still.ShapeFileName), still.XOffset, still.YOffset, still.ZOffset, still.Flipped);
                }
                else if (load is FreightAnimationContinuous { LoadPerCent: > 0 } heap)
                {
                    WriteShape(writer, Beside(wagon, heap.ShapeFileName), y: heap.MinHeight + (heap.MaxHeight - heap.MinHeight) * heap.LoadPerCent / 100);
                }
            }
            writer.WriteEndArray();
        }

        static void WriteShape(Utf8JsonWriter writer, string path, float x = 0, float y = 0, float z = 0, bool isTurned = false)
        {
            writer.WriteStartObject();
            writer.WriteString("shape", path);
            WriteNumbers(writer, "at", x, y, -z);
            writer.WriteBoolean("turned", isTurned);
            writer.WriteEndObject();
        }

        static void WriteLights(Utf8JsonWriter writer, LightCollection lights)
        {
            writer.WriteStartArray("lights");
            foreach (var light in lights.Lights.Where(light => light.States.Count > 0 && light.ShapeIndex <= 0))
            {
                WriteLight(writer, light);
            }
            writer.WriteEndArray();
        }

        static void WriteLight(Utf8JsonWriter writer, Light light)
        {
            var state = light.States[0];
            writer.WriteStartObject();
            writer.WriteBoolean("cone", light.Type == LightType.Cone);
            WriteNumbers(writer, "at", state.Position.X, state.Position.Y, -state.Position.Z);
            WriteNumbers(writer, "colour", state.Color.R, state.Color.G, state.Color.B, state.Color.A);
            writer.WriteNumber("radius", state.Radius);
            writer.WriteNumber("angle", state.Angle);
            writer.WriteNumber("way", state.Azimuth.X);
            writer.WriteNumber("rise", state.Elevation.X);
            // Headlight, unit, control, time of day, coupling, by the numbers Open Rails gives the conditions. One set that holds is enough.
            writer.WriteStartArray("when");
            foreach (var when in light.Conditions)
            {
                WriteNumbers(writer, null, (int)when.Headlight, (int)when.Unit, (int)when.Control, (int)when.TimeOfDay, (int)when.Coupling);
            }
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        static void WriteCab(Utf8JsonWriter writer, CabView cab)
        {
            if (cab.ViewPointList.Count == 0)
            {
                return;
            }
            var eye = cab.ViewPointList[0];
            var picture = cab.CVFFile?.TwoDViews.Count > 0 ? cab.CVFFile.TwoDViews[0] : null;
            WriteEye(writer, "cab", eye.Location, eye.StartDirection, picture == null ? null : ContentPaths.Within(picture));
        }

        /// <summary>Where somebody looks out from. The way is in degrees: down, to the side, over.</summary>
        static void WriteEye(Utf8JsonWriter writer, string name, Vector3 at, Vector3 way, string picture = null)
        {
            writer.WriteStartObject(name);
            WriteNumbers(writer, "at", at.X, at.Y, -at.Z);
            WriteNumbers(writer, "way", way.X, way.Y, way.Z);
            if (picture != null)
            {
                writer.WriteString("picture", picture);
            }
            writer.WriteEndObject();
        }

        static void WriteNumbers(Utf8JsonWriter writer, string name, params float[] values)
        {
            if (name == null)
            {
                writer.WriteStartArray();
            }
            else
            {
                writer.WriteStartArray(name);
            }
            foreach (var value in values)
            {
                writer.WriteNumberValue(value);
            }
            writer.WriteEndArray();
        }
    }
}
