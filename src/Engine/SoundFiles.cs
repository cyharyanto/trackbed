// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Reads the sound files (.sms) of a route and its trains with Open Rails' own file reader, and hands them over as JSON. web/route/sounds.js plays them.

using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using Orts.Formats.Msts;

namespace Trackbed.Engine
{
    public static class SoundFiles
    {
        const int MostDetail = 5; // the level that Open Rails uses unless told otherwise

        /// <summary>The first group of streams that is meant for this level of detail, as Open Rails chooses it, or null.</summary>
        public static string Read(string path)
        {
            var group = new SoundManagmentFile(path).Tr_SMS?.ScalabiltyGroups.FirstOrDefault(group => group.DetailLevel <= MostDetail);
            if (group?.Streams == null || group.Activation == null) return "null";
            return Json(writer => Write(writer, group));
        }

        /// <summary>The sounds of the track itself, inside and outside a vehicle: the first kind of track that the route names.</summary>
        public static string Track(string path)
        {
            var track = new TrackTypesFile(path).FirstOrDefault();
            return Json(writer =>
            {
                writer.WriteStartArray();
                writer.WriteStringValue(track?.InsideSound);
                writer.WriteStringValue(track?.OutsideSound);
                writer.WriteEndArray();
            });
        }

        // Written by hand, because the web build leaves out the part of .NET that turns any object into JSON.
        internal static string Json(Action<Utf8JsonWriter> write)
        {
            using var stream = new MemoryStream();
            using (var writer = new Utf8JsonWriter(stream)) write(writer);
            return Encoding.UTF8.GetString(stream.ToArray());
        }

        static void Write(Utf8JsonWriter writer, ScalabiltyGroup group)
        {
            writer.WriteStartObject();
            Number(writer, "volume", group.Volume);
            writer.WriteBoolean("stereo", group.Stereo);
            writer.WriteBoolean("everywhere", group.Stereo || group.Ignore3D);
            Condition(writer, "start", group.Activation);
            Condition(writer, "stop", group.Deactivation);
            writer.WriteStartArray("streams");
            foreach (var stream in group.Streams) Write(writer, stream);
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        // Where the listener must be.
        static void Condition(Utf8JsonWriter writer, string name, Activation condition)
        {
            if (condition == null) return;
            writer.WriteStartObject(name);
            writer.WriteBoolean("outside", condition.ExternalCam);
            writer.WriteBoolean("cab", condition.CabCam);
            writer.WriteBoolean("passenger", condition.PassengerCam);
            Number(writer, "distance", condition.Distance);
            writer.WriteEndObject();
        }

        static void Write(Utf8JsonWriter writer, SMSStream stream)
        {
            writer.WriteStartObject();
            Number(writer, "volume", stream.Volume);
            writer.WriteStartArray("loudness");
            foreach (var curve in stream.VolumeCurves) Curve(writer, curve);
            writer.WriteEndArray();
            if (stream.FrequencyCurve != null)
            {
                writer.WritePropertyName("pitch");
                Curve(writer, stream.FrequencyCurve);
            }
            writer.WriteStartArray("triggers");
            foreach (var trigger in stream.Triggers ?? Enumerable.Empty<Trigger>()) Write(writer, trigger);
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        static void Curve(Utf8JsonWriter writer, VolumeCurve curve)
        {
            writer.WriteStartObject();
            writer.WriteString("by", NameOf(curve.CurveVariable));
            writer.WriteStartArray("points");
            foreach (var point in curve.CurvePoints ?? Array.Empty<CurvePoint>())
            {
                writer.WriteStartArray();
                writer.WriteNumberValue(Finite(point.X));
                writer.WriteNumberValue(Finite(point.Y));
                writer.WriteEndArray();
            }
            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        // Every trigger keeps its place in the list, because others switch it on and off by its number.
        static void Write(Utf8JsonWriter writer, Trigger trigger)
        {
            writer.WriteStartObject();
            switch (trigger)
            {
                case Initial_Trigger:
                    writer.WriteString("when", "start");
                    break;
                case Discrete_Trigger discrete:
                    writer.WriteString("when", "event");
                    writer.WriteString("event", Orts.Common.Events.From(Orts.Common.Events.Source.MSTSCar, discrete.TriggerID).ToString());
                    break;
                case Variable_Trigger variable:
                    writer.WriteString("when", variable.Type == Variable_Trigger.TriggerType.Inc_Past ? "above" : "below");
                    writer.WriteString("by", NameOf(variable.TriggerVariable));
                    Number(writer, "past", variable.Threshold);
                    break;
                case Dist_Travelled_Trigger distance:
                    writer.WriteString("when", "distance");
                    Range(writer, "every", distance.Dist_Min, distance.Dist_Max);
                    Range(writer, "volume", distance.Volume_Min, distance.Volume_Max);
                    break;
                case Random_Trigger random:
                    writer.WriteString("when", "time");
                    Range(writer, "every", random.Delay_Min, random.Delay_Max);
                    Range(writer, "volume", random.Volume_Min, random.Volume_Max);
                    break;
                default:
                    writer.WriteString("when", "never"); // rail joints and crossings under each axle: see TODO.md
                    break;
            }
            Write(writer, trigger.SoundCommand);
            writer.WriteEndObject();
        }

        static void Write(Utf8JsonWriter writer, SoundCommand command)
        {
            var name = command switch
            {
                StartLoopRelease => "loopWithEnd",
                StartLoop => "loop",
                PlayOneShot => "once",
                ReleaseLoopReleaseWithJump => "endNow",
                ReleaseLoopRelease => "end",
                SetStreamVolume => "volume",
                EnableTrigger => "enable",
                DisableTrigger => "disable",
                _ => "nothing",
            };
            writer.WriteString("do", name);
            if (command is SoundPlayCommand play)
            {
                writer.WriteBoolean("random", play.SelectionMethod == SoundCommand.SelectionMethods.RandomSelection);
                writer.WriteStartArray("files");
                foreach (var file in play.Files ?? Array.Empty<string>()) writer.WriteStringValue(file);
                writer.WriteEndArray();
            }
            if (command is SetStreamVolume volume) Number(writer, "to", volume.Volume);
            if (command is DisableTrigger other) writer.WriteNumber("trigger", other.TriggerID - 1);
        }

        /// <summary>The name of what steers a sound, such as Speed or EngineRPM0. Session.SoundFields lists those that a drive reports.</summary>
        static string NameOf(SoundVariable variable) => variable.SourceID < 0 ? variable.Control.ToString() : $"{variable.Control}{variable.SourceID}";

        static void Range(Utf8JsonWriter writer, string name, float least, float most)
        {
            writer.WriteStartArray(name);
            writer.WriteNumberValue(Finite(least));
            writer.WriteNumberValue(Finite(most));
            writer.WriteEndArray();
        }

        static void Number(Utf8JsonWriter writer, string name, float value) => writer.WriteNumber(name, Finite(value));
        static float Finite(float value) => float.IsFinite(value) ? value : 0;
    }
}
