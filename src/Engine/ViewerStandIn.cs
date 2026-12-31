// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Open Rails was made with a viewer attached: a program that draws the simulation, answers its questions and tells it a few things. Here nobody draws, so
// this stands in the viewer's place. It answers, tells, and keeps what is announced until the page asks for it.
//
// Pattern: Observer. The simulation announces what happens, and does not know who listens. The price: some announcements fail if nobody does.

using System.Collections.Generic;
using Orts.Formats.Msts;
using Orts.Simulation;

namespace Trackbed.Engine
{
    sealed class ViewerStandIn
    {
        readonly Simulator simulator;
        readonly List<(string Kind, string Text)> events = new();

        /// <summary>Listens from now on. So make it before the trains are set out, because that announces things already.</summary>
        public ViewerStandIn(Simulator simulator)
        {
            this.simulator = simulator;
            simulator.QueryCarViewerLoaded += (_, query) => query.Loaded = true;
            simulator.RequestTTDetachWindow += (_, _) => Note("request", "detach");
            simulator.TTRequestStopMessageWindow += (_, _) => Note("request", "stop");
            simulator.Confirmer.DisplayMessage += (_, message) => Note("message", message.Text);
            simulator.Confirmer.PlayErrorSound += (_, _) => Note("sound", "error");
        }

        /// <summary>Keeps an event for the page.</summary>
        public void Note(string kind, string text) => events.Add((kind, text));

        /// <summary>
        /// The viewer of Open Rails tells the simulation how far one can see and how much rain or snow falls. The simulation works out the grip of the wheels
        /// from both. Without an answer it sees 0 m, which is thick fog, and takes away 40 % of the grip. The numbers are those of that viewer.
        /// </summary>
        public void TellWeather()
        {
            var weather = simulator.Weather;
            (weather.VisibilityM, weather.CloudCoverFactor, weather.PrecipitationIntensityPPSPM2, weather.PrecipitationLiquidity) = simulator.WeatherType switch
            {
                WeatherType.Rain => (1000, 0.7f, 0.010f, 1),
                WeatherType.Snow => (500, 0.6f, 0.005f, 0),
                _ => (20000, 0.05f, 0f, 1),
            };
        }

        /// <summary>Events since the last call, oldest first.</summary>
        public string Events()
        {
            if (events.Count == 0)
            {
                return "[]";
            }
            var json = JsonText.Of(writer =>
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
    }
}
