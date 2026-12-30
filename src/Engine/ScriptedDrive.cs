// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.

using System;
using System.Text;

namespace Trackbed.Engine
{
    /// <summary>
    /// The same drive every time: release, pull away, coast, brake to a stand. The result ends in a hash of every
    /// number the engine reported at every step, so two platforms agree only if they agree exactly.
    /// </summary>
    public sealed class ScriptedDrive
    {
        public const double StepSeconds = 1.0 / 60;
        readonly Session session;
        public ScriptedDrive(Session session) => this.session = session;

        public string Run(double seconds, bool print)
        {
            var report = new StringBuilder();
            var hash = 14695981039346656037UL;
            var steps = (int)Math.Round(seconds / StepSeconds);
            for (var i = 0; i < steps; i++)
            {
                if (i == 60) session.Command("trainBrake", 0);
                if (i == steps / 8) session.Command("throttle", 100);
                if (i == steps * 5 / 8) session.Command("throttle", 0);
                if (i == steps * 6 / 8) session.Command("trainBrake", 60);
                session.Step(StepSeconds);
                var state = session.State();
                foreach (var value in state) hash = (hash ^ (ulong)BitConverter.DoubleToInt64Bits(value)) * 1099511628211UL;
                if (print && i % (steps / 24) == 0)
                    report.AppendLine(FormattableString.Invariant(
                        $"{i * StepSeconds,6:F1} s  {state[1] * 3.6,6:F1} km/h  {state[11],7:F1} m  force {state[8] / 1000,6:F2} kN  cylinder {state[7] / 1000,4:F0} kPa  grade {state[9],5:F2}%  signal {state[12]} in {state[13]:F0} m  limit {state[10] * 3.6:F0}"));
            }
            return report + $"steps {steps}  hash {hash:x16}";
        }
    }
}
