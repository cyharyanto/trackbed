// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Open Rails reads content through System.IO with Windows paths. The browser has no such file system,
// so Aliases.cs points File, Directory, Path, StreamReader and FileStream at the types below. Paths are matched without
// regard to case, as on Windows, and content is read only when Open Rails asks for it.
//
// Pattern: Proxy, in VirtualFiles. It has the name of every file from the start, and fetches the bytes when one is opened.

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using SystemIO = System.IO;

namespace Trackbed.Platform
{
    public static class VirtualFiles
    {
        internal sealed record Entry(string Name, Func<byte[]> Read);

        // Keyed by the normalised path: lower case, backslashes, no trailing separator.
        internal static readonly Dictionary<string, Entry> Files = new();
        internal static readonly Dictionary<string, string> Folders = new();

        /// <summary>Paths Open Rails asked for that do not exist.</summary>
        public static readonly HashSet<string> Missing = new();

        public static void Add(string path, Func<byte[]> read)
        {
            var name = path.Replace('/', '\\');
            Files[Normalise(name)] = new Entry(name, read);
            for (var cut = name.LastIndexOf('\\'); cut > 0; cut = name.LastIndexOf('\\'))
            {
                name = name[..cut];
                if (!Folders.TryAdd(Normalise(name), name))
                {
                    break;
                }
            }
        }

        internal static string Normalise(string path)
        {
            var parts = new List<string>();
            foreach (var part in path.Replace('/', '\\').Split('\\'))
            {
                if (part.Length == 0 || part == ".")
                {
                    continue;
                }

                if (part == ".." && parts.Count > 0)
                {
                    parts.RemoveAt(parts.Count - 1);
                }
                else
                {
                    parts.Add(part);
                }
            }
            return string.Join('\\', parts).ToLowerInvariant();
        }

        internal static SystemIO.Stream Open(string path) => new SystemIO.MemoryStream(Read(path), false);

        internal static byte[] Read(string path)
        {
            var key = Normalise(path);
            if (!Files.TryGetValue(key, out var entry))
            {
                Missing.Add(key);
                throw new SystemIO.FileNotFoundException(path, path);
            }
            return entry.Read();
        }

        internal static bool Matches(string name, string pattern) =>
            pattern is "*" or "*.*" || Regex.IsMatch(name,
                "^" + Regex.Escape(pattern).Replace("\\*", ".*").Replace("\\?", ".") + "$", RegexOptions.IgnoreCase);
    }

    public static class VirtualFile
    {
        public static bool Exists(string path) => !string.IsNullOrEmpty(path) && VirtualFiles.Files.ContainsKey(VirtualFiles.Normalise(path));
        public static SystemIO.Stream OpenRead(string path) => VirtualFiles.Open(path);
        public static SystemIO.StreamReader OpenText(string path) => new(VirtualFiles.Open(path), true);
        public static string ReadAllText(string path)
        {
            using var reader = OpenText(path);
            return reader.ReadToEnd();
        }
        public static DateTime GetLastWriteTime(string path) => DateTime.UnixEpoch;

        // Content is read-only.
        public static SystemIO.Stream OpenWrite(string path) => throw new PlatformNotSupportedException(path);
        public static SystemIO.StreamWriter AppendText(string path) => throw new PlatformNotSupportedException(path);
        public static void AppendAllText(string path, string text) { }
        public static void Delete(string path) { }
    }

    public static class VirtualFolder
    {
        public static bool Exists(string path) => !string.IsNullOrEmpty(path) && VirtualFiles.Folders.ContainsKey(VirtualFiles.Normalise(path));
        public static SystemIO.DirectoryInfo CreateDirectory(string path) => null;
        public static void Delete(string path, bool recursive = false) { }

        public static string[] GetFiles(string path, string pattern = "*") => GetFiles(path, pattern, SystemIO.SearchOption.TopDirectoryOnly);

        public static string[] GetFiles(string path, string pattern, SystemIO.SearchOption option)
        {
            var prefix = VirtualFiles.Normalise(path) + "\\";
            return VirtualFiles.Files
                .Where(file => file.Key.StartsWith(prefix, StringComparison.Ordinal)
                    && (option == SystemIO.SearchOption.AllDirectories || file.Key.IndexOf('\\', prefix.Length) < 0)
                    && VirtualFiles.Matches(file.Key[(file.Key.LastIndexOf('\\') + 1)..], pattern))
                .OrderBy(file => file.Key, StringComparer.Ordinal)
                .Select(file => file.Value.Name)
                .ToArray();
        }

        public static string[] GetDirectories(string path)
        {
            var prefix = VirtualFiles.Normalise(path) + "\\";
            return VirtualFiles.Folders
                .Where(folder => folder.Key.StartsWith(prefix, StringComparison.Ordinal) && folder.Key.IndexOf('\\', prefix.Length) < 0)
                .OrderBy(folder => folder.Key, StringComparer.Ordinal)
                .Select(folder => folder.Value)
                .ToArray();
        }
    }

    /// <summary>System.IO.Path with Windows rules on every platform.</summary>
    public static class WindowsPath
    {
        public static readonly char PathSeparator = ';';
        public static readonly char DirectorySeparatorChar = '\\';

        static int LastSeparator(string path) => path.LastIndexOfAny(new[] { '\\', '/' });

        public static string Combine(params string[] parts)
        {
            var result = "";
            foreach (var part in parts)
            {
                if (string.IsNullOrEmpty(part))
                {
                    continue;
                }

                if (result.Length == 0 || IsPathRooted(part))
                {
                    result = part;
                }
                else
                {
                    result += (result[^1] is '\\' or '/' ? "" : "\\") + part;
                }
            }
            return result;
        }

        public static bool IsPathRooted(string path) =>
            !string.IsNullOrEmpty(path) && (path[0] is '\\' or '/' || (path.Length > 1 && path[1] == ':'));

        public static string GetDirectoryName(string path)
        {
            if (string.IsNullOrEmpty(path))
            {
                return null;
            }

            var cut = LastSeparator(path);
            return cut < 0 ? "" : cut == 0 ? null : path[..cut].TrimEnd('\\', '/');
        }

        public static string GetFileName(string path) => path?[(LastSeparator(path) + 1)..];

        public static string GetExtension(string path)
        {
            if (path == null)
            {
                return null;
            }

            var name = GetFileName(path);
            var dot = name.LastIndexOf('.');
            return dot < 0 || dot == name.Length - 1 ? "" : name[dot..];
        }

        public static string GetFileNameWithoutExtension(string path)
        {
            if (path == null)
            {
                return null;
            }

            var name = GetFileName(path);
            var dot = name.LastIndexOf('.');
            return dot < 0 ? name : name[..dot];
        }

        public static string ChangeExtension(string path, string extension)
        {
            if (path == null)
            {
                return null;
            }

            var dot = path.LastIndexOf('.');
            var stem = dot > LastSeparator(path) ? path[..dot] : path;
            return extension == null ? stem : stem + (extension.StartsWith('.') ? extension : "." + extension);
        }

        public static string GetTempFileName() => "\\tmp\\trackbed";
    }

    public class VirtualStreamReader : SystemIO.StreamReader
    {
        public VirtualStreamReader(string path, bool detectEncoding = true) : base(VirtualFiles.Open(path), detectEncoding) { }
        public VirtualStreamReader(SystemIO.Stream stream, Encoding encoding) : base(stream, encoding) { }
        public VirtualStreamReader(SystemIO.Stream stream, bool detectEncoding = true) : base(stream, detectEncoding) { }
    }

    public class VirtualFileStream : SystemIO.MemoryStream
    {
        public VirtualFileStream(string path, SystemIO.FileMode mode, SystemIO.FileAccess access = SystemIO.FileAccess.Read)
            : base(mode == SystemIO.FileMode.Open ? VirtualFiles.Read(path) : throw new PlatformNotSupportedException(path), false) { }
    }
}
