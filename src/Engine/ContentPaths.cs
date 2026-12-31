// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Where the content lies for Open Rails, and how a path looks from outside. Open Rails wants whole Windows paths, as on a desktop. The page and the tools
// know only paths that begin in the content folder, such as ROUTES\name.

using Orts.Simulation.RollingStocks;

namespace Trackbed.Engine
{
    public static class ContentPaths
    {
        /// <summary>The folder that all content seems to lie in. It is in memory only: see VirtualFiles.</summary>
        public const string Folder = @"C:\content";

        /// <summary>The path for Open Rails, of a path within the content folder.</summary>
        public static string Whole(string path) => Folder + "\\" + path;

        /// <summary>The path within the content folder. One that lies elsewhere stays as it is.</summary>
        public static string Within(string path) => path.StartsWith(Folder) ? path[(Folder.Length + 1)..] : path;

        /// <summary>The folder of a vehicle's file, within the content folder. Every vehicle lies there, so this does not look first.</summary>
        internal static string FolderOf(MSTSWagon vehicle)
        {
            var path = vehicle.WagFilePath;
            return path[(Folder.Length + 1)..path.LastIndexOf('\\')];
        }

        /// <summary>The name of a file without its folder, up to the first dot.</summary>
        public static string StemOf(string path) => path[(path.LastIndexOf('\\') + 1)..].Split('.')[0];
    }
}
