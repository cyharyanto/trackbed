// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Replaces Orts.Common/SettingsStore.cs, which uses the Windows registry and INI files.
// Settings live in memory and start at the Open Rails defaults.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace ORTS.Common
{
    public abstract class SettingsStore
    {
        protected string Section { get; }
        protected SettingsStore(string section) => Section = section;

        protected static void AssertGetUserValueType(Type type) { }
        public abstract string[] GetUserNames();
        public abstract object GetUserValue(string name, Type type);
        public abstract void SetUserValue(string name, bool value);
        public abstract void SetUserValue(string name, int value);
        public abstract void SetUserValue(string name, long value);
        public abstract void SetUserValue(string name, DateTime value);
        public abstract void SetUserValue(string name, TimeSpan value);
        public abstract void SetUserValue(string name, string value);
        public abstract void SetUserValue(string name, int[] value);
        public abstract void SetUserValue(string name, string[] value);
        public abstract void DeleteUserValue(string name);
        public virtual void Discard() { }
        public abstract string GetStoreName();

        public static SettingsStore GetSettingStore(string filePath, string registryKey, string section) => new SettingsStoreMemory(section);
    }

    public class SettingsStoreMemory : SettingsStore
    {
        readonly Dictionary<string, object> values = new();
        public SettingsStoreMemory(string section) : base(section) { }

        public override string[] GetUserNames() => values.Keys.ToArray();
        public override object GetUserValue(string name, Type type) => values.GetValueOrDefault(name);
        public override void SetUserValue(string name, bool value) => values[name] = value;
        public override void SetUserValue(string name, int value) => values[name] = value;
        public override void SetUserValue(string name, long value) => values[name] = value;
        public override void SetUserValue(string name, DateTime value) => values[name] = value;
        public override void SetUserValue(string name, TimeSpan value) => values[name] = value;
        public override void SetUserValue(string name, string value) => values[name] = value;
        public override void SetUserValue(string name, int[] value) => values[name] = value;
        public override void SetUserValue(string name, string[] value) => values[name] = value;
        public override void DeleteUserValue(string name) => values.Remove(name);
        public override string GetStoreName() => "memory";
    }

    public class SettingsStoreLocalIni : SettingsStoreMemory
    {
        public SettingsStoreLocalIni(string filePath, string section) : base(section) { }
        public string[] GetSectionNames() => Array.Empty<string>();
    }

    // Windows INI file calls. Zero means "nothing found".
    public static class NativeMethods
    {
        public static int GetPrivateProfileString(string section, string key, string fallback, string buffer, int size, string file) => 0;
        public static int GetPrivateProfileString(string section, string key, string fallback, StringBuilder buffer, int size, string file) => 0;
        public static int GetPrivateProfileSection(string section, string buffer, int size, string file) => 0;
    }
}
