// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Readings that several reports share.

using Orts.Formats.Msts;
using Orts.Simulation.RollingStocks;

namespace Trackbed.Engine
{
    static class Readings
    {
        const double PascalsPerPsi = 6894.757;
        static readonly CabViewControl WaterGlass = new() { ControlType = new CabViewControlType(CABViewControlTypes.BOILER_WATER_GRADE) };

        /// <summary>Open Rails counts pressures in pounds on a square inch.</summary>
        public static double Pascals(double psi) => psi * PascalsPerPsi;

        /// <summary>How full the water glass stands, from 0 to 1. Open Rails tells it only to an instrument of a cab.</summary>
        public static float WaterLevel(MSTSSteamLocomotive locomotive) => locomotive.GetDataOf(WaterGlass);
    }
}
