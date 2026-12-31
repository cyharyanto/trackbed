// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Opens a railway for a drive, in the way that the player chose: an activity, a timetable, or a train and a path of one's own.
// Open Rails wants two calls. First it reads the route. Then, when somebody listens to it, it sets out the trains.

using System.Linq;
using Orts.Simulation;
using ORTS.Common;
using ORTS.Settings;

namespace Trackbed.Engine
{
    static class Opening
    {
        /// <summary>Loading can be broken off in Open Rails. Here it never is.</summary>
        public static CancellationToken Never => new CancellationTokenSource(() => { }).Token;

        /// <summary>Reads the route, with the settings and choices of the player, as Open Rails does for a new and for a resumed drive.</summary>
        public static Simulator Read(SessionOptions options)
        {
            var settings = new UserSettings(options.Settings.Select(setting => $"{setting.Key}={setting.Value}").ToArray());
            if (options.Timetable != null)
            {
                return new Simulator(settings, TimetableOf(options), true, true);
            }
            if (options.Activity != null)
            {
                var withActivity = new Simulator(settings, ActivityOf(options), false, true);
                withActivity.SetActivity(ActivityOf(options));
                return withActivity;
            }
            var exploring = new Simulator(settings, PathOf(options), false, true);
            exploring.SetExplore(PathOf(options), ConsistOf(options), options.StartTime, SeasonOf(options), WeatherOf(options));
            return exploring;
        }

        /// <summary>Sets out the trains of a new drive.</summary>
        public static void Begin(Simulator simulator, SessionOptions options)
        {
            if (options.Timetable == null)
            {
                simulator.Start(Never);
                return;
            }
            var arguments = new[] { TimetableOf(options), options.TimetableTrain, "0", SeasonOf(options), WeatherOf(options) };
            simulator.StartTimetable(arguments, Never);
        }

        static string FolderOf(SessionOptions options) => ContentPaths.Whole($@"ROUTES\{options.Route}");
        static string PathOf(SessionOptions options) => $@"{FolderOf(options)}\PATHS\{options.Path}.pat";
        static string ConsistOf(SessionOptions options) => ContentPaths.Whole($@"TRAINS\CONSISTS\{options.Consist}.con");
        static string ActivityOf(SessionOptions options) => $@"{FolderOf(options)}\ACTIVITIES\{options.Activity}.act";
        static string TimetableOf(SessionOptions options) => $@"{FolderOf(options)}\ACTIVITIES\OPENRAILS\{options.Timetable}";

        // Open Rails takes both as numbers in a text.
        static string SeasonOf(SessionOptions options) => ((int)options.Season).ToString();
        static string WeatherOf(SessionOptions options) => ((int)options.Weather).ToString();
    }
}
