// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Replaces Orts.Simulation/Common/Scripting/ScriptManager.cs, which compiles C# scripts supplied with content.
// Scripts are skipped and reported. Open Rails then uses its built-in behaviour.

using System.Collections.Generic;

namespace Orts.Common.Scripting
{
    public class ScriptManager
    {
        public static readonly List<string> Skipped = new();

        internal ScriptManager() { }

        public object Load(string[] pathArray, string name, string nameSpace = "ORTS.Scripting.Script")
        {
            if (pathArray != null && !string.IsNullOrEmpty(name))
            {
                Skipped.Add(name);
            }

            return null;
        }

        public System.Reflection.Assembly LoadFolder(string path) => null;
        public void Mark() { }
        public string GetStatus() => "";
    }
}
