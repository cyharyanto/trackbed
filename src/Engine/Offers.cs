// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What a folder has to offer for the first screen: its routes and trains, and the runs of each route, by the names that their makers gave them.

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Orts.Formats.Msts;
using Orts.Formats.OR;
using Trackbed.Platform;

namespace Trackbed.Engine
{
    public static class Offers
    {
        static readonly string[] TimetableEndings = { "*.timetable_or", "*.timetable-or" };

        /// <summary>The routes and trains in a folder.</summary>
        public static string RoutesAndTrains() => JsonText.OfObject(writer =>
        {
            var routes = VirtualFolder.GetDirectories(ContentPaths.Whole("ROUTES"));
            WriteEach(writer, "routes", routes.SelectMany(folder => VirtualFolder.GetFiles(folder, "*.trk").Take(1)), file => WriteRoute(writer, file));
            var engines = new Dictionary<string, (string Name, string About)>();
            WriteEach(writer, "trains", FilesIn(@"TRAINS\CONSISTS", "*.con"), file => WriteTrain(writer, file, engines));
        });

        /// <summary>The paths, activities and timetables of one route.</summary>
        public static string Runs(string route) => JsonText.OfObject(writer =>
        {
            var timetables = TimetableEndings.SelectMany(ending => FilesIn($@"ROUTES\{route}\ACTIVITIES\OPENRAILS", ending));
            WriteEach(writer, "paths", FilesIn($@"ROUTES\{route}\PATHS", "*.pat"), file => WritePath(writer, file));
            WriteEach(writer, "activities", FilesIn($@"ROUTES\{route}\ACTIVITIES", "*.act"), file => WriteActivity(writer, file));
            WriteEach(writer, "timetables", timetables, file => WriteTimetable(writer, file));
        });

        static void WriteRoute(Utf8JsonWriter writer, string file)
        {
            var route = new RouteFile(file).Tr_RouteFile;
            WriteTexts(writer, ("file", NameOf(file[..file.LastIndexOf('\\')])), ("name", route.Name), ("about", route.Description));
        }

        /// <param name="engines">Those that were read already. Many trains share one.</param>
        static void WriteTrain(Utf8JsonWriter writer, string file, Dictionary<string, (string Name, string About)> engines)
        {
            var train = new ConsistFile(file, false).Train.TrainCfg;
            // The first engine says what the train is driven from. A train without one cannot be driven.
            var first = train.WagonList.First(vehicle => vehicle.IsEngine);
            var path = ContentPaths.Whole($@"TRAINS\TRAINSET\{first.Folder}\{first.Name}.eng");
            if (!engines.TryGetValue(path, out var engine))
            {
                var read = new EngineFile(path);
                engine = (string.IsNullOrWhiteSpace(read.Name) ? first.Name : read.Name, read.Description);
                engines[path] = engine;
            }
            var hasName = !string.IsNullOrWhiteSpace(train.Name) && train.Name != "Loose consist.";
            var name = hasName ? train.Name : StemOf(file);
            WriteTexts(writer, ("file", StemOf(file)), ("name", name), ("engine", engine.Name), ("about", engine.About));
            writer.WriteNumber("vehicles", train.WagonList.Count);
        }

        static void WritePath(Utf8JsonWriter writer, string file)
        {
            var path = new PathFile(file);
            if (!path.IsPlayerPath)
            {
                throw new InvalidDataException("for other trains");
            }
            WriteTexts(writer, ("file", StemOf(file)), ("name", path.Name), ("start", path.Start), ("end", path.End));
        }

        static void WriteActivity(Utf8JsonWriter writer, string file)
        {
            var activity = new ActivityFile(file, true, false).Tr_Activity.Tr_Activity_Header;
            WriteTexts(writer, ("file", StemOf(file)), ("name", activity.Name), ("about", activity.Description), ("briefing", activity.Briefing));
            writer.WriteString("time", $"{activity.StartTime.Hour:00}:{activity.StartTime.Minute:00}");
            writer.WriteNumber("season", (int)activity.Season);
            writer.WriteString("lasts", activity.Duration.FormattedDurationTime());
            writer.WriteNumber("weather", (int)activity.Weather);
            writer.WriteNumber("difficulty", (int)activity.Difficulty);
        }

        static void WriteTimetable(Utf8JsonWriter writer, string file)
        {
            var table = new TimetableFileLite(file);
            WriteTexts(writer, ("file", NameOf(file)), ("name", table.Description), ("about", table.Briefing));
            writer.WriteStartArray("trains");
            foreach (var train in table.Trains)
            {
                writer.WriteStartObject();
                WriteTexts(writer,
                    ("name", train.Train),
                    ("consist", train.LeadingConsist),
                    ("path", train.Path),
                    ("time", train.StartTime),
                    ("briefing", train.Briefing));
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        static string[] FilesIn(string folder, string pattern) => VirtualFolder.GetFiles(ContentPaths.Whole(folder), pattern);

        // A file that cannot be read is marked with its fault, so that one bad file does not hide the rest.
        static void WriteEach(Utf8JsonWriter writer, string name, IEnumerable<string> files, Action<string> write)
        {
            writer.WriteStartArray(name);
            foreach (var file in files)
            {
                writer.WriteStartObject();
                try
                {
                    write(file);
                }
                catch (Exception error)
                {
                    writer.WriteString("fault", error.Message);
                }
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        static void WriteTexts(Utf8JsonWriter writer, params (string Name, string Text)[] texts)
        {
            foreach (var (name, text) in texts)
            {
                writer.WriteString(name, text?.Trim() ?? "");
            }
        }

        static string NameOf(string path) => path[(path.LastIndexOf('\\') + 1)..];

        // Without the ending, which has three letters here. The name itself may have dots.
        static string StemOf(string path) => NameOf(path)[..^4];
    }
}
