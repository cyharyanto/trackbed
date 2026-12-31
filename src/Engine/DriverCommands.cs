// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// What the driver can do, by name. The page sends each action as a name and a number, so it can be noted down and done again.
//
// Pattern: Command, the side that carries it out. web/engine-worker.js has the other side, which notes and repeats them.

using System;
using System.Linq;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.Signalling;
using ORTS.Common;
using ORTS.Scripting.Api;

namespace Trackbed.Engine
{
    sealed class DriverCommands
    {
        readonly ViewerStandIn viewer;
        readonly RailwayReport railway;

        public DriverCommands(ViewerStandIn viewer, RailwayReport railway)
        {
            this.viewer = viewer;
            this.railway = railway;
        }

        /// <summary>
        /// Applies a driving action. Percentages run from 0 to 100, and the train brake has its emergency position above that. Returns false if nothing came of
        /// it: the name is unknown, a switch did not move, or only a steam engine has such a lever.
        /// </summary>
        /// <param name="locomotive">The one that is driven now. A drive can go over to another, so it is not kept here.</param>
        public bool Command(MSTSLocomotive locomotive, string name, double value)
        {
            var percent = (float)Math.Clamp(value, 0, 100);
            switch (name)
            {
                case "throttle":
                    locomotive.SetThrottlePercent(percent);
                    return true;
                case "trainBrake":
                    BrakeValve.Move(locomotive, value);
                    return true;
                case "engineBrake":
                    locomotive.SetEngineBrakePercent(percent);
                    return true;
                case "reverser":
                    locomotive.SetDirection(value > 0 ? Direction.Forward : value < 0 ? Direction.Reverse : Direction.N);
                    return true;
                case "horn":
                    locomotive.ManualHorn = value != 0;
                    return true;
                case "sander":
                    locomotive.Sander = value != 0;
                    return true;
                case "cylinderCocks" when locomotive is MSTSSteamLocomotive steam:
                    // Open Rails can only turn them over.
                    if (steam.CylinderCocksAreOpen != (value != 0))
                    {
                        steam.ToggleCylinderCocks();
                    }
                    return true;
                case "cutoff" when locomotive is MSTSSteamLocomotive steam:
                    steam.SetCutoffPercent((float)value);
                    return true;
                case "switchAhead":
                    return ThrowSwitch(locomotive, Direction.Forward);
                case "switchBehind":
                    return ThrowSwitch(locomotive, Direction.Reverse);
                case "signalPermission":
                    locomotive.Train.RequestSignalPermission(value < 0 ? Direction.Reverse : Direction.Forward);
                    return true;
                case "alerter":
                    locomotive.AlerterReset();
                    return true;
                default:
                    return false;
            }
        }

        // In a timetabled drive the signals choose the road, so a driver's request is refused, as it would be on the line.
        bool ThrowSwitch(MSTSLocomotive locomotive, Direction direction)
        {
            var train = locomotive.Train;
            // Until a train has been that way, Open Rails keeps no route behind it, and has no switch to look for there.
            if (train.ValidRoute[direction == Direction.Reverse ? 1 : 0] == null)
            {
                viewer.Note("switch", "none");
                return false;
            }
            var before = railway.Switches();
            var isMoved = Signals.RequestSetSwitch(train, direction) && !railway.Switches().SequenceEqual(before);
            viewer.Note("switch", isMoved ? "moved" : "refused");
            return isMoved;
        }
    }
}
