// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Reads what a route and its trains look like, with Open Rails' own file readers, and hands it over in a form that a
// picture can be made from at once. It needs no simulation, so it can run apart from one.
//
// Places are given as the simulation gives them: x to the east, y up, z to the south, in metres from the middle of a tile.
// Matrices are in rows, with vectors on the left, which is also the order in which WebGL keeps its columns.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Orts.Formats.Msts;
using Orts.Formats.OR;
using Trackbed.Platform;

namespace Trackbed.Engine
{
    public static class Scenery
    {
        static string Whole(string path) => Session.ContentFolder + "\\" + path;

        public static void Prepare()
        {
            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        }

        /// <summary>The routes and trains in a folder, by the names their makers gave them.</summary>
        public static string Offered() => Json(writer =>
        {
            Each(writer, "routes", VirtualFolder.GetDirectories(Whole("ROUTES")).SelectMany(folder => VirtualFolder.GetFiles(folder, "*.trk").Take(1)), file =>
            {
                var route = new RouteFile(file).Tr_RouteFile;
                Words(writer, ("file", Last(file[..file.LastIndexOf('\\')])), ("name", route.Name), ("about", route.Description));
            });
            var engines = new Dictionary<string, (string name, string about)>();
            Each(writer, "trains", VirtualFolder.GetFiles(Whole(@"TRAINS\CONSISTS"), "*.con"), file =>
            {
                var train = new ConsistFile(file, false).Train.TrainCfg;
                // The first engine says what the train is driven from. A train without one cannot be driven.
                var first = train.WagonList.First(vehicle => vehicle.IsEngine);
                var path = Whole($@"TRAINS\TRAINSET\{first.Folder}\{first.Name}.eng");
                if (!engines.TryGetValue(path, out var engine))
                {
                    var words = new EngineFile(path);
                    engines[path] = engine = (string.IsNullOrWhiteSpace(words.Name) ? first.Name : words.Name, words.Description);
                }
                Words(writer, ("file", Stem(file)), ("name", string.IsNullOrWhiteSpace(train.Name) || train.Name == "Loose consist." ? Stem(file) : train.Name), ("engine", engine.name), ("about", engine.about));
                writer.WriteNumber("vehicles", train.WagonList.Count);
            });
        });

        /// <summary>The runs and activities of one route.</summary>
        public static string Runs(string route) => Json(writer =>
        {
            Each(writer, "paths", VirtualFolder.GetFiles(Whole($@"ROUTES\{route}\PATHS"), "*.pat"), file =>
            {
                var path = new PathFile(file);
                if (!path.IsPlayerPath) throw new InvalidDataException("for other trains");
                Words(writer, ("file", Stem(file)), ("name", path.Name), ("start", path.Start), ("end", path.End));
            });
            Each(writer, "activities", VirtualFolder.GetFiles(Whole($@"ROUTES\{route}\ACTIVITIES"), "*.act"), file =>
            {
                var activity = new ActivityFile(file, true, false).Tr_Activity.Tr_Activity_Header;
                Words(writer, ("file", Stem(file)), ("name", activity.Name), ("about", activity.Description), ("briefing", activity.Briefing));
                writer.WriteString("time", $"{activity.StartTime.Hour:00}:{activity.StartTime.Minute:00}");
                writer.WriteNumber("season", (int)activity.Season);
                writer.WriteString("lasts", activity.Duration.FormattedDurationTime());
                writer.WriteNumber("weather", (int)activity.Weather);
                writer.WriteNumber("difficulty", (int)activity.Difficulty);
            });
            Each(writer, "timetables", Timetables(route), file =>
            {
                var table = new TimetableFileLite(file);
                Words(writer, ("file", Last(file)), ("name", table.Description), ("about", table.Briefing));
                writer.WriteStartArray("trains");
                foreach (var train in table.Trains)
                {
                    writer.WriteStartObject();
                    Words(writer, ("name", train.Train), ("consist", train.LeadingConsist), ("path", train.Path), ("time", train.StartTime), ("briefing", train.Briefing));
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            });
        });

        static IEnumerable<string> Timetables(string route) =>
            new[] { "*.timetable_or", "*.timetable-or" }.SelectMany(ending => VirtualFolder.GetFiles(Whole($@"ROUTES\{route}\ACTIVITIES\OPENRAILS"), ending));

        // A file that cannot be read is marked with its fault, so that one bad file does not hide the rest.
        static void Each(Utf8JsonWriter writer, string name, IEnumerable<string> files, Action<string> describe)
        {
            writer.WriteStartArray(name);
            foreach (var file in files)
            {
                writer.WriteStartObject();
                try { describe(file); }
                catch (Exception error) { writer.WriteString("fault", error.Message); }
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        static void Words(Utf8JsonWriter writer, params (string name, string text)[] words) { foreach (var (name, text) in words) writer.WriteString(name, text?.Trim() ?? ""); }
        static string Last(string path) => path[(path.LastIndexOf('\\') + 1)..];
        static string Stem(string path) => Last(path)[..^4];

        /// <summary>
        /// One shape file: the length of a description, the description as JSON, then vertices and corners.
        /// A vertex is a place, a normal and a place on the texture. Corners of a face run against the clock, seen from the front.
        /// </summary>
        /// <param name="still">True joins all moving parts where they rest, for things that never move.</param>
        public static byte[] Shape(string path, bool still)
        {
            var shape = new ShapeFile(Whole(path), true).shape;
            var rest = shape.matrices.Select(Turned).ToArray();
            // As in Microsoft Train Simulator, the place of the first matrix counts for nothing when the first part hangs from it.
            var first = shape.lod_controls.FirstOrDefault()?.distance_levels.FirstOrDefault()?.sub_objects.FirstOrDefault()?.primitives.Cast<primitive>().FirstOrDefault();
            if (first != null && shape.vtx_states[shape.prim_states[first.prim_state_idx].ivtx_state].imatrix == 0) rest[0].Translation = Vector3.Zero;
            var vertices = new List<float>();
            var corners = new List<int>();
            var text = Json(writer =>
            {
                writer.WriteStartArray("matrices");
                for (var i = 0; i < rest.Length; i++)
                {
                    writer.WriteStartObject();
                    writer.WriteString("name", shape.matrices[i].Name);
                    Write(writer, "rest", rest[i]);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
                writer.WriteStartArray("levels");
                foreach (var level in shape.lod_controls.SelectMany(control => control.distance_levels))
                {
                    var parents = level.distance_level_header.hierarchy;
                    writer.WriteStartObject();
                    writer.WriteNumber("distance", level.distance_level_header.dlevel_selection);
                    writer.WriteStartArray("parents");
                    foreach (var parent in parents) writer.WriteNumberValue(parent);
                    writer.WriteEndArray();
                    writer.WriteStartArray("parts");
                    var pieces = level.sub_objects.SelectMany(part => part.primitives.Cast<primitive>(), (part, piece) => (part, piece));
                    foreach (var alike in pieces.GroupBy(p => (p.piece.prim_state_idx, matrix: shape.vtx_states[shape.prim_states[p.piece.prim_state_idx].ivtx_state].imatrix)))
                        Part(writer, shape, alike.Key.prim_state_idx, alike.Key.matrix, alike, still ? Resting(rest, parents, alike.Key.matrix) : null, vertices, corners);
                    writer.WriteEndArray();
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
                if (!still) Animations(writer, shape);
            });
            return Pack(text, MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(vertices)), MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(corners)));
        }

        static void Part(Utf8JsonWriter writer, shape shape, int stateIndex, int matrix, IEnumerable<(sub_object part, primitive piece)> pieces, Matrix? placed, List<float> vertices, List<int> corners)
        {
            var state = shape.prim_states[stateIndex];
            var vertexState = shape.vtx_states[state.ivtx_state];
            var mapping = vertexState.LightCfgIdx >= 0 && vertexState.LightCfgIdx < shape.light_model_cfgs.Count ? shape.light_model_cfgs[vertexState.LightCfgIdx].uv_ops : null;
            int firstVertex = vertices.Count / 8, firstCorner = corners.Count;
            var known = new Dictionary<vertex, int>(ReferenceEqualityComparer.Instance);
            foreach (var (part, piece) in pieces)
                foreach (var face in piece.indexed_trilist.vertex_idxs)
                    foreach (var index in new[] { face.a, face.c, face.b })
                    {
                        var vertex = part.vertices[index];
                        if (!known.TryGetValue(vertex, out var at))
                        {
                            known[vertex] = at = known.Count;
                            var p = shape.points[vertex.ipoint];
                            var n = shape.normals[vertex.inormal];
                            var uv = vertex.vertex_uvs.Length > 0 ? shape.uv_points[vertex.vertex_uvs[0]] : new uv_point(0, 0);
                            var place = new Vector3(p.X, p.Y, -p.Z);
                            var normal = new Vector3(n.X, n.Y, -n.Z);
                            if (placed is Matrix by) { place = Vector3.Transform(place, by); normal = Vector3.Transform(normal, by) - by.Translation; }
                            vertices.AddRange(new[] { place.X, place.Y, place.Z, normal.X, normal.Y, normal.Z, uv.U, uv.V });
                        }
                        corners.Add(at);
                    }
            writer.WriteStartObject();
            writer.WriteNumber("matrix", matrix);
            writer.WriteString("texture", state.tex_idxs.Length > 0 ? shape.images[shape.textures[state.tex_idxs[0]].iImage] : "");
            writer.WriteString("shader", shape.shader_names[state.ishader]);
            writer.WriteBoolean("cutout", state.alphatestmode == 1);
            writer.WriteNumber("light", vertexState.LightMatIdx);
            writer.WriteNumber("edges", mapping?.Count > 0 ? mapping[0].TexAddrMode : 1);
            writer.WriteNumber("bias", state.ZBias);
            writer.WriteNumber("vertex", firstVertex);
            writer.WriteNumber("vertices", known.Count);
            writer.WriteNumber("corner", firstCorner);
            writer.WriteNumber("corners", corners.Count - firstCorner);
            writer.WriteEndObject();
        }

        static Matrix Resting(Matrix[] rest, int[] parents, int index)
        {
            var whole = Matrix.Identity;
            for (var steps = 0; index >= 0 && index < rest.Length && steps < rest.Length; steps++, index = index < parents.Length ? parents[index] : -1)
                whole *= rest[index];
            return whole;
        }

        static void Animations(Utf8JsonWriter writer, shape shape)
        {
            if (shape.animations == null || shape.animations.Count == 0) return;
            var animation = shape.animations[0];
            writer.WriteNumber("frames", animation.FrameCount);
            writer.WriteNumber("rate", animation.FrameRate);
            writer.WriteStartArray("moves");
            foreach (var node in animation.anim_nodes)
            {
                writer.WriteStartArray();
                foreach (var controller in node.controllers)
                    foreach (var key in controller)
                    {
                        writer.WriteStartArray();
                        writer.WriteNumberValue(key.Frame);
                        // A turn by quaternion, a slide by a place. Both are turned about to face the same way as the shape.
                        if (key is slerp_rot slerp) foreach (var v in new[] { slerp.X, slerp.Y, -slerp.Z, slerp.W }) writer.WriteNumberValue(v);
                        else if (key is tcb_key tcb) foreach (var v in new[] { tcb.X, tcb.Y, -tcb.Z, tcb.W }) writer.WriteNumberValue(v);
                        else if (key is linear_key linear) foreach (var v in new[] { linear.X, linear.Y, -linear.Z }) writer.WriteNumberValue(v);
                        writer.WriteEndArray();
                    }
                writer.WriteEndArray();
            }
            writer.WriteEndArray();
        }

        /// <summary>What may walk onto the line, such as a deer: a small file of the route names its shape. Without that file its own name is given, so that it is missed.</summary>
        static string HazardShape(string route, string name)
        {
            var file = $@"ROUTES\{route}\{name}";
            try { return @"GLOBAL\SHAPES\" + new HazardFile(Whole(file)).Tr_HazardFile.FileName; }
            catch (Exception error) when (error is System.IO.IOException or Orts.Parsers.Msts.STFException) { return file; }
        }

        /// <summary>Everything that stands on one tile of a route.</summary>
        public static string World(string route, string file)
        {
            var world = new WorldFile(Whole(file));
            return Json(writer =>
            {
                writer.WriteNumber("tileX", world.TileX);
                writer.WriteNumber("tileZ", world.TileZ);
                writer.WriteStartArray("things");
                foreach (var thing in world.Tr_Worldfile)
                {
                    if (thing.Position == null || thing.QDirection == null && thing.Matrix3x3 == null) continue;
                    var everywhere = thing is TrackObj || (thing.StaticFlags & 0x00200000) != 0;
                    writer.WriteStartObject();
                    writer.WriteString("kind", thing.GetType().Name.Replace("Obj", "").ToLowerInvariant());
                    if (thing is HazardObj hazard) writer.WriteString("shape", HazardShape(route, hazard.FileName));
                    else if (thing is not TransferObj && !string.IsNullOrEmpty(thing.FileName)) writer.WriteString("shape", (everywhere ? @"GLOBAL\SHAPES\" : $@"ROUTES\{route}\SHAPES\") + thing.FileName);
                    Write(writer, "place", Placed(thing));
                    writer.WriteNumber("flags", thing.StaticFlags);
                    writer.WriteNumber("detail", thing.StaticDetailLevel);
                    switch (thing)
                    {
                        case ForestObj forest:
                            writer.WriteString("texture", forest.TreeTexture);
                            writer.WriteNumber("count", forest.Population);
                            Numbers(writer, "scale", forest.scaleRange.Minimum, forest.scaleRange.Maximum);
                            Numbers(writer, "area", forest.forestArea.X, forest.forestArea.Z);
                            Numbers(writer, "size", forest.treeSize.Width, forest.treeSize.Height);
                            break;
                        case TransferObj transfer:
                            writer.WriteString("texture", transfer.FileName);
                            Numbers(writer, "size", transfer.Width, transfer.Height);
                            break;
                        case SignalObj signal:
                            writer.WriteNumber("parts", signal.SignalSubObj);
                            break;
                        case DyntrackObj track:
                            writer.WriteStartArray("sections");
                            foreach (var section in track.trackSections)
                                if (section.UiD != uint.MaxValue && (section.param1 != 0 || section.param2 != 0))
                                {
                                    writer.WriteStartArray();
                                    writer.WriteNumberValue(section.isCurved);
                                    writer.WriteNumberValue(section.param1);
                                    writer.WriteNumberValue(section.param2);
                                    writer.WriteEndArray();
                                }
                            writer.WriteEndArray();
                            break;
                    }
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            });
        }

        /// <summary>The name of the file that describes the ground at a tile. Size is 1, 2, 8 or 16 tiles across.</summary>
        public static string GroundName(int tileX, int tileZ, int size)
        {
            var zoom = (TileName.Zoom)(15 - (int)Math.Log2(size));
            TileName.Snap(ref tileX, ref tileZ, zoom);
            return $"{tileX},{tileZ},{TileName.FromTileXZ(tileX, tileZ, zoom)}";
        }

        /// <summary>How one tile of ground is covered. Its heights are in a file of their own, as plain numbers.</summary>
        public static string Ground(string file)
        {
            var ground = new TerrainFile(Whole(file)).terrain;
            var samples = ground.terrain_samples;
            var patches = ground.terrain_patchsets[0];
            return Json(writer =>
            {
                writer.WriteNumber("samples", samples.terrain_nsamples);
                writer.WriteNumber("step", samples.terrain_sample_size);
                writer.WriteNumber("floor", samples.terrain_sample_floor);
                writer.WriteNumber("scale", samples.terrain_sample_scale);
                if (ground.terrain_water_height_offset is { } water)
                {
                    // A corner left out takes the height of the south-west corner.
                    float Or(float corner) => corner != 0 ? corner : water.SW;
                    Numbers(writer, "water", Or(water.NW), Or(water.NE), Or(water.SW), Or(water.SE));
                }
                writer.WriteStartArray("covers");
                foreach (var cover in ground.terrain_shaders)
                {
                    writer.WriteStartObject();
                    writer.WriteString("texture", cover.terrain_texslots[0].Filename);
                    writer.WriteString("detail", cover.terrain_texslots.Length > 1 ? cover.terrain_texslots[1].Filename : "");
                    writer.WriteNumber("repeat", cover.terrain_uvcalcs.Length > 1 && cover.terrain_uvcalcs[1].D != 0 ? cover.terrain_uvcalcs[1].D : 32);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
                writer.WriteNumber("across", patches.terrain_patchset_npatches);
                writer.WriteStartArray("patches");
                foreach (var patch in patches.terrain_patchset_patches)
                    Numbers(writer, null, patch.Flags, patch.ShaderIndex, patch.X, patch.Y, patch.W, patch.B, patch.C, patch.H);
                writer.WriteEndArray();
            });
        }

        static Matrix Placed(WorldObject thing)
        {
            Matrix matrix;
            if (thing.Matrix3x3 is { } m)
                matrix = new Matrix(m.AX, m.AY, -m.AZ, 0, m.BX, m.BY, -m.BZ, 0, -m.CX, -m.CY, m.CZ, 0, 0, 0, 0, 1);
            else
                matrix = Matrix.CreateFromQuaternion(new Quaternion(thing.QDirection.A, thing.QDirection.B, -thing.QDirection.C, thing.QDirection.D));
            return matrix * Matrix.CreateTranslation(new Vector3(thing.Position.X, thing.Position.Y, -thing.Position.Z));
        }

        static Matrix Turned(matrix m) => new(m.AX, m.AY, -m.AZ, 0, m.BX, m.BY, -m.BZ, 0, -m.CX, -m.CY, m.CZ, 0, m.DX, m.DY, -m.DZ, 1);

        static void Write(Utf8JsonWriter writer, string name, Matrix m) =>
            Numbers(writer, name, m.M11, m.M12, m.M13, m.M14, m.M21, m.M22, m.M23, m.M24, m.M31, m.M32, m.M33, m.M34, m.M41, m.M42, m.M43, m.M44);

        static void Numbers(Utf8JsonWriter writer, string name, params float[] values)
        {
            if (name == null) writer.WriteStartArray(); else writer.WriteStartArray(name);
            foreach (var value in values) writer.WriteNumberValue(float.IsFinite(value) ? value : 0);
            writer.WriteEndArray();
        }

        static string Json(Action<Utf8JsonWriter> write)
        {
            using var stream = new MemoryStream();
            using (var writer = new Utf8JsonWriter(stream)) { writer.WriteStartObject(); write(writer); writer.WriteEndObject(); }
            return Encoding.UTF8.GetString(stream.ToArray());
        }

        // Numbers start at a multiple of four bytes, so the page can use them where they lie.
        static byte[] Pack(string text, ReadOnlySpan<byte> vertices, ReadOnlySpan<byte> corners)
        {
            var words = Encoding.UTF8.GetBytes(text);
            var start = 12 + (words.Length + 3) / 4 * 4;
            var whole = new byte[start + vertices.Length + corners.Length];
            BitConverter.TryWriteBytes(whole.AsSpan(0), words.Length);
            BitConverter.TryWriteBytes(whole.AsSpan(4), vertices.Length);
            BitConverter.TryWriteBytes(whole.AsSpan(8), corners.Length);
            words.CopyTo(whole, 12);
            vertices.CopyTo(whole.AsSpan(start));
            corners.CopyTo(whole.AsSpan(start + vertices.Length));
            return whole;
        }
    }
}
