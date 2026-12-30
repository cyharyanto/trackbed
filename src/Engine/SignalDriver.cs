// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.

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
        const double Step = 1.0 / 60;
        readonly Session session;
        public SignalDriver(Session session) => this.session = session;

        /// <summary>Times this driver stopped for a red signal.</summary>
        public int StopsAtRed { get; private set; }

        /// <summary>Smallest distance between vehicles of different trains, in metres.</summary>
        public double ClosestApproach { get; private set; } = double.MaxValue;

        public string Run(double seconds)
        {
            var report = new StringBuilder();
            var fields = Session.StateFields.Length;
            var size = Session.VehicleFields.Length;
            var trains = JsonDocument.Parse(session.Roster()).RootElement.EnumerateArray().Select(car => car.GetProperty("train").GetInt32()).ToArray();
            var standing = false;
            var rosterVersion = -1.0;
            for (var i = 0; i < seconds / Step; i++)
            {
                var state = session.State();
                if (state[15] != rosterVersion)
                {
                    rosterVersion = state[15];
                    trains = JsonDocument.Parse(session.Roster()).RootElement.EnumerateArray().Select(car => car.GetProperty("train").GetInt32()).ToArray();
                }
                if (i % 6 == 0) Drive(state, ref standing);
                if (i % 30 == 0)
                {
                    var other = double.MaxValue;
                    for (var a = 0; a < trains.Length; a++)
                        for (var b = a + 1; b < trains.Length; b++)
                            if (trains[a] != trains[b])
                                other = Math.Min(other, Math.Sqrt(Enumerable.Range(0, 3).Sum(k => Math.Pow(state[fields + a * size + k] - state[fields + b * size + k], 2))));
                    ClosestApproach = Math.Min(ClosestApproach, other);
                    if (i % 1200 == 0)
                        report.AppendLine(FormattableString.Invariant($"{i * Step,6:F0} s  {state[1] * 3.6,5:F1} km/h  {state[11],6:F0} m  signal {state[12]} in {state[13]:F0} m  other train {(other < 1e9 ? other : -1):F0} m away  aspects {string.Join("", session.Signals())}  switches {string.Join("", session.Switches())}  {session.Events()}"));
                }
                session.Step(Step);
            }
            return report + FormattableString.Invariant($"stops at red {StopsAtRed}  closest approach {ClosestApproach:F2} m");
        }

        void Drive(double[] state, ref bool standing)
        {
            var speed = state[1];
            var target = state[10] * 0.9;
            var small = state[10] < 5;
            if (state[12] is >= 0 and <= 1)
            {
                var room = Math.Max(0, state[13] - (small ? 3 : 25));
                target = Math.Min(target, Math.Sqrt(2 * (small ? 0.12 : 0.25) * room));
                if (Math.Abs(speed) < 0.05 && room < 5) { if (!standing) StopsAtRed++; standing = true; }
            }
            else
            {
                standing = false;
                // Caution: the next signal may be at red, so pass this one slowly enough to stop there.
                if (state[12] is > 1 and <= 5) target = Math.Min(target, Math.Sqrt(Math.Pow(state[10] * 0.35, 2) + 2 * (small ? 0.12 : 0.25) * Math.Max(0, state[13])));
            }
            session.Command("throttle", speed < target - 0.2 ? Math.Min(100, 40 + (target - speed) * 40) : 0);
            session.Command("trainBrake", target < 0.3 ? 70 : speed > target + 0.4 ? Math.Min(70, 25 + (speed - target) * 25) : 0);
        }
    }
}
