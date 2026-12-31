// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// The engine interface over Open Rails: commands and time go in, state and events come out.
// Nothing here draws, plays a sound, reads a key or waits for whoever is watching.
//
// Pattern: Facade. A caller sees this one class. The work is done by the parts beside it, each with one job, and none of them knows this class.
// Pattern: Adapter, for all of them together. Open Rails objects go in, and only plain numbers, names and JSON come out.
// Pattern: Memento, in Save and Resume. Whoever keeps a drive holds its bytes and never looks inside.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using Orts.Simulation;
using Orts.Simulation.RollingStocks;
using ORTS.Common;
using ORTS.Scripting.Api;

namespace Trackbed.Engine
{
    /// <summary>
    /// One drive on one railway. Open Rails keeps shared static state, so start each session in a fresh runtime.
    /// Positions are metres from the place where the drive began: x east, y up, z south, which is right-handed.
    /// </summary>
    public sealed class Session
    {
        /// <summary>The version of everything below, and of the bytes that Save() gives.</summary>
        public const int InterfaceVersion = 1;

        /// <summary>Content must be added to <see cref="Platform.VirtualFiles"/> below this folder.</summary>
        public const string ContentFolder = ContentPaths.Folder;

        /// <summary>Order of the numbers at the start of <see cref="State"/>. Vehicles follow.</summary>
        public static string[] StateFields => StateReport.StateFields;

        /// <summary>Numbers sent for each vehicle, in roster order.</summary>
        public static string[] VehicleFields => StateReport.VehicleFields;

        static readonly StringBuilder log = new();

        readonly Simulator simulator;
        readonly Origin origin;
        readonly ViewerStandIn viewer;
        readonly RailwayReport railway;
        readonly TrackSurvey track;
        readonly StateReport state;
        readonly DriverCommands commands;
        readonly VehicleSounds sounds = new();
        List<TrainCar> roster = new();
        int rosterVersion;

        /// <summary>Asked for each time, because a drive can go over to another locomotive.</summary>
        MSTSLocomotive Locomotive => (MSTSLocomotive)simulator.PlayerLocomotive;

        /// <summary>What Open Rails reported, kept even when a session fails to start.</summary>
        public static string Log => log.ToString();

        // --- to begin, to save and to go on. The order of the steps matters: another order gives another drive ---

        /// <param name="saved">What Save() gave, to go on with that drive. The options must be those it was started with.</param>
        public Session(SessionOptions options, byte[] saved = null)
        {
            FileCustoms.Follow();
            Trace.Listeners.Clear();
            Trace.Listeners.Add(new LogListener(log));

            simulator = Opening.Read(options);
            viewer = new ViewerStandIn(simulator);
            origin = saved == null ? Begin(options) : Resume(saved);
            railway = new RailwayReport(simulator, origin);
            track = new TrackSurvey(simulator, origin);
            state = new StateReport(simulator, origin);
            commands = new DriverCommands(viewer, railway);
            UpdateRoster();
        }

        Origin Begin(SessionOptions options)
        {
            Opening.Begin(simulator, options);
            PlacePlayer();
            var start = Origin.Of(simulator.PlayerLocomotive.WorldPosition);
            PrepareTrain();
            return start;
        }

        void PlacePlayer()
        {
            simulator.PlayerLocomotive ??= simulator.InitialPlayerLocomotive();
            simulator.Paused = false;
            viewer.TellWeather();
        }

        // The driver takes over a running engine, with the train held by its own brakes. A resumed train has its brakes as they were.
        void PrepareTrain()
        {
            var train = Locomotive.Train;
            Locomotive.LocomotivePowerSupply?.HandleEvent(PowerSupplyEvent.QuickPowerOn);
            Locomotive.SetDirection(Direction.Forward);
            Locomotive.SetThrottlePercent(0);
            Locomotive.SetEngineBrakePercent(0);
            foreach (var car in train.Cars)
            {
                car.BrakeSystem?.SetHandbrakePercent(0);
            }
            BrakeValve.Move(Locomotive, 0);
            train.UnconditionalInitializeBrakes();
            BrakeValve.HoldTrain(Locomotive);
        }

        /// <summary>
        /// The whole drive as it stands, to resume later. Open Rails writes its own part. Before it stand the things that its program keeps beside the
        /// simulation: the path, where the drive began, and the point that all places are measured from. The same build must read it again.
        /// </summary>
        public byte[] Save()
        {
            using var saved = new MemoryStream();
            using var writer = new BinaryWriter(saved);
            writer.Write(InterfaceVersion);
            writer.Write(simulator.PathName ?? "");
            writer.Write(simulator.InitialTileX);
            writer.Write(simulator.InitialTileZ);
            writer.Write((double)origin.TileX);
            writer.Write((double)origin.TileZ);
            writer.Write((double)origin.X);
            writer.Write((double)origin.Z);
            simulator.Save(writer);
            writer.Flush();
            return saved.ToArray();
        }

        /// <summary>Reads what Save() wrote, in the same order.</summary>
        Origin Resume(byte[] saved)
        {
            using var reader = new BinaryReader(new MemoryStream(saved));
            if (reader.ReadInt32() != InterfaceVersion)
            {
                throw new InvalidDataException("This drive was saved by another version of Trackbed.");
            }
            var path = reader.ReadString();
            var initialTileX = reader.ReadSingle();
            var initialTileZ = reader.ReadSingle();
            var tileX = (int)reader.ReadDouble();
            var tileZ = (int)reader.ReadDouble();
            var x = (float)reader.ReadDouble();
            var z = (float)reader.ReadDouble();
            simulator.Restore(reader, path, initialTileX, initialTileZ, Opening.Never);
            PlacePlayer();
            return new Origin(tileX, tileZ, x, z);
        }

        // --- what goes in ---

        public void Step(double seconds)
        {
            simulator.Update((float)seconds, (float)seconds);
            UpdateRoster();
            state.Advance(roster, seconds);
        }

        /// <summary>
        /// Applies a driving action. Percentages run from 0 to 100, and the train brake has its emergency position above that. Returns false if nothing came of
        /// it: see DriverCommands.
        /// </summary>
        public bool Command(string name, double value) => commands.Command(Locomotive, name, value);

        // --- what comes out ---

        /// <summary>This moment: the numbers of StateFields, then those of VehicleFields for each vehicle.</summary>
        public double[] State() => state.Numbers(Locomotive, roster, rosterVersion);

        /// <summary>What the player's train is doing, in SI units: see ForcesReport.</summary>
        public string Details() => ForcesReport.Of(Locomotive);

        /// <summary>Events since the last call, oldest first.</summary>
        public string Events() => viewer.Events();

        /// <summary>Describes what stays the same during a session: names, gauge, stations, signals and track sizes.</summary>
        public string Railway() => railway.Description();

        /// <summary>The road each switch is set for: 0 for its first branch, 1 for its second. In the order Railway() lists them.</summary>
        public int[] Switches() => railway.Switches();

        /// <summary>Aspects of the signals listed by Railway(), in the same order.</summary>
        public int[] Signals() => railway.Signals();

        /// <summary>The next platform ahead of the player's train, measured along the track, or null.</summary>
        public string NextStation() => railway.NextStation(Locomotive.Train);

        /// <summary>Points along one part of the track, as x, y, z. Empty for parts with no length.</summary>
        public double[] TrackPart(int index) => track.Points(index);

        /// <summary>How well neighbouring pieces of track meet: seven numbers for each joint, see TrackSurvey.</summary>
        public double[] Joints() => track.Joints();

        /// <summary>The instruments in the cab of the engine that is driven, and what they show, in the same order.</summary>
        public string Instruments() => JsonText.Of(writer => Cab.Describe(writer, Locomotive));
        public double[] InstrumentValues() => Cab.Values(Locomotive);

        /// <summary>What the sounds of the vehicles follow: names of the numbers, the numbers, and events. For content that brings its own sounds.</summary>
        public static string[] SoundFields => VehicleSounds.Fields;
        public double[] SoundValues() => VehicleSounds.Values(roster);
        public string SoundEvents() => sounds.Events(roster);

        /// <summary>Describes every vehicle, in the order State() reports them. Ask again when rosterVersion changes.</summary>
        public string Roster() => JsonText.Of(writer =>
        {
            writer.WriteStartArray();
            foreach (var car in roster)
            {
                VehicleReport.Write(writer, car, Locomotive);
            }
            writer.WriteEndArray();
        });

        void UpdateRoster()
        {
            var current = simulator.Trains.SelectMany(train => train.Cars).ToList();
            if (current.SequenceEqual(roster))
            {
                return;
            }
            roster = current;
            rosterVersion++;
        }

        sealed class LogListener : TraceListener
        {
            readonly StringBuilder log;
            public LogListener(StringBuilder log) => this.log = log;
            public override void Write(string message) => log.Append(message);
            public override void WriteLine(string message) => log.AppendLine(message);
        }
    }
}
