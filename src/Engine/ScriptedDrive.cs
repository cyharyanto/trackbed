// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// One drive that is always the same, to compare platforms: tests/Parity runs it in a browser and as an ordinary program.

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
        const int LinesPrinted = 24;

        // The numbers of the FNV-1a hash. Here it takes a whole number at a time, and not a byte.
        const ulong HashStart = 14695981039346656037UL;
        const ulong HashFactor = 1099511628211UL;

        readonly Session session;

        public ScriptedDrive(Session session) => this.session = session;

        public string Run(double seconds, bool print)
        {
            var report = new StringBuilder();
            var hash = HashStart;
            var steps = (int)Math.Round(seconds / StepSeconds);
            for (var i = 0; i < steps; i++)
            {
                Drive(i, steps);
                session.Step(StepSeconds);
                var state = session.State();
                foreach (var value in state)
                {
                    hash = (hash ^ (ulong)BitConverter.DoubleToInt64Bits(value)) * HashFactor;
                }
                if (print && i % (steps / LinesPrinted) == 0)
                {
                    report.AppendLine(Line(i * StepSeconds, state));
                }
            }
            return report + $"steps {steps}  hash {hash:x16}";
        }

        void Drive(int step, int steps)
        {
            if (step == 60)
            {
                session.Command("trainBrake", 0);
            }
            if (step == steps / 8)
            {
                session.Command("throttle", 100);
            }
            if (step == steps * 5 / 8)
            {
                session.Command("throttle", 0);
            }
            if (step == steps * 6 / 8)
            {
                session.Command("trainBrake", 60);
            }
        }

        static string Line(double time, double[] state)
        {
            double Of(string name) => state[StateReport.IndexOf(name)];
            return FormattableString.Invariant($"{time,6:F1} s  {Of("speed") * 3.6,6:F1} km/h  {Of("distance"),7:F1} m  ")
                + FormattableString.Invariant($"force {Of("force") / 1000,6:F2} kN  cylinder {Of("brakeCylinder") / 1000,4:F0} kPa  ")
                + FormattableString.Invariant($"grade {Of("gradient"),5:F2}%  ")
                + FormattableString.Invariant($"signal {Of("signalAspect")} in {Of("signalDistance"):F0} m  limit {Of("speedLimit") * 3.6:F0}");
        }
    }
}
