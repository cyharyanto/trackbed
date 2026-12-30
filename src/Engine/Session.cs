// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// The engine interface over Open Rails: commands and time go in, state and events come out.
// Nothing here draws, plays a sound, reads a key or waits for whoever is watching.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Orts.Common.Scripting;
using Orts.Formats.Msts;
using Orts.Simulation;
using Orts.Simulation.Physics;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems;
using Orts.Simulation.RollingStocks.SubSystems.Brakes.MSTS;
using Orts.Simulation.RollingStocks.SubSystems.Controllers;
using Orts.Simulation.Signalling;
using ORTS.Common;
using ORTS.Scripting.Api;
using ORTS.Settings;
using Trackbed.Platform;

namespace Trackbed.Engine
{
    /// <summary>
    /// One drive on one railway. Open Rails keeps shared static state, so start each session in a fresh runtime.
    /// Positions are metres from <see cref="origin"/>: x east, y up, z south, which is right-handed.
    /// </summary>
    public sealed class Session
    {
        public const int InterfaceVersion = 1;

        /// <summary>Content must be added to <see cref="VirtualFiles"/> below this folder.</summary>
        public const string ContentFolder = @"C:\content";

        /// <summary>Order of the numbers at the start of <see cref="State"/>. Vehicles follow.</summary>
        public static readonly string[] StateFields =
        {
            "time", "speed", "throttle", "reverser", "trainBrake", "engineBrake", "brakePipe", "brakeCylinder",
            "force", "gradient", "speedLimit", "distance", "signalAspect", "signalDistance", "engineSpeed", "rosterVersion",
            "boilerPressure", "boilerLimit", "waterLevel", "fire", "cutoff",
            "equalizing", "pipeRear", "mainReservoir", "pipeFlow",
        };

        /// <summary>Numbers sent for each vehicle, in roster order.</summary>
        public static readonly string[] VehicleFields = { "x", "y", "z", "qx", "qy", "qz", "qw", "travelled", "exhaust", "darkness", "safetyValve", "cylinderCocks", "speed", "revs", "pull", "brake", "compressor" };

        readonly Simulator simulator;
        readonly WorldLocation origin;
        static readonly StringBuilder log = new();
        readonly List<(string Kind, string Text)> events = new();
        readonly Dictionary<TrainCar, double> travelled = new();
        readonly VehicleSounds sounds = new();
        List<TrainCar> roster = new();
        int rosterVersion;

        MSTSLocomotive Locomotive => (MSTSLocomotive)simulator.PlayerLocomotive;

        /// <summary>What Open Rails reported, kept even when a session fails to start.</summary>
        public static string Log => log.ToString();

        /// <param name="saved">What Save() gave, to go on with that drive. The options must be those it was started with.</param>
        public Session(SessionOptions options, byte[] saved = null)
        {
            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            Trace.Listeners.Clear();
            Trace.Listeners.Add(new LogListener(log));

            simulator = Prepare(options);
            AnswerSimulation();
            if (saved == null)
            {
                Begin(options);
                PlacePlayer();
                var start = simulator.PlayerLocomotive.WorldPosition;
                origin = new WorldLocation(start.TileX, start.TileZ, start.Location.X, 0, start.Location.Z);
                PrepareTrain();
            }
            else
            {
                using var reader = new BinaryReader(new MemoryStream(saved));
                origin = Resume(reader);
            }
            UpdateRoster();
        }

        static string FolderOf(SessionOptions options) => $@"{ContentFolder}\ROUTES\{options.Route}";
        static string PathOf(SessionOptions options) => $@"{FolderOf(options)}\PATHS\{options.Path}.pat";
        static string ConsistOf(SessionOptions options) => $@"{ContentFolder}\TRAINS\CONSISTS\{options.Consist}.con";
        static string ActivityOf(SessionOptions options) => $@"{FolderOf(options)}\ACTIVITIES\{options.Activity}.act";
        static string TimetableOf(SessionOptions options) => $@"{FolderOf(options)}\ACTIVITIES\OPENRAILS\{options.Timetable}";

        /// <summary>Opens the route, with the settings and choices of the player, as Open Rails does for a new and for a resumed drive.</summary>
        static Simulator Prepare(SessionOptions options)
        {
            var settings = new UserSettings(options.Settings.Select(setting => $"{setting.Key}={setting.Value}").ToArray());
            if (options.Timetable != null) return new Simulator(settings, TimetableOf(options), true, true);
            if (options.Activity != null)
            {
                var withActivity = new Simulator(settings, ActivityOf(options), false, true);
                withActivity.SetActivity(ActivityOf(options));
                return withActivity;
            }
            var exploring = new Simulator(settings, PathOf(options), false, true);
            exploring.SetExplore(PathOf(options), ConsistOf(options), options.StartTime, ((int)options.Season).ToString(), ((int)options.Weather).ToString());
            return exploring;
        }

        void Begin(SessionOptions options)
        {
            var never = new ORTS.Common.CancellationTokenSource(() => { }).Token;
            if (options.Timetable == null) simulator.Start(never);
            else simulator.StartTimetable(new[] { TimetableOf(options), options.TimetableTrain, "0", ((int)options.Season).ToString(), ((int)options.Weather).ToString() }, never);
        }

        void PlacePlayer()
        {
            simulator.PlayerLocomotive ??= simulator.InitialPlayerLocomotive();
            simulator.Paused = false;
            SetWeather(simulator.WeatherType);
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
            foreach (var number in new double[] { origin.TileX, origin.TileZ, origin.Location.X, origin.Location.Z }) writer.Write(number);
            simulator.Save(writer);
            writer.Flush();
            return saved.ToArray();
        }

        WorldLocation Resume(BinaryReader reader)
        {
            if (reader.ReadInt32() != InterfaceVersion) throw new InvalidDataException("This drive was saved by another version of Trackbed.");
            var (path, tileX, tileZ) = (reader.ReadString(), reader.ReadSingle(), reader.ReadSingle());
            var at = Enumerable.Range(0, 4).Select(_ => reader.ReadDouble()).ToArray();
            simulator.Restore(reader, path, tileX, tileZ, new ORTS.Common.CancellationTokenSource(() => { }).Token);
            PlacePlayer();
            return new WorldLocation((int)at[0], (int)at[1], (float)at[2], 0, (float)at[3]);
        }

        /// <summary>
        /// The simulation expects a viewer. Some of its questions must be answered before it continues,
        /// and some of its announcements assume that somebody is listening.
        /// </summary>
        void AnswerSimulation()
        {
            simulator.QueryCarViewerLoaded += (_, query) => query.Loaded = true;
            simulator.RequestTTDetachWindow += (_, _) => events.Add(("request", "detach"));
            simulator.TTRequestStopMessageWindow += (_, _) => events.Add(("request", "stop"));
            simulator.Confirmer.DisplayMessage += (_, message) => events.Add(("message", message.Text));
            simulator.Confirmer.PlayErrorSound += (_, _) => events.Add(("sound", "error"));
        }

        /// <summary>
        /// The viewer of Open Rails tells the simulation how far one can see and how much rain or snow falls. The simulation works out the grip
        /// of the wheels from both. Without an answer it sees 0 m, which is thick fog, and takes away 40 % of the grip. The numbers are those of that viewer.
        /// </summary>
        void SetWeather(WeatherType kind)
        {
            var weather = simulator.Weather;
            (weather.VisibilityM, weather.CloudCoverFactor, weather.PrecipitationIntensityPPSPM2, weather.PrecipitationLiquidity) = kind switch
            {
                WeatherType.Rain => (1000, 0.7f, 0.010f, 1),
                WeatherType.Snow => (500, 0.6f, 0.005f, 0),
                _ => (20000, 0.05f, 0f, 1),
            };
        }

        // The driver takes over a running engine, with the train held by its own brakes.
        void PrepareTrain()
        {
            var train = Locomotive.Train;
            Locomotive.LocomotivePowerSupply?.HandleEvent(PowerSupplyEvent.QuickPowerOn);
            Locomotive.SetDirection(Direction.Forward);
            Locomotive.SetThrottlePercent(0);
            Locomotive.SetEngineBrakePercent(0);
            foreach (var car in train.Cars) car.BrakeSystem?.SetHandbrakePercent(0);
            SetTrainBrake(0);
            train.UnconditionalInitializeBrakes();
            HoldTrain(train);
        }

        /// <summary>
        /// Applies the brakes of the whole train at once, as they are on a train that has been standing. Moving the handle alone would let a long train roll down
        /// a slope until the air has left the pipe. On a steep slope, or with a handle that only holds at the first setting, it is full service.
        /// </summary>
        void HoldTrain(Train train)
        {
            var charged = train.EqualReservoirPressurePSIorInHg;
            var settings = SlopeUnder(train) > SteepSlope ? new[] { FullService } : new[] { UsualService, FullService };
            foreach (var percent in settings)
            {
                SetTrainBrake(percent);
                train.UnconditionalInitializeBrakes();
                if (train.EqualReservoirPressurePSIorInHg < charged) return;
            }
        }

        const float UsualService = 60; // percent of the handle
        const float FullService = 100;
        const float Emergency = 110; // the position beyond full service. Every value above full service means it

        /// <summary>
        /// Moves the driver's brake valve: 0 releases, up to 100 is service braking, and more is the emergency position.
        /// Open Rails takes percentages of service braking and enters the emergency position only above 100. It leaves that position only below 100,
        /// so full service is asked for as a little less. A valve without an emergency position has the emergency button instead.
        /// </summary>
        void SetTrainBrake(double percent)
        {
            var emergency = percent > FullService;
            var hasPosition = EmergencyPosition != null;
            Locomotive.TrainBrakeController.EmergencyBrakingPushButton = emergency && !hasPosition;
            var fullService = hasPosition ? FullService - 0.1 : FullService;
            Locomotive.SetTrainBrakePercent((float)(emergency ? Emergency : Math.Clamp(percent, 0, fullService)));
        }

        /// <summary>Where the driver's brake valve stands, in the same numbers as <see cref="SetTrainBrake"/> takes.</summary>
        double TrainBrake
        {
            get
            {
                var valve = Locomotive.TrainBrakeController;
                if (valve.EmergencyBraking) return Emergency;
                var service = EmergencyPosition?.Value ?? 1;
                return service > 0 ? Math.Min(FullService, valve.CurrentValue / service * 100) : 0;
            }
        }

        /// <summary>The last position of the driver's brake valve, if it is the one for an emergency.</summary>
        MSTSNotch EmergencyPosition => Locomotive.TrainBrakeController.Notches.LastOrDefault() is { Type: ControllerState.Emergency } last ? last : null;
        const float SteepSlope = 0.01f; // 1 in 100

        /// <summary>The slope that pulls at the whole train, up or down: 0.01 is 1 in 100. Heavy cars count for more.</summary>
        static float SlopeUnder(Train train) =>
            Math.Abs(train.Cars.Sum(car => car.MassKG * car.WorldPosition.XNAMatrix.M32)) / Math.Max(1, train.Cars.Sum(car => car.MassKG));

        public void Step(double seconds)
        {
            simulator.Update((float)seconds, (float)seconds);
            UpdateRoster();
            foreach (var car in roster) travelled[car] = travelled.GetValueOrDefault(car) + car.SpeedMpS * seconds;
        }

        /// <summary>Applies a driving action. Percentages run from 0 to 100, and the train brake has its emergency position above that. Returns false for an unknown name.</summary>
        public bool Command(string name, double value)
        {
            var percent = (float)Math.Clamp(value, 0, 100);
            switch (name)
            {
                case "throttle": Locomotive.SetThrottlePercent(percent); return true;
                case "trainBrake": SetTrainBrake(value); return true;
                case "engineBrake": Locomotive.SetEngineBrakePercent(percent); return true;
                case "reverser": Locomotive.SetDirection(value > 0 ? Direction.Forward : value < 0 ? Direction.Reverse : Direction.N); return true;
                case "horn": Locomotive.ManualHorn = value != 0; return true;
                case "sander": Locomotive.Sander = value != 0; return true;
                case "cylinderCocks" when Locomotive is MSTSSteamLocomotive steam:
                    if (steam.CylinderCocksAreOpen != (value != 0)) steam.ToggleCylinderCocks();
                    return true;
                case "cutoff" when Locomotive is MSTSSteamLocomotive steam: steam.SetCutoffPercent((float)value); return true;
                case "switchAhead": return ThrowSwitch(Direction.Forward);
                case "switchBehind": return ThrowSwitch(Direction.Reverse);
                case "signalPermission": Locomotive.Train.RequestSignalPermission(value < 0 ? Direction.Reverse : Direction.Forward); return true;
                case "alerter": Locomotive.AlerterReset(); return true;
                default: return false;
            }
        }

        // In a timetabled drive the signals choose the road, so a driver's request is refused, as it would be on the line.
        bool ThrowSwitch(Direction direction)
        {
            var train = Locomotive.Train;
            // Until a train has been that way, Open Rails keeps no route behind it, and has no switch to look for there.
            if (train.ValidRoute[direction == Direction.Reverse ? 1 : 0] == null)
            {
                events.Add(("switch", "none"));
                return false;
            }
            var before = Switches();
            var done = Orts.Simulation.Signalling.Signals.RequestSetSwitch(train, direction) && !Switches().SequenceEqual(before);
            events.Add(("switch", done ? "moved" : "refused"));
            return done;
        }

        public double[] State()
        {
            var train = Locomotive.Train;
            var state = new double[StateFields.Length + roster.Count * VehicleFields.Length];
            var signal = train.NextSignalObject[0];
            state[0] = simulator.ClockTime;
            state[1] = Locomotive.SpeedMpS;
            state[2] = Locomotive.ThrottlePercent;
            state[3] = (int)Locomotive.Direction switch { (int)Direction.Forward => 1, (int)Direction.Reverse => -1, _ => 0 };
            state[4] = TrainBrake;
            state[5] = (Locomotive.EngineBrakeController?.CurrentValue ?? 0) * 100;
            state[6] = Locomotive.BrakeSystem.BrakeLine1PressurePSI * PascalsPerPsi;
            state[7] = Locomotive.BrakeSystem.GetCylPressurePSI() * PascalsPerPsi;
            state[8] = Locomotive is MSTSSteamLocomotive ? Locomotive.MotiveForceN : Locomotive.TractiveForceN;
            state[9] = Locomotive.CurrentElevationPercent * (Locomotive.Flipped ? 1 : -1);
            state[10] = train.AllowedMaxSpeedMpS;
            state[11] = train.DistanceTravelledM;
            state[12] = signal == null ? -1 : (int)signal.this_sig_lr(MstsSignalFunction.NORMAL);
            state[13] = signal == null || train.DistanceToSignal == null ? -1 : train.DistanceToSignal.Value;
            state[14] = (Locomotive as MSTSDieselLocomotive)?.DieselEngines.Count > 0 ? ((MSTSDieselLocomotive)Locomotive).DieselEngines[0].RealRPM : 0;
            state[15] = rosterVersion;
            if (Locomotive is MSTSSteamLocomotive boiler)
            {
                state[16] = boiler.BoilerPressurePSI * PascalsPerPsi;
                state[17] = boiler.MaxBoilerPressurePSI * PascalsPerPsi;
                state[18] = boiler.GetDataOf(WaterGlass);
                state[19] = boiler.FireRatio;
                state[20] = boiler.CutoffController.CurrentValue * 100;
            }
            // What the brake screen of a cab shows besides the pipe and the cylinder. -1 for a train without air brakes.
            var hasAir = Locomotive.BrakeSystem is AirSinglePipe;
            state[21] = hasAir ? train.EqualReservoirPressurePSIorInHg * PascalsPerPsi : -1;
            state[22] = hasAir ? train.Cars[^1].BrakeSystem.BrakeLine1PressurePSI * PascalsPerPsi : -1;
            state[23] = hasAir ? Locomotive.MainResPressurePSI * PascalsPerPsi : -1;
            state[24] = hasAir ? Locomotive.FilteredBrakePipeFlowM3pS : -1; // cubic metres a second into the brake pipe

            var at = StateFields.Length;
            foreach (var car in roster)
            {
                var matrix = car.WorldPosition.XNAMatrix;
                var rotation = Quaternion.CreateFromRotationMatrix(matrix);
                state[at++] = (car.WorldPosition.TileX - origin.TileX) * TileSize + matrix.Translation.X - origin.Location.X;
                state[at++] = matrix.Translation.Y;
                state[at++] = -(car.WorldPosition.TileZ - origin.TileZ) * TileSize + matrix.Translation.Z + origin.Location.Z;
                state[at++] = rotation.X;
                state[at++] = rotation.Y;
                state[at++] = rotation.Z;
                state[at++] = rotation.W;
                state[at++] = travelled.GetValueOrDefault(car);
                var (exhaust, darkness, safety, cocks) = Exhaust(car);
                state[at++] = exhaust;
                state[at++] = darkness;
                state[at++] = safety;
                state[at++] = cocks;
                state[at++] = car.SpeedMpS;
                state[at++] = car is MSTSDieselLocomotive { DieselEngines.Count: > 0 } motor ? motor.DieselEngines[0].RealRPM : 0;
                state[at++] = car is MSTSSteamLocomotive ? car.MotiveForceN : (car as MSTSLocomotive)?.TractiveForceN ?? 0;
                state[at++] = (car.BrakeSystem?.GetCylPressurePSI() ?? 0) * PascalsPerPsi;
                state[at++] = car is MSTSLocomotive { CompressorIsOn: true } ? 1 : 0;
            }
            return state;
        }

        // Amounts from 0 to 1, taken from what each engine is doing. How that looks and sounds is up to the page.
        static (double exhaust, double darkness, double safety, double cocks) Exhaust(TrainCar car)
        {
            switch (car)
            {
                case MSTSDieselLocomotive diesel when diesel.DieselEngines.Count > 0:
                    var engine = diesel.DieselEngines[0];
                    var pace = engine.MaxRPM > 0 ? engine.RealRPM / engine.MaxRPM : 0;
                    var load = Math.Clamp(Math.Abs(diesel.TractiveForceN * diesel.SpeedMpS) / Math.Max(1, diesel.MaxPowerW), 0, 1);
                    return (engine.RealRPM > 0 ? 0.15 + 0.35 * pace + 0.5 * load : 0, 0.25 + 0.5 * load, 0, 0);
                case MSTSSteamLocomotive steam:
                    var work = steam.MaxBoilerPressurePSI > 0 ? steam.ThrottlePercent / 100 * steam.BoilerPressurePSI / steam.MaxBoilerPressurePSI : 0;
                    return (Math.Clamp(work, 0, 1), float.IsFinite(steam.SmokeColor.SmoothedValue) ? Math.Clamp(steam.SmokeColor.SmoothedValue, 0, 1) : 0, steam.SafetyValves1SteamVolumeM3pS > 0 ? 1 : 0,
                        steam.CylinderCocksAreOpen ? Math.Clamp(work + 0.15, 0, 1) : 0);
                default: return (0, 0, 0, 0);
            }
        }

        /// <summary>
        /// What the player's train is doing, in SI units, for anyone who wants to look behind the picture.
        /// Motive and gravity forces are positive when they push the train the way its engine faces, and negative when they
        /// hold it back, so a climb gives a negative gravity force. The other forces are sizes: they always resist movement.
        /// Slower to make than State(), so ask a few times a second and only while it is being read.
        /// </summary>
        public string Details() => Json(writer =>
        {
            var train = Locomotive.Train;
            var axles = Locomotive.LocomotiveAxles;
            // Open Rails gives these two in each vehicle's own direction, and a vehicle may stand the other way round.
            double Along(TrainCar car, double force) => car.Flipped == Locomotive.Flipped ? force : -force;
            void Group(string name, params (string Name, double Value)[] values)
            {
                writer.WriteStartObject(name);
                foreach (var (key, value) in values) writer.WriteNumber(key, double.IsFinite(value) ? Math.Round(value, 4) : 0);
                writer.WriteEndObject();
            }
            writer.WriteStartObject();
            writer.WriteString("control", train.ControlMode.ToString());
            Group("train",
                ("mass", train.Cars.Sum(car => car.MassKG)), ("length", train.Length), ("speed", train.SpeedMpS), ("acceleration", train.AccelerationMpSpS.SmoothedValue),
                ("motive", train.Cars.Sum(car => Along(car, car.MotiveForceN))), ("rolling", train.Cars.Sum(car => car.FrictionForceN)), ("gravity", train.Cars.Sum(car => Along(car, car.GravityForceN))),
                ("curve", train.Cars.Sum(car => car.CurveForceN)), ("tunnel", train.Cars.Sum(car => car.TunnelForceN)), ("wind", train.Cars.Sum(car => car.WindForceN)), ("brake", train.Cars.Sum(car => car.BrakeForceN)));
            if (axles.Count > 0)
                Group("wheels", ("adhesiveWeight", axles.AxleList.Where(axle => axle.DriveType != Orts.Simulation.RollingStocks.SubSystems.PowerTransmissions.AxleDriveType.NotDriven).Sum(axle => axle.AxleWeightN)),
                    ("adhesion", axles[0].AdhesionLimit), ("slipSpeed", axles[0].SlipSpeedMpS), ("slipping", Locomotive.WheelSlip ? 1 : 0));
            if (Locomotive is MSTSDieselLocomotive diesel && diesel.DieselEngines.Count > 0)
                Group("diesel", ("speed", diesel.DieselEngines[0].RealRPM), ("power", diesel.DieselEngines[0].OutputPowerW), ("fuel", diesel.DieselLevelL));
            if (Locomotive is MSTSSteamLocomotive steam)
                Group("steam", ("pressure", steam.BoilerPressurePSI * PascalsPerPsi), ("limit", steam.MaxBoilerPressurePSI * PascalsPerPsi), ("glass", steam.GetDataOf(WaterGlass)),
                    ("fire", steam.FireMassKG), ("cutoff", steam.CutoffController.CurrentValue), ("chest", steam.SteamEngines[0].LogSteamChestPressurePSI * PascalsPerPsi), ("meanPressure", steam.SteamEngines[0].MeanEffectivePressurePSI * PascalsPerPsi));
            writer.WriteStartArray("vehicles");
            foreach (var car in train.Cars)
            {
                writer.WriteStartObject();
                writer.WriteString("name", (car as MSTSWagon)?.WagFilePath is { } path ? VirtualName(path) : car.CarID);
                foreach (var (key, value) in new (string, double)[]
                {
                    ("mass", car.MassKG), ("motive", Along(car, car.MotiveForceN)), ("rolling", car.FrictionForceN), ("gravity", Along(car, car.GravityForceN)), ("curve", car.CurveForceN), ("brake", car.BrakeForceN),
                    ("pipe", (car.BrakeSystem?.BrakeLine1PressurePSI ?? 0) * PascalsPerPsi), ("cylinder", (car.BrakeSystem?.GetCylPressurePSI() ?? 0) * PascalsPerPsi), ("coupler", car.CouplerForceU), ("slack", car.CouplerSlackM),
                }) writer.WriteNumber(key, double.IsFinite(value) ? Math.Round(value, 4) : 0);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
            writer.WriteEndObject();
        });

        static string VirtualName(string path) => path[(path.LastIndexOf('\\') + 1)..].Split('.')[0];

        /// <summary>The road each switch is set for: 0 for its first branch, 1 for its second. In the order Railway() lists them.</summary>
        public int[] Switches() => simulator.TDB.TrackDB.TrackNodes
            .Where(node => node?.TrJunctionNode != null).Select(node => node.TrJunctionNode.SelectedRoute).ToArray();

        /// <summary>What the sounds of the vehicles follow: names of the numbers, the numbers, and events. For content that brings its own sounds.</summary>
        public static string[] SoundFields => VehicleSounds.Fields;
        public double[] SoundValues() => VehicleSounds.Values(roster);
        public string SoundEvents() => sounds.Events(roster);

        /// <summary>Events since the last call, oldest first.</summary>
        public string Events()
        {
            if (events.Count == 0) return "[]";
            var json = Json(writer =>
            {
                writer.WriteStartArray();
                foreach (var (kind, text) in events)
                {
                    writer.WriteStartObject();
                    writer.WriteString("kind", kind);
                    writer.WriteString("text", text);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            });
            events.Clear();
            return json;
        }

        /// <summary>The next platform ahead of the player's train, measured along the track, or null.</summary>
        public string NextStation()
        {
            var table = simulator.TDB.TrackDB.TrItemTable;
            if (table == null) return "null";
            var train = Locomotive.Train;
            var front = train.MUDirection == Direction.Reverse ? new Traveller(train.RearTDBTraveller, Traveller.TravellerDirection.Backward) : train.FrontTDBTraveller;
            PlatformItem nearest = null;
            var distance = float.MaxValue;
            foreach (var platform in table.OfType<PlatformItem>())
            {
                // The far end of each platform counts, so a train standing at one is still told its name.
                var ahead = front.DistanceTo(platform.TileX, platform.TileZ, platform.X, platform.Y, platform.Z, 20000);
                if (ahead < 0) continue;
                var station = ahead;
                if (platform.LinkedPlatformItemId < table.Length && table[platform.LinkedPlatformItemId] is PlatformItem other)
                {
                    var otherAhead = front.DistanceTo(other.TileX, other.TileZ, other.X, other.Y, other.Z, 20000);
                    if (otherAhead >= 0) station = Math.Max(ahead, otherAhead);
                }
                if (station < distance) (nearest, distance) = (platform, station);
            }
            return nearest == null ? "null" : Json(writer =>
            {
                writer.WriteStartObject();
                writer.WriteString("station", nearest.Station);
                writer.WriteNumber("distance", distance);
                writer.WriteEndObject();
            });
        }

        void UpdateRoster()
        {
            var current = simulator.Trains.SelectMany(train => train.Cars).ToList();
            if (current.SequenceEqual(roster)) return;
            roster = current;
            rosterVersion++;
        }

        /// <summary>Describes every vehicle, in the order State() reports them. Ask again when rosterVersion changes.</summary>
        public string Roster() => Json(writer =>
        {
            writer.WriteStartArray();
            foreach (var car in roster)
            {
                writer.WriteStartObject();
                writer.WriteBoolean("player", car.Train == Locomotive.Train);
                writer.WriteBoolean("driven", car == Locomotive);
                writer.WriteNumber("train", car.Train.Number);
                writer.WriteString("name", car is MSTSWagon wagon && wagon.WagFilePath != null ? VirtualName(wagon.WagFilePath).ToLowerInvariant() : "");
                writer.WriteString("power", car is MSTSSteamLocomotive ? "steam" : car is MSTSDieselLocomotive ? "diesel" : car is MSTSLocomotive ? "electric" : "none");
                writer.WriteString("kind", car is MSTSLocomotive ? "engine" : car.WagonType.ToString().ToLowerInvariant());
                writer.WriteNumber("length", car.CarLengthM);
                writer.WriteNumber("width", car.CarWidthM);
                writer.WriteNumber("height", car.CarHeightM);
                writer.WriteNumber("mass", car.MassKG);
                writer.WriteNumber("maxForce", car is MSTSLocomotive pulling ? pulling.MaxForceN : 0);
                writer.WriteNumber("wheelRadius", car is MSTSLocomotive engine ? engine.DriverWheelRadiusM : ((MSTSWagon)car).WheelRadiusM);
                if (car is MSTSDieselLocomotive { DieselEngines.Count: > 0 } motor)
                {
                    writer.WriteStartArray("revs");
                    writer.WriteNumberValue(motor.DieselEngines[0].IdleRPM);
                    writer.WriteNumberValue(motor.DieselEngines[0].MaxRPM);
                    writer.WriteEndArray();
                    writer.WriteNumber("watts", motor.MaxPowerW);
                }
                var places = PlacesOf((car as MSTSLocomotive)?.ThrottleController);
                if (places.Count > 0)
                {
                    writer.WriteStartArray("notches");
                    foreach (var place in places) writer.WriteNumberValue(Math.Round(place, 4));
                    writer.WriteEndArray();
                }
                writer.WriteBoolean("flipped", car.Flipped);
                if (car is MSTSWagon { WagFilePath: not null } own) VehicleSounds.Describe(writer, own, FolderOf(own));
                Looks(writer, car as MSTSWagon);
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        });

        /// <summary>The only places where a lever stays, from 0 to 1. None for a lever that slides, all the way or in part.</summary>
        static List<float> PlacesOf(MSTSNotchController lever)
        {
            var places = new List<float>();
            if (lever == null || lever.NotchCount() < 2) return places;
            // The controller tells only about the notch where it stands, so a copy is put in one after the other.
            var copy = new MSTSNotchController(lever);
            for (var i = 0; i < lever.NotchCount(); i++)
            {
                copy.CurrentNotch = i;
                var notch = copy.GetCurrentNotch();
                if (notch == null || notch.Smooth) return new List<float>();
                places.Add(notch.Value);
            }
            return places;
        }

        /// <summary>The folder of a vehicle's file, seen from the content folder.</summary>
        static string FolderOf(MSTSWagon wagon) => wagon.WagFilePath[(ContentFolder.Length + 1)..wagon.WagFilePath.LastIndexOf('\\')];

        // Which shape files show a vehicle, and where its people look out from. Places are given as in Scenery.
        static void Looks(Utf8JsonWriter writer, MSTSWagon wagon)
        {
            if (wagon?.WagFilePath == null || string.IsNullOrEmpty(wagon.MainShapeFileName)) return;
            var folder = FolderOf(wagon);
            void Show(string file, float x = 0, float y = 0, float z = 0, bool turned = false)
            {
                writer.WriteStartObject();
                writer.WriteString("shape", folder + "\\" + file);
                writer.WriteStartArray("at");
                foreach (var value in new[] { x, y, -z }) writer.WriteNumberValue(value);
                writer.WriteEndArray();
                writer.WriteBoolean("turned", turned);
                writer.WriteEndObject();
            }
            void Eye(string name, Vector3 at, Vector3 way, string picture = null)
            {
                writer.WriteStartObject(name);
                writer.WriteStartArray("at");
                foreach (var value in new[] { at.X, at.Y, -at.Z }) writer.WriteNumberValue(value);
                writer.WriteEndArray();
                writer.WriteStartArray("way");
                foreach (var value in new[] { way.X, way.Y, way.Z }) writer.WriteNumberValue(value);
                writer.WriteEndArray();
                if (picture != null) writer.WriteString("picture", picture);
                writer.WriteEndObject();
            }
            writer.WriteStartArray("shapes");
            Show(wagon.MainShapeFileName);
            if (!string.IsNullOrEmpty(wagon.FreightShapeFileName)) Show(wagon.FreightShapeFileName);
            foreach (var load in wagon.FreightAnimations?.Animations ?? new())
                if (load is FreightAnimationStatic still && !string.IsNullOrEmpty(still.ShapeFileName)) Show(still.ShapeFileName, still.XOffset, still.YOffset, still.ZOffset, still.Flipped);
                else if (load is FreightAnimationContinuous loose && !string.IsNullOrEmpty(loose.ShapeFileName) && loose.LoadPerCent > 0)
                    Show(loose.ShapeFileName, 0, loose.MinHeight + (loose.MaxHeight - loose.MinHeight) * loose.LoadPerCent / 100);
            writer.WriteEndArray();
            if (!string.IsNullOrEmpty(wagon.InteriorShapeFileName)) writer.WriteString("inside", folder + "\\" + wagon.InteriorShapeFileName);
            if (wagon.Lights != null)
            {
                // when: headlight, unit, control, time of day, coupling, by the numbers Open Rails gives the conditions. One set that holds is enough.
                writer.WriteStartArray("lights");
                foreach (var light in wagon.Lights.Lights.Where(light => light.States.Count > 0 && light.ShapeIndex <= 0))
                {
                    var state = light.States[0];
                    writer.WriteStartObject();
                    writer.WriteBoolean("cone", light.Type == LightType.Cone);
                    writer.WriteStartArray("at");
                    foreach (var value in new[] { state.Position.X, state.Position.Y, -state.Position.Z }) writer.WriteNumberValue(value);
                    writer.WriteEndArray();
                    writer.WriteStartArray("colour");
                    foreach (var value in new int[] { state.Color.R, state.Color.G, state.Color.B, state.Color.A }) writer.WriteNumberValue(value);
                    writer.WriteEndArray();
                    writer.WriteNumber("radius", state.Radius);
                    writer.WriteNumber("angle", state.Angle);
                    writer.WriteNumber("way", state.Azimuth.X);
                    writer.WriteNumber("rise", state.Elevation.X);
                    writer.WriteStartArray("when");
                    foreach (var when in light.Conditions)
                    {
                        writer.WriteStartArray();
                        foreach (var value in new[] { (int)when.Headlight, (int)when.Unit, (int)when.Control, (int)when.TimeOfDay, (int)when.Coupling }) writer.WriteNumberValue(value);
                        writer.WriteEndArray();
                    }
                    writer.WriteEndArray();
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            }
            if (wagon.PassengerViewpoints.Count > 0) Eye("seat", wagon.PassengerViewpoints[0].Location, wagon.PassengerViewpoints[0].StartDirection);
            if (wagon is MSTSLocomotive { CabViewList.Count: > 0 } engine)
            {
                var cab = engine.CabViewList[0];
                if (cab.ViewPointList.Count > 0)
                {
                    var picture = cab.CVFFile?.TwoDViews.Count > 0 ? cab.CVFFile.TwoDViews[0] : null;
                    Eye("cab", cab.ViewPointList[0].Location, cab.ViewPointList[0].StartDirection, picture?.StartsWith(ContentFolder) == true ? picture[(ContentFolder.Length + 1)..] : picture);
                }
            }
        }

        /// <summary>The instruments in the cab of the engine that is driven, and what they show, in the same order.</summary>
        public string Instruments()
        {
            using var stream = new System.IO.MemoryStream();
            using (var writer = new Utf8JsonWriter(stream)) Cab.Describe(writer, Locomotive, path => path.StartsWith(ContentFolder) ? path[(ContentFolder.Length + 1)..] : path);
            return Encoding.UTF8.GetString(stream.ToArray());
        }
        public double[] InstrumentValues() => Cab.Values(Locomotive);

        /// <summary>Aspects of the signals listed by Railway(), in the same order.</summary>
        public int[] Signals() => signals.Select(signal => (int)signal.this_sig_lr(MstsSignalFunction.NORMAL)).ToArray();

        List<SignalObject> signals = new();

        /// <summary>Describes what stays the same during a session: names, gauge, stations, signals and track sizes.</summary>
        public string Railway()
        {
            signals = (simulator.Signals.SignalObjects ?? Array.Empty<SignalObject>())
                .Where(signal => signal != null && signal.isSignalNormal()).ToList();
            var platforms = (simulator.TDB.TrackDB.TrItemTable ?? Array.Empty<TrItem>()).OfType<PlatformItem>().ToList();
            return Json(writer =>
            {
                writer.WriteStartObject();
                writer.WriteNumber("interfaceVersion", InterfaceVersion);
                writer.WriteString("name", simulator.RouteName);
                writer.WriteNumber("gauge", simulator.RouteTrackGaugeM > 0 ? simulator.RouteTrackGaugeM : 1.435);
                writer.WriteNumber("railTop", RailTopM);
                writer.WriteNumber("trackParts", simulator.TDB.TrackDB.TrackNodes.Length);
                writer.WriteNumber("skippedScripts", ScriptManager.Skipped.Count);

                writer.WriteStartArray("platforms");
                foreach (var platform in platforms)
                {
                    if (platform.LinkedPlatformItemId >= simulator.TDB.TrackDB.TrItemTable.Length || platform.TrItemId > platform.LinkedPlatformItemId) continue;
                    var other = simulator.TDB.TrackDB.TrItemTable[platform.LinkedPlatformItemId];
                    writer.WriteStartObject();
                    writer.WriteString("station", platform.Station);
                    writer.WriteString("name", platform.ItemName);
                    writer.WriteString("side", SideOf(platform.TrItemId));
                    WritePoint(writer, "from", platform.TileX, platform.TileZ, platform.X, platform.Y, platform.Z);
                    WritePoint(writer, "to", other.TileX, other.TileZ, other.X, other.Y, other.Z);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();

                writer.WriteStartObject("origin");
                writer.WriteNumber("tileX", origin.TileX);
                writer.WriteNumber("tileZ", origin.TileZ);
                writer.WriteNumber("x", origin.Location.X);
                writer.WriteNumber("z", origin.Location.Z);
                writer.WriteEndObject();

                // Each switch names the track parts it joins, and which end of each part meets it.
                writer.WriteStartArray("switches");
                foreach (var node in simulator.TDB.TrackDB.TrackNodes)
                {
                    if (node?.TrJunctionNode == null) continue;
                    writer.WriteStartObject();
                    WritePoint(writer, "at", node.UiD.TileX, node.UiD.TileZ, node.UiD.X, node.UiD.Y, node.UiD.Z);
                    var shapes = simulator.TSectionDat.TrackShapes;
                    writer.WriteNumber("clearance", shapes.ContainsKey(node.TrJunctionNode.ShapeIndex) ? shapes.Get(node.TrJunctionNode.ShapeIndex).ClearanceDistance : 0);
                    writer.WriteStartArray("stems");
                    foreach (var pin in node.TrPins.Take((int)node.Inpins))
                    {
                        writer.WriteStartObject();
                        writer.WriteNumber("part", pin.Link);
                        writer.WriteString("end", pin.Direction == 1 ? "start" : "end");
                        writer.WriteEndObject();
                    }
                    writer.WriteEndArray();
                    writer.WriteStartArray("branches");
                    foreach (var pin in node.TrPins.Skip((int)node.Inpins))
                    {
                        writer.WriteStartObject();
                        writer.WriteNumber("part", pin.Link);
                        writer.WriteString("end", pin.Direction == 1 ? "start" : "end");
                        writer.WriteEndObject();
                    }
                    writer.WriteEndArray();
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();

                writer.WriteStartArray("signals");
                foreach (var signal in signals)
                {
                    var place = signal.tdbtraveller;
                    writer.WriteStartObject();
                    WritePoint(writer, "at", place.TileX, place.TileZ, place.X, place.Y, place.Z);
                    writer.WriteNumber("heading", place.RotY);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
                writer.WriteEndObject();
            });
        }

        /// <summary>
        /// Points along the centre of one part of the track, as x, y, z. The engine's own geometry is sampled,
        /// so whatever is drawn from it lies exactly under the wheels. Empty for parts with no length.
        /// </summary>
        public double[] TrackPart(int index)
        {
            var nodes = simulator.TDB.TrackDB.TrackNodes;
            var node = index >= 0 && index < nodes.Length ? nodes[index] : null;
            if (node?.TrVectorNode?.TrVectorSections == null || node.TrVectorNode.TrVectorSections.Length == 0) return Array.Empty<double>();

            var traveller = new Traveller(simulator.TSectionDat, nodes, node);
            var points = new List<double>();
            void Add()
            {
                points.Add((traveller.TileX - origin.TileX) * TileSize + traveller.X - origin.Location.X);
                points.Add(traveller.Y);
                points.Add(-((traveller.TileZ - origin.TileZ) * TileSize + traveller.Z - origin.Location.Z));
            }
            Add();
            // A step never runs past the end of a piece. One long step from a straight into a curve would cut the corner.
            var pieces = node.TrVectorNode.TrVectorSections;
            var piece = 0;
            var pieceLeft = PieceLength(pieces[0]);
            for (var left = traveller.TrackNodeLength; left > 0.001f;)
            {
                while (pieceLeft < 0.001 && piece < pieces.Length - 1) pieceLeft += PieceLength(pieces[++piece]);
                // Curves are sampled closely enough to stay within 5 mm of the true arc.
                // The radius is the piece's own: at a joint the traveller still describes the piece behind it.
                var radius = simulator.TSectionDat.TrackSections.Get(pieces[piece].SectionIndex)?.SectionCurve?.Radius ?? 0;
                var step = Math.Min(left, radius > 0 ? Math.Clamp(MathF.Sqrt(0.04f * radius), 0.25f, 10) : 10);
                if (pieceLeft > 0.001) step = Math.Min(step, (float)pieceLeft);
                traveller.Move(step);
                left -= step;
                pieceLeft -= step;
                Add();
            }
            return points.ToArray();
        }

        /// <summary>
        /// How well neighbouring pieces of track meet, for tools that check a route. Seven numbers for each joint: the track
        /// part, how far along it, x, y, z, the gap in metres and the change of heading in radians between the place where one
        /// piece ends and the place the route gives for the next piece, switch or end.
        /// </summary>
        public double[] Joints()
        {
            var nodes = simulator.TDB.TrackDB.TrackNodes;
            var joints = new List<double>();
            for (var part = 0; part < nodes.Length; part++)
            {
                var sections = nodes[part]?.TrVectorNode?.TrVectorSections;
                if (sections == null || sections.Length == 0) continue;
                var along = 0.0;
                void Meet(double x, double y, double z, double toX, double toY, double toZ, double turn) =>
                    joints.AddRange(new[] { part, along, toX, toY, -toZ, Math.Sqrt(Math.Pow(x - toX, 2) + Math.Pow(y - toY, 2) + Math.Pow(z - toZ, 2)), Math.IEEERemainder(turn, 2 * Math.PI) });
                double East(int tile, double x) => (tile - origin.TileX) * TileSize + x - origin.Location.X;
                double North(int tile, double z) => (tile - origin.TileZ) * TileSize + z - origin.Location.Z;
                for (var i = 0; i < sections.Length; i++)
                {
                    var from = sections[i];
                    var shape = simulator.TSectionDat.TrackSections.Get(from.SectionIndex);
                    if (i == 0 && nodes[(int)nodes[part].TrPins[0].Link].UiD is { } start)
                        Meet(East(start.TileX, start.X), start.Y, North(start.TileZ, start.Z), East(from.TileX, from.X), from.Y, North(from.TileZ, from.Z), 0);
                    double angle = 0, length, across = 0, ahead;
                    if (shape?.SectionCurve != null && shape.SectionCurve.Radius > 0)
                    {
                        angle = shape.SectionCurve.Angle * Math.PI / 180;
                        length = shape.SectionCurve.Radius * Math.Abs(angle);
                        across = Math.Sign(angle) * shape.SectionCurve.Radius * (1 - Math.Cos(angle));
                        ahead = shape.SectionCurve.Radius * Math.Abs(Math.Sin(angle));
                    }
                    else length = ahead = shape?.SectionSize?.Length ?? 0;
                    along += length;
                    var level = ahead * Math.Cos(from.AX);
                    var x = East(from.TileX, from.X) + Math.Cos(from.AY) * across + Math.Sin(from.AY) * level;
                    var z = North(from.TileZ, from.Z) - Math.Sin(from.AY) * across + Math.Cos(from.AY) * level;
                    var y = from.Y - Math.Sin(from.AX) * ahead;
                    if (i + 1 < sections.Length)
                    {
                        var to = sections[i + 1];
                        Meet(x, y, z, East(to.TileX, to.X), to.Y, North(to.TileZ, to.Z), to.AY - from.AY - angle);
                    }
                    else if (nodes[part].TrPins.Length > 1 && nodes[(int)nodes[part].TrPins[1].Link].UiD is { } end)
                        Meet(x, y, z, East(end.TileX, end.X), end.Y, North(end.TileZ, end.Z), 0);
                }
            }
            return joints.ToArray();
        }

        double PieceLength(TrVectorSection piece)
        {
            var shape = simulator.TSectionDat.TrackSections.Get(piece.SectionIndex);
            return shape?.SectionCurve?.Radius > 0 ? shape.SectionCurve.Radius * Math.Abs(shape.SectionCurve.Angle) * Math.PI / 180 : shape?.SectionSize?.Length ?? 0;
        }

        // As seen looking from the platform's "from" end to its "to" end.
        string SideOf(uint item)
        {
            if (!simulator.Signals.PlatformXRefList.TryGetValue((int)item, out var index)) return "right";
            var sides = simulator.Signals.PlatformDetailsList[index].PlatformSide;
            return sides[0] && !sides[1] ? "left" : "right";
        }

        // Open Rails stands vehicles this far above the track line, whatever the gauge.
        const double RailTopM = 0.275;
        static readonly CabViewControl WaterGlass = new() { ControlType = new CabViewControlType(CABViewControlTypes.BOILER_WATER_GRADE) };
        const double TileSize = 2048;
        const double PascalsPerPsi = 6894.757;

        void WritePoint(Utf8JsonWriter writer, string name, int tileX, int tileZ, double x, double y, double z)
        {
            writer.WriteStartArray(name);
            writer.WriteNumberValue((tileX - origin.TileX) * TileSize + x - origin.Location.X);
            writer.WriteNumberValue(y);
            writer.WriteNumberValue(-((tileZ - origin.TileZ) * TileSize + z - origin.Location.Z));
            writer.WriteEndArray();
        }

        static string Json(Action<Utf8JsonWriter> write)
        {
            using var stream = new System.IO.MemoryStream();
            using (var writer = new Utf8JsonWriter(stream)) write(writer);
            return Encoding.UTF8.GetString(stream.GetBuffer(), 0, (int)stream.Length);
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
