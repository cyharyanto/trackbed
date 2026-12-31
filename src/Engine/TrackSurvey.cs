// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Where the track lies. The page draws rails from it, and tools check with it how well the pieces of a route meet.

using System;
using System.Collections.Generic;
using Orts.Formats.Msts;
using Orts.Simulation;

namespace Trackbed.Engine
{
    sealed class TrackSurvey
    {
        const float LongestStepM = 10;
        const float ShortestStepM = 0.25f;

        readonly TrackNode[] nodes;
        readonly TrackSectionsFile sizes;
        readonly Origin origin;

        public TrackSurvey(Simulator simulator, Origin origin)
        {
            nodes = simulator.TDB.TrackDB.TrackNodes;
            sizes = simulator.TSectionDat;
            this.origin = origin;
        }

        /// <summary>
        /// Points along the centre of one part of the track, as x, y, z. The engine's own geometry is sampled,
        /// so whatever is drawn from it lies exactly under the wheels. Empty for parts with no length.
        /// </summary>
        public double[] Points(int index)
        {
            var node = index >= 0 && index < nodes.Length ? nodes[index] : null;
            var pieces = node?.TrVectorNode?.TrVectorSections;
            if (pieces == null || pieces.Length == 0)
            {
                return Array.Empty<double>();
            }
            var traveller = new Traveller(sizes, nodes, node);
            var points = new List<double>();
            AddPoint(points, traveller);
            // A step never runs past the end of a piece. One long step from a straight into a curve would cut the corner.
            var piece = 0;
            var pieceLeft = LengthOf(pieces[0]);
            for (var left = traveller.TrackNodeLength; left > 0.001f;)
            {
                while (pieceLeft < 0.001 && piece < pieces.Length - 1)
                {
                    piece++;
                    pieceLeft += LengthOf(pieces[piece]);
                }
                var step = Math.Min(left, StepOn(pieces[piece]));
                if (pieceLeft > 0.001)
                {
                    step = Math.Min(step, (float)pieceLeft);
                }
                traveller.Move(step);
                left -= step;
                pieceLeft -= step;
                AddPoint(points, traveller);
            }
            return points.ToArray();
        }

        void AddPoint(List<double> points, Traveller at)
        {
            points.Add(origin.East(at.TileX, at.X));
            points.Add(at.Y);
            points.Add(-origin.North(at.TileZ, at.Z));
        }

        // Curves are sampled closely enough to stay within 5 mm of the true arc.
        // The radius is the piece's own: at a joint the traveller still describes the piece behind it.
        float StepOn(TrVectorSection piece)
        {
            var radius = sizes.TrackSections.Get(piece.SectionIndex)?.SectionCurve?.Radius ?? 0;
            return radius > 0 ? Math.Clamp(MathF.Sqrt(0.04f * radius), ShortestStepM, LongestStepM) : LongestStepM;
        }

        double LengthOf(TrVectorSection piece)
        {
            var shape = sizes.TrackSections.Get(piece.SectionIndex);
            var curve = shape?.SectionCurve;
            return curve?.Radius > 0 ? curve.Radius * Math.Abs(curve.Angle) * Math.PI / 180 : shape?.SectionSize?.Length ?? 0;
        }

        /// <summary>
        /// How well neighbouring pieces of track meet, for tools that check a route. Seven numbers for each joint: the track
        /// part, how far along it, x, y, z, the gap in metres and the change of heading in radians between the place where one
        /// piece ends and the place the route gives for the next piece, switch or end.
        /// </summary>
        public double[] Joints()
        {
            var joints = new List<double>();
            for (var part = 0; part < nodes.Length; part++)
            {
                AddJoints(joints, part);
            }
            return joints.ToArray();
        }

        /// <summary>A place in metres from the origin: x to the east, y up, z to the north.</summary>
        readonly record struct Place(double X, double Y, double Z);

        Place PlaceOf(UiD end) => new(origin.East(end.TileX, end.X), end.Y, origin.North(end.TileZ, end.Z));
        Place StartOf(TrVectorSection piece) => new(origin.East(piece.TileX, piece.X), piece.Y, origin.North(piece.TileZ, piece.Z));

        /// <summary>The joints of one part: where it begins, between its pieces, and where it ends.</summary>
        void AddJoints(List<double> joints, int part)
        {
            var pieces = nodes[part]?.TrVectorNode?.TrVectorSections;
            if (pieces == null || pieces.Length == 0)
            {
                return;
            }
            var pins = nodes[part].TrPins;
            if (nodes[(int)pins[0].Link].UiD is { } start)
            {
                AddJoint(joints, part, 0, PlaceOf(start), StartOf(pieces[0]), 0);
            }
            var along = 0.0;
            for (var i = 0; i < pieces.Length; i++)
            {
                var (end, length, turn) = Follow(pieces[i]);
                along += length;
                if (i + 1 < pieces.Length)
                {
                    var next = pieces[i + 1];
                    AddJoint(joints, part, along, end, StartOf(next), next.AY - pieces[i].AY - turn);
                }
                else if (pins.Length > 1 && nodes[(int)pins[1].Link].UiD is { } last)
                {
                    AddJoint(joints, part, along, end, PlaceOf(last), 0);
                }
            }
        }

        static void AddJoint(List<double> joints, int part, double along, Place from, Place to, double turn)
        {
            var gap = Math.Sqrt(Math.Pow(from.X - to.X, 2) + Math.Pow(from.Y - to.Y, 2) + Math.Pow(from.Z - to.Z, 2));
            joints.AddRange(new[] { part, along, to.X, to.Y, -to.Z, gap, Math.IEEERemainder(turn, 2 * Math.PI) });
        }

        /// <summary>Where a piece ends when it is followed from its start, how long it is, and how far it turns in radians.</summary>
        (Place End, double Length, double Turn) Follow(TrVectorSection piece)
        {
            var shape = sizes.TrackSections.Get(piece.SectionIndex);
            double turn = 0;
            double length;
            double across = 0; // to the side, seen along the start of the piece
            double ahead;
            if (shape?.SectionCurve != null && shape.SectionCurve.Radius > 0)
            {
                var radius = shape.SectionCurve.Radius;
                turn = shape.SectionCurve.Angle * Math.PI / 180;
                length = radius * Math.Abs(turn);
                across = Math.Sign(turn) * radius * (1 - Math.Cos(turn));
                ahead = radius * Math.Abs(Math.Sin(turn));
            }
            else
            {
                length = shape?.SectionSize?.Length ?? 0;
                ahead = length;
            }
            var level = ahead * Math.Cos(piece.AX);
            var start = StartOf(piece);
            var end = new Place(
                start.X + Math.Cos(piece.AY) * across + Math.Sin(piece.AY) * level,
                start.Y - Math.Sin(piece.AX) * ahead,
                start.Z - Math.Sin(piece.AY) * across + Math.Cos(piece.AY) * level);
            return (end, length, turn);
        }
    }
}
