// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Reads how the ground of a tile is covered: which pictures lie where, and how high the water stands. The heights are in a file of their own, as plain
// numbers, which the page reads by itself.

using System;
using System.Text.Json;
using Orts.Formats.Msts;

namespace Trackbed.Engine
{
    public static class GroundReader
    {
        const int UsualRepeat = 32; // how often the fine picture repeats, if the file does not say

        /// <summary>The name of the file that describes the ground at a tile. Size is 1, 2, 8 or 16 tiles across.</summary>
        public static string NameAt(int tileX, int tileZ, int size)
        {
            var zoom = (TileName.Zoom)(15 - (int)Math.Log2(size));
            TileName.Snap(ref tileX, ref tileZ, zoom);
            return $"{tileX},{tileZ},{TileName.FromTileXZ(tileX, tileZ, zoom)}";
        }

        public static string Read(string file)
        {
            var ground = new TerrainFile(ContentPaths.Whole(file)).terrain;
            return JsonText.OfObject(writer =>
            {
                var samples = ground.terrain_samples;
                writer.WriteNumber("samples", samples.terrain_nsamples);
                writer.WriteNumber("step", samples.terrain_sample_size);
                writer.WriteNumber("floor", samples.terrain_sample_floor);
                writer.WriteNumber("scale", samples.terrain_sample_scale);
                if (ground.terrain_water_height_offset is { } water)
                {
                    WriteWater(writer, water);
                }
                writer.WriteStartArray("covers");
                foreach (var cover in ground.terrain_shaders)
                {
                    WriteCover(writer, cover);
                }
                writer.WriteEndArray();
                WritePatches(writer, ground.terrain_patchsets[0]);
            });
        }

        // A corner left out takes the height of the south-west corner.
        static void WriteWater(Utf8JsonWriter writer, terrain_water_height_offset water)
        {
            float Or(float corner) => corner != 0 ? corner : water.SW;
            writer.WriteNumbers("water", Or(water.NW), Or(water.NE), Or(water.SW), Or(water.SE));
        }

        // A coarse picture, and a fine one that repeats over it.
        static void WriteCover(Utf8JsonWriter writer, terrain_shader cover)
        {
            var pictures = cover.terrain_texslots;
            var mappings = cover.terrain_uvcalcs;
            writer.WriteStartObject();
            writer.WriteString("texture", pictures[0].Filename);
            writer.WriteString("detail", pictures.Length > 1 ? pictures[1].Filename : "");
            writer.WriteNumber("repeat", mappings.Length > 1 && mappings[1].D != 0 ? mappings[1].D : UsualRepeat);
            writer.WriteEndObject();
        }

        static void WritePatches(Utf8JsonWriter writer, terrain_patchset patches)
        {
            writer.WriteNumber("across", patches.terrain_patchset_npatches);
            writer.WriteStartArray("patches");
            foreach (var patch in patches.terrain_patchset_patches)
            {
                writer.WriteNumbers(null, patch.Flags, patch.ShaderIndex, patch.X, patch.Y, patch.W, patch.B, patch.C, patch.H);
            }
            writer.WriteEndArray();
        }
    }
}
