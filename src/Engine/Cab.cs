// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// The instruments of a cab that came with an engine: what they are, and what each one shows now.
// Places are in the units of the cab file, where the picture of the cab is 640 wide and 480 high.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Orts.Formats.Msts;
using Orts.Simulation.RollingStocks;

namespace Trackbed.Engine
{
    static class Cab
    {
        /// <summary>Levers and valves that say how far they are open, from 0 to 1. The picture with the nearest share is shown.</summary>
        static readonly HashSet<CABViewControlTypes> ShownByShare = new()
        {
            CABViewControlTypes.ENGINE_BRAKE, CABViewControlTypes.BRAKEMAN_BRAKE, CABViewControlTypes.TRAIN_BRAKE, CABViewControlTypes.REGULATOR,
            CABViewControlTypes.CUTOFF, CABViewControlTypes.BLOWER, CABViewControlTypes.DAMPERS_FRONT, CABViewControlTypes.STEAM_HEAT,
            CABViewControlTypes.ORTS_WATER_SCOOP, CABViewControlTypes.WATER_INJECTOR1, CABViewControlTypes.WATER_INJECTOR2, CABViewControlTypes.SMALL_EJECTOR,
            CABViewControlTypes.ORTS_LARGE_EJECTOR, CABViewControlTypes.FIREHOLE, CABViewControlTypes.THROTTLE, CABViewControlTypes.THROTTLE_DISPLAY,
            CABViewControlTypes.DYNAMIC_BRAKE, CABViewControlTypes.DYNAMIC_BRAKE_DISPLAY, CABViewControlTypes.CP_HANDLE, CABViewControlTypes.CPH_DISPLAY,
        };

        static IEnumerable<CabViewControl> Controls(MSTSLocomotive engine)
        {
            var file = engine.CabViewList.Count > 0 ? engine.CabViewList[0].CVFFile : null;
            return (IEnumerable<CabViewControl>)file?.CabViewControls ?? Array.Empty<CabViewControl>();
        }

        public static void Describe(Utf8JsonWriter writer, MSTSLocomotive engine)
        {
            writer.WriteStartArray();
            foreach (var control in Controls(engine))
            {
                writer.WriteStartObject();
                writer.WriteString("type", control.ControlType.Type.ToString());
                writer.WriteString("picture", string.IsNullOrEmpty(control.ACEFile) ? "" : ContentPaths.Within(control.ACEFile));
                Numbers(writer, "box", control.PositionX, control.PositionY, control.Width, control.Height);
                Numbers(writer, "range", control.MinValue, control.MaxValue);
                writer.WriteString("style", control.ControlStyle.ToString());
                writer.WriteNumber("view", control.CabViewpoint);
                switch (control)
                {
                    case CVCDial dial:
                        writer.WriteString("kind", "dial");
                        Numbers(writer, "turn", dial.FromDegree, dial.ToDegree, dial.Center, dial.Direction);
                        break;
                    case CVCFirebox:
                        writer.WriteString("kind", "fire");
                        break;
                    case CVCGauge gauge:
                        writer.WriteString("kind", "gauge");
                        Numbers(writer, "lie", gauge.Orientation, gauge.Direction);
                        Numbers(writer, "area", gauge.Area.X, gauge.Area.Y, gauge.Area.Width, gauge.Area.Height);
                        Colour(writer, "above", gauge.PositiveColor);
                        Colour(writer, "below", gauge.NegativeColor);
                        break;
                    case CVCDigital digital:
                        writer.WriteString("kind", digital is CVCDigitalClock ? "clock" : "digital");
                        Numbers(writer, "digits",
                            digital.LeadingZeros,
                            digital.Accuracy,
                            digital.AccuracySwitch,
                            digital.Justification,
                            digital.FontSize,
                            digital.FontStyle,
                            digital.Rotation);
                        Colour(writer, "above", digital.PositiveColor);
                        Colour(writer, "below", digital.NegativeColor);
                        break;
                    case CVCWithFrames frames:
                        writer.WriteString("kind", "frames");
                        Numbers(writer, "sheet", frames.FramesCount, frames.FramesX, frames.FramesY);
                        break;
                    default:
                        writer.WriteString("kind", "other");
                        break;
                }
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        /// <summary>One number for each instrument, in the order of Describe: what it reads, or which of its pictures to show.</summary>
        public static double[] Values(MSTSLocomotive engine) => Controls(engine).Select(control =>
        {
            var value = engine.GetDataOf(control);
            return control is CVCWithFrames frames ? Picture(engine, frames, value) : value;
        }).ToArray();

        /// <summary>Which of its pictures an instrument shows, counted from 0.</summary>
        static double Picture(MSTSLocomotive engine, CVCWithFrames control, float value)
        {
            var index = PictureFor(engine, control, value);
            // Some levers name the picture of each of their positions.
            if (control is CVCDiscrete lever and not CVCSignal && lever.Positions.Count == control.Values.Count && index >= 0 && index < lever.Positions.Count)
            {
                index = lever.Positions[index];
            }
            return Math.Clamp(index, 0, Math.Max(0, control.FramesCount - 1));
        }

        static int PictureFor(MSTSLocomotive engine, CVCWithFrames control, float value)
        {
            var type = control.ControlType.Type;
            switch (type)
            {
                case CABViewControlTypes.DYNAMIC_BRAKE when engine.DynamicBrakeController != null && !engine.HasSmoothStruc:
                    return engine.DynamicBrakeController.CurrentNotch;
                case CABViewControlTypes.CP_HANDLE:
                case CABViewControlTypes.CPH_DISPLAY:
                    return Nearest(control, engine.GetCombinedHandleValue(false));
                case CABViewControlTypes.FRICTION_BRAKING:
                    return value > 0.001 ? 1 : 0;
                default:
                    return ShownByShare.Contains(type) ? Nearest(control, value) : (int)value;
            }
        }

        // The picture whose own value is nearest. Without values, the pictures are spread evenly.
        static int Nearest(CVCWithFrames control, float share)
        {
            if (share > 1)
            {
                share /= 100; // it was given in percent
            }
            var hasRange = control.MinValue != control.MaxValue;
            if (hasRange)
            {
                share = Math.Clamp(share, (float)control.MinValue, (float)control.MaxValue);
            }
            if (control.Values.Count <= 1)
            {
                return hasRange ? (int)(control.FramesCount * share / (control.MaxValue - control.MinValue)) : 0;
            }
            var best = 0;
            for (var i = 1; i < control.Values.Count; i++)
            {
                if (Math.Abs(control.Values[i] - share) < Math.Abs(control.Values[best] - share))
                {
                    best = i;
                }
            }
            return control.Reversed ? control.Values.Count - 1 - best : best;
        }

        static void Colour(Utf8JsonWriter writer, string name, color value) => Numbers(writer, name, value.R, value.G, value.B, value.A);

        static void Numbers(Utf8JsonWriter writer, string name, params double[] values)
        {
            writer.WriteStartArray(name);
            foreach (var value in values)
            {
                writer.WriteNumberValue(double.IsFinite(value) ? value : 0);
            }
            writer.WriteEndArray();
        }
    }
}
