// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Stand-ins that let Open Rails compile where Windows graphics and Git libraries are absent.
// They cover drawing textures for container labels and downloading content, neither of which the engine does.

using System;

namespace System.Drawing
{
    public enum GraphicsUnit { Pixel }
    public class FontFamily { }
    public class Font
    {
        public Font(FontFamily family, float size, GraphicsUnit unit) { }
        public FontFamily FontFamily => null;
        public int Height => 0;
    }
    public static class SystemFonts { public static Font MessageBoxFont => throw new PlatformNotSupportedException(); }
    public class Brush { }
    public class SolidBrush : Brush { public SolidBrush(Color color) { } }
    public static class Brushes { public static Brush Black => null; }
    public class Pen { }
    public static class Pens { public static Pen Black => null; }
    public class Bitmap
    {
        public Bitmap(int width, int height) { }
        public void Save(string file, Imaging.ImageFormat format) { }
    }
    public class Graphics : IDisposable
    {
        public static Graphics FromImage(Bitmap bitmap) => null;
        public void Dispose() { }
        public void FillRectangle(Brush brush, int x, int y, int width, int height) { }
        public void DrawRectangle(Pen pen, int x, int y, int width, int height) { }
        public void DrawString(string text, Font font, Brush brush, float x, float y) { }
        public SizeF MeasureString(string text, Font font) => default;
    }
}

namespace System.Drawing.Imaging
{
    public class ImageFormat { public static ImageFormat Png => null; }
}

namespace SharpDX { class Unused { } }
namespace SharpDX.Direct3D9 { class Unused { } }

namespace LibGit2Sharp
{
    static class Repository
    {
        public static string Clone(string url, string folder) => throw new PlatformNotSupportedException();
    }
}

namespace Microsoft.CodeAnalysis.VisualBasic.Syntax { class Unused { } }
