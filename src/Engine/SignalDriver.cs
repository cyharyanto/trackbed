// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Drives by the signals and watches how near the trains come to each other, for `trackbed watch`. tools/lib/drive.mjs has the same driver for the tools, with
// the same numbers. Change both together.

using System;
using System.Linq;
using System.Text;
using System.Text.Json;

namespace Trackbed.Engine
{
    /// <summary>
    /// A cautious driver that keeps to the speed limit and stops at red. It shows whether signals protect trains:
    /// if it obeys them and still meets another train on the same track, something is wrong.
    /// </summary>
    public sealed class SignalDriver
    {
        const double StepSeconds = 1.0 / 60;
        const int StepsBetweenOrders = 6;
        const int StepsBetweenLooks = 30;
        const int StepsBetweenLines = 1200;

        // Aspects, in the numbers of Open Rails: up to 1 is stop, and up to 5 is caution.
        const int LastOfStop = 1;
        const int LastOfCaution = 5;

        const double ShareOfLimit = 0.9;
        const double ShareOfLimitAtCaution = 0.35;
        const double SmallRailwayLimit = 5; // metres a second. Below it the railway is a miniature, where all is shorter

        static readonly int Speed = StateReport.IndexOf("speed");
        static readonly int SpeedLimit = StateReport.IndexOf("speedLimit");
        static readonly int Distance = StateReport.IndexOf("distance");
        static readonly int SignalAspect = StateReport.IndexOf("signalAspect");
        static readonly int SignalDistance = StateReport.IndexOf("signalDistance");
        static readonly int RosterVersion = StateReport.IndexOf("rosterVersion");

        readonly Session session;
        bool isStanding; // at a red signal, and counted

        public SignalDriver(Session session) => this.session = session;

        /// <summary>Times this driver stopped for a red signal.</summary>
        public int StopsAtRed { get; private set; }

        /// <summary>Smallest distance between vehicles of different trains, in metres.</summary>
        public double ClosestApproach { get; private set; } = double.MaxValue;

        public string Run(double seconds)
        {
            var report = new StringBuilder();
            var trains = Array.Empty<int>();
            var rosterVersion = -1.0;
            for (var i = 0; i < seconds / StepSeconds; i++)
            {
                var state = session.State();
                if (state[RosterVersion] != rosterVersion)
                {
                    rosterVersion = state[RosterVersion];
                    trains = TrainOfEachVehicle();
                }
                if (i % StepsBetweenOrders == 0)
                {
                    Drive(state);
                }
                if (i % StepsBetweenLooks == 0)
                {
                    var nearest = NearestOther(state, trains);
                    ClosestApproach = Math.Min(ClosestApproach, nearest);
                    if (i % StepsBetweenLines == 0)
                    {
                        report.AppendLine(Line(i * StepSeconds, state, nearest));
                    }
                }
                session.Step(StepSeconds);
            }
            return report + FormattableString.Invariant($"stops at red {StopsAtRed}  closest approach {ClosestApproach:F2} m");
        }

        int[] TrainOfEachVehicle()
        {
            using var roster = JsonDocument.Parse(session.Roster());
            return roster.RootElement.EnumerateArray().Select(car => car.GetProperty("train").GetInt32()).ToArray();
        }

        /// <summary>Metres between the two nearest vehicles that belong to different trains.</summary>
        static double NearestOther(double[] state, int[] trains)
        {
            var nearest = double.MaxValue;
            for (var a = 0; a < trains.Length; a++)
            {
                for (var b = a + 1; b < trains.Length; b++)
                {
                    if (trains[a] != trains[b])
                    {
                        nearest = Math.Min(nearest, Between(state, a, b));
                    }
                }
            }
            return nearest;
        }

        // The first three numbers of a vehicle are its place.
        static double Between(double[] state, int a, int b)
        {
            var first = Session.StateFields.Length;
            var size = Session.VehicleFields.Length;
            var squares = Enumerable.Range(0, 3).Sum(k => Math.Pow(state[first + a * size + k] - state[first + b * size + k], 2));
            return Math.Sqrt(squares);
        }

        string Line(double time, double[] state, double nearest)
        {
            var other = nearest < 1e9 ? nearest : -1;
            var aspects = string.Join("", session.Signals());
            var switches = string.Join("", session.Switches());
            return FormattableString.Invariant($"{time,6:F0} s  {state[Speed] * 3.6,5:F1} km/h  {state[Distance],6:F0} m  ")
                + FormattableString.Invariant($"signal {state[SignalAspect]} in {state[SignalDistance]:F0} m  other train {other:F0} m away  ")
                + $"aspects {aspects}  switches {switches}  {session.Events()}";
        }

        void Drive(double[] state)
        {
            var speed = state[Speed];
            var limit = state[SpeedLimit];
            var aspect = state[SignalAspect];
            var isSmall = limit < SmallRailwayLimit;
            var slowing = isSmall ? 0.12 : 0.25; // metres a second, each second: a gentle stop
            var target = limit * ShareOfLimit;
            if (aspect is >= 0 and <= LastOfStop)
            {
                var room = Math.Max(0, state[SignalDistance] - (isSmall ? 3 : 25)); // stop so many metres before it
                target = Math.Min(target, Math.Sqrt(2 * slowing * room));
                if (Math.Abs(speed) < 0.05 && room < 5)
                {
                    StopsAtRed += isStanding ? 0 : 1;
                    isStanding = true;
                }
            }
            else
            {
                isStanding = false;
                if (aspect is > LastOfStop and <= LastOfCaution)
                {
                    // Caution: the next signal may be at red, so pass this one slowly enough to stop there.
                    var slow = limit * ShareOfLimitAtCaution;
                    target = Math.Min(target, Math.Sqrt(Math.Pow(slow, 2) + 2 * slowing * Math.Max(0, state[SignalDistance])));
                }
            }
            session.Command("throttle", speed < target - 0.2 ? Math.Min(100, 40 + (target - speed) * 40) : 0);
            session.Command("trainBrake", BrakeFor(speed, target));
        }

        static double BrakeFor(double speed, double target)
        {
            const double Most = 70; // percent
            if (target < 0.3)
            {
                return Most;
            }
            return speed > target + 0.4 ? Math.Min(Most, 25 + (speed - target) * 25) : 0;
        }
    }
}
