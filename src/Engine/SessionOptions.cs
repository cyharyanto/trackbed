// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What a person chose for a drive: the same choices as in the menu of Open Rails.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Orts.Formats.Msts;

namespace Trackbed.Engine
{
    /// <summary>File names have no folder and no ending, except those of timetables, which have several endings.</summary>
    public sealed record SessionOptions(string Route, string Path, string Consist)
    {
        /// <summary>An activity file name. It brings its own trains, path and time, and replaces the other choices.</summary>
        public string Activity { get; init; }

        /// <summary>A timetable file name with its ending. It brings its own trains, paths and times.</summary>
        public string Timetable { get; init; }

        /// <summary>The train of the timetable that the player drives, as "description of the table:name of the train".</summary>
        public string TimetableTrain { get; init; }

        public string StartTime { get; init; } = "09:30";
        public SeasonType Season { get; init; } = SeasonType.Summer;
        public WeatherType Weather { get; init; } = WeatherType.Clear;

        /// <summary>Settings of Open Rails that differ from their usual values, by the names that Open Rails gives them.</summary>
        public IReadOnlyDictionary<string, string> Settings { get; init; } = new Dictionary<string, string>();

        /// <summary>Reads the choices as the page sends them. Whatever is left out or empty keeps its usual value.</summary>
        public static SessionOptions FromJson(string json)
        {
            using var document = JsonDocument.Parse(json);
            var given = document.RootElement;
            string Text(string name) => given.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String && value.GetString() is { Length: > 0 } text ? text : null;
            int Number(string name, int usual, int most) => given.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number ? Math.Clamp(value.GetInt32(), 0, most) : usual;
            return new SessionOptions(Text("route"), Text("path") ?? "", Text("consist") ?? "")
            {
                Activity = Text("activity"),
                Timetable = Text("timetable"),
                TimetableTrain = Text("timetableTrain"),
                StartTime = Text("time") ?? "09:30",
                Season = (SeasonType)Number("season", (int)SeasonType.Summer, (int)SeasonType.Winter),
                Weather = (WeatherType)Number("weather", (int)WeatherType.Clear, (int)WeatherType.Rain),
                Settings = given.TryGetProperty("settings", out var settings) && settings.ValueKind == JsonValueKind.Object
                    ? settings.EnumerateObject().ToDictionary(setting => setting.Name, setting => setting.Value.ToString())
                    : new Dictionary<string, string>(),
            };
        }
    }
}
