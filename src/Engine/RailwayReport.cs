// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What the page must know of the line: once what stays the same during a drive, and then again and again how the switches lie, what the signals show and
// which station comes next.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Orts.Common.Scripting;
using Orts.Formats.Msts;
using Orts.Simulation;
using Orts.Simulation.Physics;
using Orts.Simulation.Signalling;
using ORTS.Common;

namespace Trackbed.Engine
{
    sealed class RailwayReport
    {
        // Open Rails stands vehicles this far above the track line, whatever the gauge.
        const double RailTopM = 0.275;
        const double UsualGaugeM = 1.435;
        const float FarthestStationM = 20000;

        readonly Simulator simulator;
        readonly Origin origin;
        readonly List<SignalObject> signals;

        /// <summary>Make it when the trains are set out. The signals are there from then on, and stay the same ones.</summary>
        public RailwayReport(Simulator simulator, Origin origin)
        {
            this.simulator = simulator;
            this.origin = origin;
            var all = simulator.Signals.SignalObjects ?? Array.Empty<SignalObject>();
            signals = all.Where(signal => signal != null && signal.isSignalNormal()).ToList();
        }

        TrItem[] Items => simulator.TDB.TrackDB.TrItemTable;

        IEnumerable<TrackNode> SwitchNodes => simulator.TDB.TrackDB.TrackNodes.Where(node => node?.TrJunctionNode != null);

        /// <summary>Aspects of the signals listed by Description(), in the same order.</summary>
        public int[] Signals() => signals.Select(signal => (int)signal.this_sig_lr(MstsSignalFunction.NORMAL)).ToArray();

        /// <summary>The road each switch is set for: 0 for its first branch, 1 for its second. In the order Description() lists them.</summary>
        public int[] Switches() => SwitchNodes.Select(node => node.TrJunctionNode.SelectedRoute).ToArray();

        /// <summary>Describes what stays the same during a session: names, gauge, stations, signals and track sizes.</summary>
        public string Description() => JsonText.OfObject(writer =>
        {
            writer.WriteNumber("interfaceVersion", Session.InterfaceVersion);
            writer.WriteString("name", simulator.RouteName);
            writer.WriteNumber("gauge", simulator.RouteTrackGaugeM > 0 ? simulator.RouteTrackGaugeM : UsualGaugeM);
            writer.WriteNumber("railTop", RailTopM);
            writer.WriteNumber("trackParts", simulator.TDB.TrackDB.TrackNodes.Length);
            writer.WriteNumber("skippedScripts", ScriptManager.Skipped.Count);
            WritePlatforms(writer);
            WriteOrigin(writer);
            WriteSwitches(writer);
            WriteSignals(writer);
        });

        void WritePlatforms(Utf8JsonWriter writer)
        {
            writer.WriteStartArray("platforms");
            foreach (var platform in (Items ?? Array.Empty<TrItem>()).OfType<PlatformItem>())
            {
                // A platform has an item at each end. It is written once, with the first of them.
                var isKnown = platform.LinkedPlatformItemId < Items.Length;
                if (!isKnown || platform.TrItemId > platform.LinkedPlatformItemId)
                {
                    continue;
                }
                var other = Items[platform.LinkedPlatformItemId];
                writer.WriteStartObject();
                writer.WriteString("station", platform.Station);
                writer.WriteString("name", platform.ItemName);
                writer.WriteString("side", SideOf(platform.TrItemId));
                origin.WritePoint(writer, "from", platform.TileX, platform.TileZ, platform.X, platform.Y, platform.Z);
                origin.WritePoint(writer, "to", other.TileX, other.TileZ, other.X, other.Y, other.Z);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        // As seen looking from the platform's "from" end to its "to" end.
        string SideOf(uint item)
        {
            if (!simulator.Signals.PlatformXRefList.TryGetValue((int)item, out var index))
            {
                return "right";
            }
            var sides = simulator.Signals.PlatformDetailsList[index].PlatformSide;
            return sides[0] && !sides[1] ? "left" : "right";
        }

        void WriteOrigin(Utf8JsonWriter writer)
        {
            writer.WriteStartObject("origin");
            writer.WriteNumber("tileX", origin.TileX);
            writer.WriteNumber("tileZ", origin.TileZ);
            writer.WriteNumber("x", origin.X);
            writer.WriteNumber("z", origin.Z);
            writer.WriteEndObject();
        }

        // Each switch names the track parts it joins, and which end of each part meets it.
        void WriteSwitches(Utf8JsonWriter writer)
        {
            var shapes = simulator.TSectionDat.TrackShapes;
            writer.WriteStartArray("switches");
            foreach (var node in SwitchNodes)
            {
                var shape = node.TrJunctionNode.ShapeIndex;
                var stems = (int)node.Inpins;
                writer.WriteStartObject();
                origin.WritePoint(writer, "at", node.UiD.TileX, node.UiD.TileZ, node.UiD.X, node.UiD.Y, node.UiD.Z);
                writer.WriteNumber("clearance", shapes.ContainsKey(shape) ? shapes.Get(shape).ClearanceDistance : 0);
                WriteEnds(writer, "stems", node.TrPins.Take(stems));
                WriteEnds(writer, "branches", node.TrPins.Skip(stems));
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        static void WriteEnds(Utf8JsonWriter writer, string name, IEnumerable<TrPin> pins)
        {
            writer.WriteStartArray(name);
            foreach (var pin in pins)
            {
                writer.WriteStartObject();
                writer.WriteNumber("part", pin.Link);
                writer.WriteString("end", pin.Direction == 1 ? "start" : "end");
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        void WriteSignals(Utf8JsonWriter writer)
        {
            writer.WriteStartArray("signals");
            foreach (var signal in signals)
            {
                var place = signal.tdbtraveller;
                writer.WriteStartObject();
                origin.WritePoint(writer, "at", place.TileX, place.TileZ, place.X, place.Y, place.Z);
                writer.WriteNumber("heading", place.RotY);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        /// <summary>The next platform ahead of a train, measured along the track, or null.</summary>
        public string NextStation(Train train)
        {
            if (Items == null)
            {
                return "null";
            }
            var front = train.MUDirection == Direction.Reverse
                ? new Traveller(train.RearTDBTraveller, Traveller.TravellerDirection.Backward)
                : train.FrontTDBTraveller;
            PlatformItem nearest = null;
            var distance = float.MaxValue;
            foreach (var platform in Items.OfType<PlatformItem>())
            {
                var ahead = FarEndAhead(front, platform);
                if (ahead >= 0 && ahead < distance)
                {
                    nearest = platform;
                    distance = ahead;
                }
            }
            if (nearest == null)
            {
                return "null";
            }
            return JsonText.OfObject(writer =>
            {
                writer.WriteString("station", nearest.Station);
                writer.WriteNumber("distance", distance);
            });
        }

        /// <summary>
        /// Metres to the far end of a platform, so that a train standing at one is still told its name. Less than nothing if the platform is not ahead.
        /// </summary>
        float FarEndAhead(Traveller front, PlatformItem platform)
        {
            var ahead = DistanceTo(front, platform);
            if (ahead < 0)
            {
                return ahead;
            }
            var isKnown = platform.LinkedPlatformItemId < Items.Length;
            var other = isKnown ? Items[platform.LinkedPlatformItemId] as PlatformItem : null;
            return other == null ? ahead : Math.Max(ahead, DistanceTo(front, other));
        }

        static float DistanceTo(Traveller front, PlatformItem platform) =>
            front.DistanceTo(platform.TileX, platform.TileZ, platform.X, platform.Y, platform.Z, FarthestStationM);
    }
}
