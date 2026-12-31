// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Rows of numbers as the readers of shapes, worlds and ground write them. Open Rails keeps them as floats, and they are written as floats, with the fewest
// digits that give the same float back. A number that is none becomes 0, because JSON has no word for it.

using System.Text.Json;
using Microsoft.Xna.Framework;

namespace Trackbed.Engine
{
    static class SceneryNumbers
    {
        /// <param name="name">Null in a list, where values have no names.</param>
        public static void WriteNumbers(this Utf8JsonWriter writer, string name, params float[] values)
        {
            if (name == null)
            {
                writer.WriteStartArray();
            }
            else
            {
                writer.WriteStartArray(name);
            }
            foreach (var value in values)
            {
                writer.WriteNumberValue(float.IsFinite(value) ? value : 0);
            }
            writer.WriteEndArray();
        }

        /// <summary>A matrix in rows, with vectors on the left, which is also the order in which WebGL keeps its columns.</summary>
        public static void WriteMatrix(this Utf8JsonWriter writer, string name, Matrix m) => writer.WriteNumbers(name,
            m.M11, m.M12, m.M13, m.M14,
            m.M21, m.M22, m.M23, m.M24,
            m.M31, m.M32, m.M33, m.M34,
            m.M41, m.M42, m.M43, m.M44);
    }
}
