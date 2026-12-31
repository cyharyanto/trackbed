// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// The driver's valve for the brakes of the whole train, as one lever from 0 to 110: 0 releases, up to 100 is service braking, and more is the emergency
// position. Open Rails has another scale, and engines differ in how they brake in an emergency.
//
// Pattern: Adapter. One lever for the page, whatever valve the engine has.

using System;
using System.Linq;
using Orts.Simulation.Physics;
using Orts.Simulation.RollingStocks;
using Orts.Simulation.RollingStocks.SubSystems.Controllers;
using ORTS.Scripting.Api;

namespace Trackbed.Engine
{
    static class BrakeValve
    {
        const float UsualService = 60; // percent of the handle
        const float FullService = 100;
        const float Emergency = 110; // the position beyond full service. Every value above full service means it
        const float SteepSlope = 0.01f; // 1 in 100

        /// <summary>
        /// Moves the valve. Open Rails takes percentages of service braking and enters the emergency position only above 100. It leaves that position only
        /// below 100, so full service is asked for as a little less. A valve without an emergency position has the emergency button instead.
        /// </summary>
        public static void Move(MSTSLocomotive locomotive, double percent)
        {
            var isEmergency = percent > FullService;
            var hasPosition = EmergencyPosition(locomotive) != null;
            locomotive.TrainBrakeController.EmergencyBrakingPushButton = isEmergency && !hasPosition;
            var fullService = hasPosition ? FullService - 0.1 : FullService;
            locomotive.SetTrainBrakePercent((float)(isEmergency ? Emergency : Math.Clamp(percent, 0, fullService)));
        }

        /// <summary>Where the valve stands, in the same numbers as <see cref="Move"/> takes.</summary>
        public static double Position(MSTSLocomotive locomotive)
        {
            var valve = locomotive.TrainBrakeController;
            if (valve.EmergencyBraking)
            {
                return Emergency;
            }
            var service = EmergencyPosition(locomotive)?.Value ?? 1;
            return service > 0 ? Math.Min(FullService, valve.CurrentValue / service * 100) : 0;
        }

        /// <summary>
        /// Applies the brakes of the whole train at once, as they are on a train that has been standing. Moving the handle alone would let a long train roll
        /// down a slope until the air has left the pipe. On a steep slope, or with a handle that only holds at the first setting, it is full service.
        /// </summary>
        public static void HoldTrain(MSTSLocomotive locomotive)
        {
            var train = locomotive.Train;
            var charged = train.EqualReservoirPressurePSIorInHg;
            var settings = SlopeUnder(train) > SteepSlope ? new[] { FullService } : new[] { UsualService, FullService };
            foreach (var percent in settings)
            {
                Move(locomotive, percent);
                train.UnconditionalInitializeBrakes();
                if (train.EqualReservoirPressurePSIorInHg < charged)
                {
                    return;
                }
            }
        }

        /// <summary>The last position of the valve, if it is the one for an emergency.</summary>
        static MSTSNotch EmergencyPosition(MSTSLocomotive locomotive) =>
            locomotive.TrainBrakeController.Notches.LastOrDefault() is { Type: ControllerState.Emergency } last ? last : null;

        /// <summary>
        /// The slope that pulls at the whole train, up or down: 0.01 is 1 in 100. Heavy cars count for more. Sum() adds in double precision and rounds once. A
        /// loop over floats would round each time, and near the limit another brake setting would follow.
        /// </summary>
        static float SlopeUnder(Train train)
        {
            var pull = train.Cars.Sum(car => car.MassKG * car.WorldPosition.XNAMatrix.M32);
            var mass = train.Cars.Sum(car => car.MassKG);
            return Math.Abs(pull) / Math.Max(1, mass);
        }
    }
}
