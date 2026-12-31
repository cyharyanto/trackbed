// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Reads what stands on one tile of a route: houses, track, forests, signals and all the rest. Places are x to the east, y up and z to the south, in metres
// from the middle of the tile.

using System;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Orts.Formats.Msts;
using Orts.Parsers.Msts;

namespace Trackbed.Engine
{
    public static class WorldReader
    {
        const uint SharedShape = 0x00200000; // the flag of a thing whose shape lies with those that all routes share

        /// <summary>Everything that stands on one tile of a route.</summary>
        public static string Read(string route, string file)
        {
            var world = new WorldFile(ContentPaths.Whole(file));
            return JsonText.OfObject(writer =>
            {
                writer.WriteNumber("tileX", world.TileX);
                writer.WriteNumber("tileZ", world.TileZ);
                writer.WriteStartArray("things");
                foreach (var thing in world.Tr_Worldfile)
                {
                    var hasPlace = thing.Position != null && (thing.QDirection != null || thing.Matrix3x3 != null);
                    if (hasPlace)
                    {
                        WriteThing(writer, route, thing);
                    }
                }
                writer.WriteEndArray();
            });
        }

        static void WriteThing(Utf8JsonWriter writer, string route, WorldObject thing)
        {
            writer.WriteStartObject();
            writer.WriteString("kind", thing.GetType().Name.Replace("Obj", "").ToLowerInvariant());
            if (ShapeOf(route, thing) is { } shape)
            {
                writer.WriteString("shape", shape);
            }
            writer.WriteMatrix("place", PlaceOf(thing));
            writer.WriteNumber("flags", thing.StaticFlags);
            writer.WriteNumber("detail", thing.StaticDetailLevel);
            WriteOwn(writer, thing);
            writer.WriteEndObject();
        }

        /// <summary>The shape file that shows a thing, or null. A road that is laid over the ground has a picture instead.</summary>
        static string ShapeOf(string route, WorldObject thing)
        {
            if (thing is HazardObj hazard)
            {
                return ShapeOfHazard(route, hazard.FileName);
            }
            if (thing is TransferObj || string.IsNullOrEmpty(thing.FileName))
            {
                return null;
            }
            var isShared = thing is TrackObj || (thing.StaticFlags & SharedShape) != 0;
            return (isShared ? @"GLOBAL\SHAPES\" : $@"ROUTES\{route}\SHAPES\") + thing.FileName;
        }

        /// <summary>
        /// What may walk onto the line, such as a deer: a small file of the route names its shape. Without that file its own name is given, so that it is
        /// missed.
        /// </summary>
        static string ShapeOfHazard(string route, string name)
        {
            var file = $@"ROUTES\{route}\{name}";
            try
            {
                return @"GLOBAL\SHAPES\" + new HazardFile(ContentPaths.Whole(file)).Tr_HazardFile.FileName;
            }
            catch (Exception error) when (error is System.IO.IOException or STFException)
            {
                return file;
            }
        }

        /// <summary>What only things of one kind have.</summary>
        static void WriteOwn(Utf8JsonWriter writer, WorldObject thing)
        {
            switch (thing)
            {
                case ForestObj forest:
                    writer.WriteString("texture", forest.TreeTexture);
                    writer.WriteNumber("count", forest.Population);
                    writer.WriteNumbers("scale", forest.scaleRange.Minimum, forest.scaleRange.Maximum);
                    writer.WriteNumbers("area", forest.forestArea.X, forest.forestArea.Z);
                    writer.WriteNumbers("size", forest.treeSize.Width, forest.treeSize.Height);
                    break;
                case TransferObj transfer:
                    writer.WriteString("texture", transfer.FileName);
                    writer.WriteNumbers("size", transfer.Width, transfer.Height);
                    break;
                case SignalObj signal:
                    writer.WriteNumber("parts", signal.SignalSubObj);
                    break;
                case DyntrackObj track:
                    WriteSections(writer, track);
                    break;
            }
        }

        // The file always has five sections. Those that are not used have no number or no length.
        static void WriteSections(Utf8JsonWriter writer, DyntrackObj track)
        {
            writer.WriteStartArray("sections");
            foreach (var section in track.trackSections)
            {
                if (section.UiD == uint.MaxValue || (section.param1 == 0 && section.param2 == 0))
                {
                    continue;
                }
                writer.WriteStartArray();
                writer.WriteNumberValue(section.isCurved);
                writer.WriteNumberValue(section.param1);
                writer.WriteNumberValue(section.param2);
                writer.WriteEndArray();
            }
            writer.WriteEndArray();
        }

        static Matrix PlaceOf(WorldObject thing)
        {
            var turn = thing.Matrix3x3 is { } m
                ? new Matrix(m.AX, m.AY, -m.AZ, 0, m.BX, m.BY, -m.BZ, 0, -m.CX, -m.CY, m.CZ, 0, 0, 0, 0, 1)
                : Matrix.CreateFromQuaternion(new Quaternion(thing.QDirection.A, thing.QDirection.B, -thing.QDirection.C, thing.QDirection.D));
            return turn * Matrix.CreateTranslation(new Vector3(thing.Position.X, thing.Position.Y, -thing.Position.Z));
        }
    }
}
