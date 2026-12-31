// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Open Rails cuts the world into tiles of 2048 m, and gives a place as a tile and metres inside it. The page wants metres from one point. This is that point:
// the place where the train began.
//
// Pattern: Value Object. It never changes, and two of the same numbers are the same place, so every part may keep a copy.

using System.Text.Json;
using ORTS.Common;

namespace Trackbed.Engine
{
    readonly record struct Origin(int TileX, int TileZ, float X, float Z)
    {
        const double TileSize = 2048;

        public static Origin Of(WorldPosition place)
        {
            var inTile = place.Location;
            return new Origin(place.TileX, place.TileZ, inTile.X, inTile.Z);
        }

        /// <summary>Metres to the east, of a place as Open Rails gives it.</summary>
        public double East(int tileX, double x) => (tileX - TileX) * TileSize + x - X;

        /// <summary>Metres to the north, of a place as Open Rails gives it.</summary>
        public double North(int tileZ, double z) => (tileZ - TileZ) * TileSize + z - Z;

        /// <summary>
        /// Metres to the south, of a vehicle. The matrix of a vehicle counts to the south already, unlike all other places.
        /// It is the same place as -North, but not always the same zero: this gives 0 where that gives -0. The numbers of a drive are compared bit by bit,
        /// so keep the two apart.
        /// </summary>
        public double South(int tileZ, double southInTile) => -(tileZ - TileZ) * TileSize + southInTile + Z;

        /// <summary>Writes a place as the page wants it: east, up, south.</summary>
        public void WritePoint(Utf8JsonWriter writer, string name, int tileX, int tileZ, double x, double y, double z)
        {
            writer.WriteStartArray(name);
            writer.WriteNumberValue(East(tileX, x));
            writer.WriteNumberValue(y);
            writer.WriteNumberValue(-North(tileZ, z));
            writer.WriteEndArray();
        }
    }
}
