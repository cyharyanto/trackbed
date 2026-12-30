// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Replaces Orts.Common/ApplicationInfo.cs, which asks Windows about the running program.

namespace ORTS.Common
{
    public static class ApplicationInfo
    {
        public static string ProcessFile => @"C:\trackbed\trackbed.exe";
        public static string ProcessDirectory => @"C:\trackbed";
        public static string ProductName => "Trackbed";
        public static string ApplicationName => "Trackbed";
    }
}
