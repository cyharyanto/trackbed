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
        const string UsualStartTime = "09:30";

        /// <summary>An activity file name. It brings its own trains, path and time, and replaces the other choices.</summary>
        public string Activity { get; init; }

        /// <summary>A timetable file name with its ending. It brings its own trains, paths and times.</summary>
        public string Timetable { get; init; }

        /// <summary>The train of the timetable that the player drives, as "description of the table:name of the train".</summary>
        public string TimetableTrain { get; init; }

        public string StartTime { get; init; } = UsualStartTime;
        public SeasonType Season { get; init; } = SeasonType.Summer;
        public WeatherType Weather { get; init; } = WeatherType.Clear;

        /// <summary>Settings of Open Rails that differ from their usual values, by the names that Open Rails gives them.</summary>
        public IReadOnlyDictionary<string, string> Settings { get; init; } = new Dictionary<string, string>();

        /// <summary>Reads the choices as the page sends them. Whatever is left out or empty keeps its usual value.</summary>
        public static SessionOptions FromJson(string json)
        {
            using var document = JsonDocument.Parse(json);
            var given = document.RootElement;
            return new SessionOptions(TextOf(given, "route"), TextOf(given, "path") ?? "", TextOf(given, "consist") ?? "")
            {
                Activity = TextOf(given, "activity"),
                Timetable = TextOf(given, "timetable"),
                TimetableTrain = TextOf(given, "timetableTrain"),
                StartTime = TextOf(given, "time") ?? UsualStartTime,
                Season = (SeasonType)NumberOf(given, "season", (int)SeasonType.Summer, (int)SeasonType.Winter),
                Weather = (WeatherType)NumberOf(given, "weather", (int)WeatherType.Clear, (int)WeatherType.Rain),
                Settings = SettingsOf(given),
            };
        }

        static string TextOf(JsonElement given, string name)
        {
            var isText = given.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String;
            var text = isText ? value.GetString() : null;
            return string.IsNullOrEmpty(text) ? null : text;
        }

        /// <summary>A number from 0 to <paramref name="most"/>.</summary>
        static int NumberOf(JsonElement given, string name, int usual, int most)
        {
            var isNumber = given.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number;
            return isNumber ? Math.Clamp(value.GetInt32(), 0, most) : usual;
        }

        static Dictionary<string, string> SettingsOf(JsonElement given)
        {
            var hasSettings = given.TryGetProperty("settings", out var settings) && settings.ValueKind == JsonValueKind.Object;
            return hasSettings ? settings.EnumerateObject().ToDictionary(setting => setting.Name, setting => setting.Value.ToString()) : new();
        }
    }
}
