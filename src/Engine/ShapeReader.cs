// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Turns a shape file into lists that a graphics card takes as they are: vertices, corners, and a description of the parts in JSON.
//
// Places are x to the east, y up and z to the south, in metres. The file counts z to the north.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Orts.Formats.Msts;

namespace Trackbed.Engine
{
    public sealed class ShapeReader
    {
        const int NumbersOfVertex = 8; // place, normal, and place on the texture

        readonly shape shape;
        readonly bool isStill;
        readonly Matrix[] rest; // where each moving part is while nothing moves
        readonly List<float> vertices = new();
        readonly List<int> corners = new();

        ShapeReader(shape shape, bool isStill)
        {
            this.shape = shape;
            this.isStill = isStill;
            rest = shape.matrices.Select(Turned).ToArray();
            // As in Microsoft Train Simulator, the place of the first matrix counts for nothing when the first part hangs from it.
            var level = shape.lod_controls.FirstOrDefault()?.distance_levels.FirstOrDefault();
            var first = level?.sub_objects.FirstOrDefault()?.primitives.Cast<primitive>().FirstOrDefault();
            if (first != null && MatrixOf(first) == 0)
            {
                rest[0].Translation = Vector3.Zero;
            }
        }

        /// <summary>
        /// One shape file: the length of a description, the description as JSON, then vertices and corners.
        /// A vertex is a place, a normal and a place on the texture. Corners of a face run against the clock, seen from the front.
        /// </summary>
        /// <param name="isStill">True joins all moving parts where they rest, for things that never move.</param>
        public static byte[] Read(string path, bool isStill)
        {
            var reader = new ShapeReader(new ShapeFile(ContentPaths.Whole(path), true).shape, isStill);
            // The lists fill up while the description is written, so they are packed after it.
            var description = JsonText.OfObject(reader.Describe);
            return Pack(
                description,
                MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(reader.vertices)),
                MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(reader.corners)));
        }

        int MatrixOf(primitive piece) => shape.vtx_states[shape.prim_states[piece.prim_state_idx].ivtx_state].imatrix;

        void Describe(Utf8JsonWriter writer)
        {
            writer.WriteStartArray("matrices");
            for (var i = 0; i < rest.Length; i++)
            {
                writer.WriteStartObject();
                writer.WriteString("name", shape.matrices[i].Name);
                writer.WriteMatrix("rest", rest[i]);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
            writer.WriteStartArray("levels");
            foreach (var level in shape.lod_controls.SelectMany(control => control.distance_levels))
            {
                WriteLevel(writer, level);
            }
            writer.WriteEndArray();
            if (!isStill)
            {
                WriteAnimation(writer);
            }
        }

        /// <summary>The shape as it is drawn up to one distance. Pieces with the same paint that hang from the same matrix become one part.</summary>
        void WriteLevel(Utf8JsonWriter writer, distance_level level)
        {
            var parents = level.distance_level_header.hierarchy;
            writer.WriteStartObject();
            writer.WriteNumber("distance", level.distance_level_header.dlevel_selection);
            writer.WriteStartArray("parents");
            foreach (var parent in parents)
            {
                writer.WriteNumberValue(parent);
            }
            writer.WriteEndArray();
            writer.WriteStartArray("parts");
            var pieces = level.sub_objects.SelectMany(part => part.primitives.Cast<primitive>(), (part, piece) => (part, piece));
            foreach (var alike in pieces.GroupBy(one => (Paint: one.piece.prim_state_idx, Matrix: MatrixOf(one.piece))))
            {
                Matrix? placed = isStill ? Resting(parents, alike.Key.Matrix) : null;
                WritePart(writer, shape.prim_states[alike.Key.Paint], alike.Key.Matrix, alike, placed);
            }
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        /// <summary>Where a part rests in the whole shape: its own matrix, then that of its parent, and so on.</summary>
        Matrix Resting(int[] parents, int index)
        {
            var whole = Matrix.Identity;
            // A damaged file can name parents in a circle. No chain has more links than there are matrices.
            for (var steps = 0; index >= 0 && index < rest.Length && steps < rest.Length; steps++)
            {
                whole *= rest[index];
                index = index < parents.Length ? parents[index] : -1;
            }
            return whole;
        }

        void WritePart(Utf8JsonWriter writer, prim_state paint, int matrix, IEnumerable<(sub_object Part, primitive Piece)> pieces, Matrix? placed)
        {
            var firstVertex = vertices.Count / NumbersOfVertex;
            var firstCorner = corners.Count;
            var count = AddPieces(pieces, placed);
            var state = shape.vtx_states[paint.ivtx_state];
            var hasMapping = state.LightCfgIdx >= 0 && state.LightCfgIdx < shape.light_model_cfgs.Count;
            var mapping = hasMapping ? shape.light_model_cfgs[state.LightCfgIdx].uv_ops : null;
            writer.WriteStartObject();
            writer.WriteNumber("matrix", matrix);
            writer.WriteString("texture", paint.tex_idxs.Length > 0 ? shape.images[shape.textures[paint.tex_idxs[0]].iImage] : "");
            writer.WriteString("shader", shape.shader_names[paint.ishader]);
            writer.WriteBoolean("cutout", paint.alphatestmode == 1);
            writer.WriteNumber("light", state.LightMatIdx);
            writer.WriteNumber("edges", mapping?.Count > 0 ? mapping[0].TexAddrMode : 1);
            writer.WriteNumber("bias", paint.ZBias);
            writer.WriteNumber("vertex", firstVertex);
            writer.WriteNumber("vertices", count);
            writer.WriteNumber("corner", firstCorner);
            writer.WriteNumber("corners", corners.Count - firstCorner);
            writer.WriteEndObject();
        }

        /// <summary>Adds the faces of a part to the lists. Faces that share a vertex use it together. Gives the number of new vertices.</summary>
        int AddPieces(IEnumerable<(sub_object Part, primitive Piece)> pieces, Matrix? placed)
        {
            var known = new Dictionary<vertex, int>(ReferenceEqualityComparer.Instance);
            foreach (var (part, piece) in pieces)
            {
                foreach (var face in piece.indexed_trilist.vertex_idxs)
                {
                    // The file runs with the clock.
                    foreach (var index in new[] { face.a, face.c, face.b })
                    {
                        var vertex = part.vertices[index];
                        if (!known.TryGetValue(vertex, out var at))
                        {
                            at = known.Count;
                            known[vertex] = at;
                            AddVertex(vertex, placed);
                        }
                        corners.Add(at);
                    }
                }
            }
            return known.Count;
        }

        void AddVertex(vertex vertex, Matrix? placed)
        {
            var p = shape.points[vertex.ipoint];
            var n = shape.normals[vertex.inormal];
            var uv = vertex.vertex_uvs.Length > 0 ? shape.uv_points[vertex.vertex_uvs[0]] : new uv_point(0, 0);
            var place = new Vector3(p.X, p.Y, -p.Z);
            var normal = new Vector3(n.X, n.Y, -n.Z);
            if (placed is Matrix by)
            {
                place = Vector3.Transform(place, by);
                normal = Vector3.Transform(normal, by) - by.Translation; // a direction turns, and does not move
            }
            vertices.AddRange(new[] { place.X, place.Y, place.Z, normal.X, normal.Y, normal.Z, uv.U, uv.V });
        }

        void WriteAnimation(Utf8JsonWriter writer)
        {
            if (shape.animations == null || shape.animations.Count == 0)
            {
                return;
            }
            var animation = shape.animations[0];
            writer.WriteNumber("frames", animation.FrameCount);
            writer.WriteNumber("rate", animation.FrameRate);
            writer.WriteStartArray("moves");
            foreach (var node in animation.anim_nodes)
            {
                writer.WriteStartArray();
                foreach (var key in node.controllers.SelectMany(controller => controller))
                {
                    WriteKey(writer, key);
                }
                writer.WriteEndArray();
            }
            writer.WriteEndArray();
        }

        // A turn by quaternion, a slide by a place. Both are turned about to face the same way as the shape.
        static void WriteKey(Utf8JsonWriter writer, KeyPosition key)
        {
            var numbers = key switch
            {
                slerp_rot turn => new[] { turn.X, turn.Y, -turn.Z, turn.W },
                tcb_key turn => new[] { turn.X, turn.Y, -turn.Z, turn.W },
                linear_key slide => new[] { slide.X, slide.Y, -slide.Z },
                _ => Array.Empty<float>(),
            };
            writer.WriteStartArray();
            writer.WriteNumberValue(key.Frame);
            foreach (var number in numbers)
            {
                writer.WriteNumberValue(number);
            }
            writer.WriteEndArray();
        }

        static Matrix Turned(matrix m) => new(
            m.AX, m.AY, -m.AZ, 0,
            m.BX, m.BY, -m.BZ, 0,
            -m.CX, -m.CY, m.CZ, 0,
            m.DX, m.DY, -m.DZ, 1);

        // Numbers start at a multiple of four bytes, so the page can use them where they lie.
        static byte[] Pack(string text, ReadOnlySpan<byte> vertices, ReadOnlySpan<byte> corners)
        {
            const int HeadSize = 12; // three lengths of four bytes
            var words = Encoding.UTF8.GetBytes(text);
            var start = HeadSize + (words.Length + 3) / 4 * 4;
            var whole = new byte[start + vertices.Length + corners.Length];
            BitConverter.TryWriteBytes(whole.AsSpan(0), words.Length);
            BitConverter.TryWriteBytes(whole.AsSpan(4), vertices.Length);
            BitConverter.TryWriteBytes(whole.AsSpan(8), corners.Length);
            words.CopyTo(whole, HeadSize);
            vertices.CopyTo(whole.AsSpan(start));
            corners.CopyTo(whole.AsSpan(start + vertices.Length));
            return whole;
        }
    }
}
