// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Makes the JSON texts that the engine answers with. They are written word by word, because the web build leaves out the part of .NET that turns any
// object into JSON.
//
// Each reader keeps its own helper for rows of numbers. A float written as a double shows other digits, so those helpers must not be joined.

using System;
using System.IO;
using System.Text;
using System.Text.Json;

namespace Trackbed.Engine
{
    static class JsonText
    {
        /// <summary>The text of one value: whatever <paramref name="write"/> writes.</summary>
        public static string Of(Action<Utf8JsonWriter> write)
        {
            using var stream = new MemoryStream();
            using (var writer = new Utf8JsonWriter(stream))
            {
                write(writer);
            }
            return Encoding.UTF8.GetString(stream.GetBuffer(), 0, (int)stream.Length);
        }

        /// <summary>The text of an object. <paramref name="writeMembers"/> writes what is between its braces.</summary>
        public static string OfObject(Action<Utf8JsonWriter> writeMembers) => Of(writer =>
        {
            writer.WriteStartObject();
            writeMembers(writer);
            writer.WriteEndObject();
        });
    }
}
