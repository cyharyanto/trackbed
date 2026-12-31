// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// The types of Microsoft.Xna.Framework that the Open Rails simulation names, and only the members it uses. Written for Trackbed from
// the documented conventions and standard mathematics: right-handed axes with forward along -Z, row vectors multiplied from the left,
// and angles in radians. Nothing here draws. The front end does that.

using System;

namespace Microsoft.Xna.Framework
{
    public static class MathHelper
    {
        public const float Pi = (float)Math.PI, TwoPi = (float)(Math.PI * 2), PiOver2 = (float)(Math.PI / 2), PiOver4 = (float)(Math.PI / 4), E = (float)Math.E;

        public static float Clamp(float value, float min, float max) => value > max ? max : value < min ? min : value;
        public static int Clamp(int value, int min, int max) => value > max ? max : value < min ? min : value;
        public static float Lerp(float from, float to, float amount) => from + (to - from) * amount;
        public static float Max(float a, float b) => a > b ? a : b;
        public static float Min(float a, float b) => a < b ? a : b;
        public static float ToDegrees(float radians) => (float)(radians * (180 / Math.PI));
        public static float ToRadians(float degrees) => (float)(degrees * (Math.PI / 180));

        /// <summary>The same direction as an angle above -Pi, and at most Pi.</summary>
        public static float WrapAngle(float angle)
        {
            if (angle > -Pi && angle <= Pi)
            {
                return angle;
            }

            var turned = angle % TwoPi;
            return turned <= -Pi ? turned + TwoPi : turned > Pi ? turned - TwoPi : turned;
        }
    }

    public struct Point : IEquatable<Point>
    {
        public int X, Y;
        public Point(int x, int y) { X = x; Y = y; }
        public bool Equals(Point other) => X == other.X && Y == other.Y;
        public override bool Equals(object other) => other is Point point && Equals(point);
        public override int GetHashCode() => HashCode.Combine(X, Y);
        public override string ToString() => $"{{X:{X} Y:{Y}}}";
        public static bool operator ==(Point a, Point b) => a.Equals(b);
        public static bool operator !=(Point a, Point b) => !a.Equals(b);
    }

    public struct Rectangle : IEquatable<Rectangle>
    {
        public int X, Y, Width, Height;
        public Rectangle(int x, int y, int width, int height) { X = x; Y = y; Width = width; Height = height; }
        public int Left => X;
        public int Top => Y;
        public int Right => X + Width;
        public int Bottom => Y + Height;
        /// <summary>Moves each side outwards.</summary>
        public void Inflate(int horizontal, int vertical) { X -= horizontal; Y -= vertical; Width += 2 * horizontal; Height += 2 * vertical; }
        public bool Equals(Rectangle other) => X == other.X && Y == other.Y && Width == other.Width && Height == other.Height;
        public override bool Equals(object other) => other is Rectangle rectangle && Equals(rectangle);
        public override int GetHashCode() => HashCode.Combine(X, Y, Width, Height);
        public override string ToString() => $"{{X:{X} Y:{Y} Width:{Width} Height:{Height}}}";
        public static bool operator ==(Rectangle a, Rectangle b) => a.Equals(b);
        public static bool operator !=(Rectangle a, Rectangle b) => !a.Equals(b);
    }

    /// <summary>A colour of four bytes. In the packed number red is lowest and alpha highest.</summary>
    public struct Color : IEquatable<Color>
    {
        public byte R { get; set; }
        public byte G { get; set; }
        public byte B { get; set; }
        public byte A { get; set; }

        public Color(int r, int g, int b) : this(r, g, b, 255) { }
        public Color(int r, int g, int b, int a) { R = Byte(r); G = Byte(g); B = Byte(b); A = Byte(a); }
        static byte Byte(int value) => (byte)Math.Clamp(value, 0, 255);

        public uint PackedValue
        {
            get => R | (uint)G << 8 | (uint)B << 16 | (uint)A << 24;
            set { R = (byte)value; G = (byte)(value >> 8); B = (byte)(value >> 16); A = (byte)(value >> 24); }
        }

        // The named colours of the web.
        public static Color Transparent => new Color(0, 0, 0, 0);
        public static Color Black => new Color(0, 0, 0);
        public static Color DarkBlue => new Color(0, 0, 139);
        public static Color DarkGoldenrod => new Color(184, 134, 11);
        public static Color DarkGreen => new Color(0, 100, 0);
        public static Color DarkRed => new Color(139, 0, 0);
        public static Color Gray => new Color(128, 128, 128);
        public static Color Green => new Color(0, 128, 0);
        public static Color LightGreen => new Color(144, 238, 144);
        public static Color LightSlateGray => new Color(119, 136, 153);
        public static Color Orange => new Color(255, 165, 0);
        public static Color White => new Color(255, 255, 255);
        public static Color WhiteSmoke => new Color(245, 245, 245);

        public bool Equals(Color other) => PackedValue == other.PackedValue;
        public override bool Equals(object other) => other is Color color && Equals(color);
        public override int GetHashCode() => PackedValue.GetHashCode();
        public override string ToString() => $"{{R:{R} G:{G} B:{B} A:{A}}}";
        public static bool operator ==(Color a, Color b) => a.Equals(b);
        public static bool operator !=(Color a, Color b) => !a.Equals(b);
    }

    public struct Vector2 : IEquatable<Vector2>
    {
        public float X, Y;
        public Vector2(float x, float y) { X = x; Y = y; }

        public float Length() => MathF.Sqrt(X * X + Y * Y);
        public void Normalize() => this *= 1 / Length();
        public static float Distance(Vector2 a, Vector2 b) => (a - b).Length();
        public static void Distance(ref Vector2 a, ref Vector2 b, out float distance) => distance = Distance(a, b);
        public static Vector2 Multiply(Vector2 v, float by) => v * by;

        public static Vector2 operator +(Vector2 a, Vector2 b) => new Vector2(a.X + b.X, a.Y + b.Y);
        public static Vector2 operator -(Vector2 a, Vector2 b) => new Vector2(a.X - b.X, a.Y - b.Y);
        public static Vector2 operator *(Vector2 v, float by) => new Vector2(v.X * by, v.Y * by);
        public static Vector2 operator *(float by, Vector2 v) => v * by;
        public static bool operator ==(Vector2 a, Vector2 b) => a.X == b.X && a.Y == b.Y;
        public static bool operator !=(Vector2 a, Vector2 b) => !(a == b);
        public bool Equals(Vector2 other) => this == other;
        public override bool Equals(object other) => other is Vector2 v && this == v;
        public override int GetHashCode() => HashCode.Combine(X, Y);
        public override string ToString() => $"{{X:{X} Y:{Y}}}";
    }

    public struct Vector3 : IEquatable<Vector3>
    {
        public float X, Y, Z;
        public Vector3(float x, float y, float z) { X = x; Y = y; Z = z; }

        public static Vector3 Zero => default;
        public static Vector3 UnitZ => new Vector3(0, 0, 1);
        public static Vector3 Up => new Vector3(0, 1, 0);
        public static Vector3 Right => new Vector3(1, 0, 0);
        public static Vector3 Left => new Vector3(-1, 0, 0);

        public float Length() => MathF.Sqrt(X * X + Y * Y + Z * Z);
        public void Normalize() => this *= 1 / Length();
        public static Vector3 Normalize(Vector3 v) { v.Normalize(); return v; }
        public static Vector3 Cross(Vector3 a, Vector3 b) => new Vector3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X);

        /// <summary>Moves a place: the row (x, y, z, 1) times the matrix.</summary>
        public static Vector3 Transform(Vector3 v, Matrix m) => new Vector3(
            v.X * m.M11 + v.Y * m.M21 + v.Z * m.M31 + m.M41,
            v.X * m.M12 + v.Y * m.M22 + v.Z * m.M32 + m.M42,
            v.X * m.M13 + v.Y * m.M23 + v.Z * m.M33 + m.M43);
        public static void Transform(ref Vector3 v, ref Matrix m, out Vector3 moved) => moved = Transform(v, m);

        public static Vector3 operator +(Vector3 a, Vector3 b) => new Vector3(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
        public static Vector3 operator -(Vector3 a, Vector3 b) => new Vector3(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
        public static Vector3 operator -(Vector3 v) => new Vector3(-v.X, -v.Y, -v.Z);
        public static Vector3 operator *(Vector3 v, float by) => new Vector3(v.X * by, v.Y * by, v.Z * by);
        public static Vector3 operator *(float by, Vector3 v) => v * by;
        public static Vector3 operator /(Vector3 v, float by) => v * (1 / by);
        public static bool operator ==(Vector3 a, Vector3 b) => a.X == b.X && a.Y == b.Y && a.Z == b.Z;
        public static bool operator !=(Vector3 a, Vector3 b) => !(a == b);
        public bool Equals(Vector3 other) => this == other;
        public override bool Equals(object other) => other is Vector3 v && this == v;
        public override int GetHashCode() => HashCode.Combine(X, Y, Z);
        public override string ToString() => $"{{X:{X} Y:{Y} Z:{Z}}}";
    }

    public struct Vector4 : IEquatable<Vector4>
    {
        public float X, Y, Z, W;
        public Vector4(float x, float y, float z, float w) { X = x; Y = y; Z = z; W = w; }
        public Vector4(float all) : this(all, all, all, all) { }
        public static bool operator ==(Vector4 a, Vector4 b) => a.X == b.X && a.Y == b.Y && a.Z == b.Z && a.W == b.W;
        public static bool operator !=(Vector4 a, Vector4 b) => !(a == b);
        public bool Equals(Vector4 other) => this == other;
        public override bool Equals(object other) => other is Vector4 v && this == v;
        public override int GetHashCode() => HashCode.Combine(X, Y, Z, W);
        public override string ToString() => $"{{X:{X} Y:{Y} Z:{Z} W:{W}}}";
    }

    /// <summary>A rotation: (X, Y, Z) is the axis times the sine of half the angle, W the cosine of half the angle.</summary>
    public struct Quaternion : IEquatable<Quaternion>
    {
        public float X, Y, Z, W;
        public Quaternion(float x, float y, float z, float w) { X = x; Y = y; Z = z; W = w; }

        /// <summary>
        /// The diagonal of a rotation holds 4x² - 1, 4y² - 1, 4z² - 1 and 4w² - 1 in its sums. The largest of the four parts is taken
        /// from there, and the others from the pairs of elements across the diagonal, so that nothing is divided by a small number.
        /// </summary>
        public static Quaternion CreateFromRotationMatrix(Matrix m)
        {
            float sum = m.M11 + m.M22 + m.M33, root, part;
            if (sum > 0)
            {
                root = MathF.Sqrt(sum + 1);
                part = 0.5f / root;
                return new Quaternion((m.M23 - m.M32) * part, (m.M31 - m.M13) * part, (m.M12 - m.M21) * part, root * 0.5f);
            }
            if (m.M11 >= m.M22 && m.M11 >= m.M33)
            {
                root = MathF.Sqrt(1 + m.M11 - m.M22 - m.M33);
                part = 0.5f / root;
                return new Quaternion(root * 0.5f, (m.M12 + m.M21) * part, (m.M13 + m.M31) * part, (m.M23 - m.M32) * part);
            }
            if (m.M22 > m.M33)
            {
                root = MathF.Sqrt(1 + m.M22 - m.M11 - m.M33);
                part = 0.5f / root;
                return new Quaternion((m.M12 + m.M21) * part, root * 0.5f, (m.M23 + m.M32) * part, (m.M31 - m.M13) * part);
            }
            root = MathF.Sqrt(1 + m.M33 - m.M11 - m.M22);
            part = 0.5f / root;
            return new Quaternion((m.M13 + m.M31) * part, (m.M23 + m.M32) * part, root * 0.5f, (m.M12 - m.M21) * part);
        }

        public static bool operator ==(Quaternion a, Quaternion b) => a.X == b.X && a.Y == b.Y && a.Z == b.Z && a.W == b.W;
        public static bool operator !=(Quaternion a, Quaternion b) => !(a == b);
        public bool Equals(Quaternion other) => this == other;
        public override bool Equals(object other) => other is Quaternion q && this == q;
        public override int GetHashCode() => HashCode.Combine(X, Y, Z, W);
        public override string ToString() => $"{{X:{X} Y:{Y} Z:{Z} W:{W}}}";
    }

    /// <summary>Four rows: where right, up and backward point, and the place.</summary>
    public struct Matrix : IEquatable<Matrix>
    {
        public float M11, M12, M13, M14, M21, M22, M23, M24, M31, M32, M33, M34, M41, M42, M43, M44;

        public Matrix(float m11, float m12, float m13, float m14, float m21, float m22, float m23, float m24,
            float m31, float m32, float m33, float m34, float m41, float m42, float m43, float m44)
        {
            M11 = m11;
            M12 = m12;
            M13 = m13;
            M14 = m14;
            M21 = m21;
            M22 = m22;
            M23 = m23;
            M24 = m24;
            M31 = m31;
            M32 = m32;
            M33 = m33;
            M34 = m34;
            M41 = m41;
            M42 = m42;
            M43 = m43;
            M44 = m44;
        }

        public static Matrix Identity => new Matrix(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

        public Vector3 Right { get => new Vector3(M11, M12, M13); set { M11 = value.X; M12 = value.Y; M13 = value.Z; } }
        public Vector3 Left { get => -Right; set => Right = -value; }
        public Vector3 Up { get => new Vector3(M21, M22, M23); set { M21 = value.X; M22 = value.Y; M23 = value.Z; } }
        public Vector3 Backward { get => new Vector3(M31, M32, M33); set { M31 = value.X; M32 = value.Y; M33 = value.Z; } }
        public Vector3 Forward { get => -Backward; set => Backward = -value; }
        public Vector3 Translation { get => new Vector3(M41, M42, M43); set { M41 = value.X; M42 = value.Y; M43 = value.Z; } }

        public static Matrix CreateTranslation(float x, float y, float z) => new Matrix(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1);
        public static Matrix CreateTranslation(Vector3 to) => CreateTranslation(to.X, to.Y, to.Z);

        public static Matrix CreateRotationY(float angle)
        {
            float s = (float)Math.Sin(angle), c = (float)Math.Cos(angle);
            return new Matrix(c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1);
        }

        public static Matrix CreateRotationZ(float angle)
        {
            float s = (float)Math.Sin(angle), c = (float)Math.Cos(angle);
            return new Matrix(c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        }

        /// <summary>Rolls about Z, then pitches about X, then yaws about Y. The three half-angle rotations are multiplied as quaternions.</summary>
        public static Matrix CreateFromYawPitchRoll(float yaw, float pitch, float roll)
        {
            float hy = yaw * 0.5f, hp = pitch * 0.5f, hr = roll * 0.5f;
            float sy = (float)Math.Sin(hy), cy = (float)Math.Cos(hy), sp = (float)Math.Sin(hp), cp = (float)Math.Cos(hp), sr = (float)Math.Sin(hr), cr = (float)Math.Cos(hr);
            return CreateFromQuaternion(new Quaternion(
                cy * sp * cr + sy * cp * sr,
                sy * cp * cr - cy * sp * sr,
                cy * cp * sr - sy * sp * cr,
                cy * cp * cr + sy * sp * sr));
        }

        /// <summary>Each row is where the rotation takes that axis.</summary>
        public static Matrix CreateFromQuaternion(Quaternion q)
        {
            float xx = q.X * q.X, yy = q.Y * q.Y, zz = q.Z * q.Z, xy = q.X * q.Y, xz = q.X * q.Z, yz = q.Y * q.Z, xw = q.X * q.W, yw = q.Y * q.W, zw = q.Z * q.W;
            return new Matrix(
                1 - 2 * (yy + zz), 2 * (xy + zw), 2 * (xz - yw), 0,
                2 * (xy - zw), 1 - 2 * (xx + zz), 2 * (yz + xw), 0,
                2 * (xz + yw), 2 * (yz - xw), 1 - 2 * (xx + yy), 0,
                0, 0, 0, 1);
        }

        /// <summary>
        /// The cofactors, turned over the diagonal, divided by the determinant. Every expansion runs along the first row that is left,
        /// over the 2 x 2 minors of the last two: a for rows 3 and 4, b for rows 2 and 4, c for rows 2 and 3. Products of large
        /// places nearly cancel here, so all steps are in double precision and only the result is rounded.
        /// </summary>
        public static Matrix Invert(Matrix m)
        {
            double m11 = m.M11, m12 = m.M12, m13 = m.M13, m14 = m.M14,
                m21 = m.M21, m22 = m.M22, m23 = m.M23, m24 = m.M24,
                m31 = m.M31, m32 = m.M32, m33 = m.M33, m34 = m.M34,
                m41 = m.M41, m42 = m.M42, m43 = m.M43, m44 = m.M44;
            double a12 = m31 * m42 - m32 * m41, a13 = m31 * m43 - m33 * m41, a14 = m31 * m44 - m34 * m41, a23 = m32 * m43 - m33 * m42, a24 = m32 * m44 - m34 * m42, a34 = m33 * m44 - m34 * m43,
                b12 = m21 * m42 - m22 * m41, b13 = m21 * m43 - m23 * m41, b14 = m21 * m44 - m24 * m41, b23 = m22 * m43 - m23 * m42, b24 = m22 * m44 - m24 * m42, b34 = m23 * m44 - m24 * m43,
                c12 = m21 * m32 - m22 * m31, c13 = m21 * m33 - m23 * m31, c14 = m21 * m34 - m24 * m31, c23 = m22 * m33 - m23 * m32, c24 = m22 * m34 - m24 * m32, c34 = m23 * m34 - m24 * m33;
            double r1 = m22 * a34 - m23 * a24 + m24 * a23, r2 = -(m21 * a34 - m23 * a14 + m24 * a13), r3 = m21 * a24 - m22 * a14 + m24 * a12, r4 = -(m21 * a23 - m22 * a13 + m23 * a12);
            var d = 1 / (m11 * r1 + m12 * r2 + m13 * r3 + m14 * r4);
            return new Matrix(
                (float)(r1 * d), (float)(-(m12 * a34 - m13 * a24 + m14 * a23) * d), (float)((m12 * b34 - m13 * b24 + m14 * b23) * d), (float)(-(m12 * c34 - m13 * c24 + m14 * c23) * d),
                (float)(r2 * d), (float)((m11 * a34 - m13 * a14 + m14 * a13) * d), (float)(-(m11 * b34 - m13 * b14 + m14 * b13) * d), (float)((m11 * c34 - m13 * c14 + m14 * c13) * d),
                (float)(r3 * d), (float)(-(m11 * a24 - m12 * a14 + m14 * a12) * d), (float)((m11 * b24 - m12 * b14 + m14 * b12) * d), (float)(-(m11 * c24 - m12 * c14 + m14 * c12) * d),
                (float)(r4 * d), (float)((m11 * a23 - m12 * a13 + m13 * a12) * d), (float)(-(m11 * b23 - m12 * b13 + m13 * b12) * d), (float)((m11 * c23 - m12 * c13 + m13 * c12) * d));
        }

        public static Matrix Multiply(Matrix a, Matrix b) => a * b;

        /// <summary>First a, then b.</summary>
        public static Matrix operator *(Matrix a, Matrix b) => new Matrix(
            a.M11 * b.M11 + a.M12 * b.M21 + a.M13 * b.M31 + a.M14 * b.M41, a.M11 * b.M12 + a.M12 * b.M22 + a.M13 * b.M32 + a.M14 * b.M42,
            a.M11 * b.M13 + a.M12 * b.M23 + a.M13 * b.M33 + a.M14 * b.M43, a.M11 * b.M14 + a.M12 * b.M24 + a.M13 * b.M34 + a.M14 * b.M44,
            a.M21 * b.M11 + a.M22 * b.M21 + a.M23 * b.M31 + a.M24 * b.M41, a.M21 * b.M12 + a.M22 * b.M22 + a.M23 * b.M32 + a.M24 * b.M42,
            a.M21 * b.M13 + a.M22 * b.M23 + a.M23 * b.M33 + a.M24 * b.M43, a.M21 * b.M14 + a.M22 * b.M24 + a.M23 * b.M34 + a.M24 * b.M44,
            a.M31 * b.M11 + a.M32 * b.M21 + a.M33 * b.M31 + a.M34 * b.M41, a.M31 * b.M12 + a.M32 * b.M22 + a.M33 * b.M32 + a.M34 * b.M42,
            a.M31 * b.M13 + a.M32 * b.M23 + a.M33 * b.M33 + a.M34 * b.M43, a.M31 * b.M14 + a.M32 * b.M24 + a.M33 * b.M34 + a.M34 * b.M44,
            a.M41 * b.M11 + a.M42 * b.M21 + a.M43 * b.M31 + a.M44 * b.M41, a.M41 * b.M12 + a.M42 * b.M22 + a.M43 * b.M32 + a.M44 * b.M42,
            a.M41 * b.M13 + a.M42 * b.M23 + a.M43 * b.M33 + a.M44 * b.M43, a.M41 * b.M14 + a.M42 * b.M24 + a.M43 * b.M34 + a.M44 * b.M44);

        public static bool operator ==(Matrix a, Matrix b) => a.M11 == b.M11 && a.M12 == b.M12 && a.M13 == b.M13 && a.M14 == b.M14
            && a.M21 == b.M21 && a.M22 == b.M22 && a.M23 == b.M23 && a.M24 == b.M24 && a.M31 == b.M31 && a.M32 == b.M32 && a.M33 == b.M33 && a.M34 == b.M34
            && a.M41 == b.M41 && a.M42 == b.M42 && a.M43 == b.M43 && a.M44 == b.M44;
        public static bool operator !=(Matrix a, Matrix b) => !(a == b);
        public bool Equals(Matrix other) => this == other;
        public override bool Equals(object other) => other is Matrix m && this == m;
        public override int GetHashCode() => HashCode.Combine(Right, Up, Backward, Translation, M14, M24, M34, M44);
        public override string ToString() => $"{{{Right} {Up} {Backward} {Translation}}}";
    }
}

namespace Microsoft.Xna.Framework.Graphics
{
    public enum SurfaceFormat { Color, Bgr565, Bgra5551, Bgra4444, Dxt1, Dxt3, Dxt5 }

    /// <summary>The headless engine has no graphics card. Pictures are read by the front end.</summary>
    public class GraphicsDevice { GraphicsDevice() { } }

    public abstract class GraphicsResource { public object Tag { get; set; } }

    public class Texture2D : GraphicsResource
    {
        public Texture2D(GraphicsDevice device, int width, int height, bool mipmap, SurfaceFormat format) => throw new NotSupportedException("The headless engine makes no textures.");
        public void SetData<T>(int level, Rectangle? area, T[] data, int start, int count) where T : struct => throw new NotSupportedException("The headless engine makes no textures.");
    }
}

namespace Microsoft.Xna.Framework.Input
{
    /// <summary>The virtual key codes of Windows.</summary>
    public enum Keys
    {
        None = 0, Back = 8, Tab = 9, Enter = 13, Pause = 19, CapsLock = 20, Escape = 27, Space = 32, PageUp = 33, PageDown = 34, End = 35, Home = 36,
        Left = 37, Up = 38, Right = 39, Down = 40, Select = 41, Print = 42, Execute = 43, PrintScreen = 44, Insert = 45, Delete = 46, Help = 47,
        D0 = 48, D1, D2, D3, D4, D5, D6, D7, D8, D9,
        A = 65, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z,
        LeftWindows = 91, RightWindows = 92, Apps = 93, Sleep = 95,
        NumPad0 = 96, NumPad1, NumPad2, NumPad3, NumPad4, NumPad5, NumPad6, NumPad7, NumPad8, NumPad9,
        Multiply = 106, Add = 107, Separator = 108, Subtract = 109, Decimal = 110, Divide = 111,
        F1 = 112, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12, F13, F14, F15, F16, F17, F18, F19, F20, F21, F22, F23, F24,
        NumLock = 144, Scroll = 145, LeftShift = 160, RightShift = 161, LeftControl = 162, RightControl = 163, LeftAlt = 164, RightAlt = 165,
        OemSemicolon = 186, OemPlus = 187, OemComma = 188, OemMinus = 189, OemPeriod = 190, OemQuestion = 191, OemTilde = 192,
        OemOpenBrackets = 219, OemPipe = 220, OemCloseBrackets = 221, OemQuotes = 222, Oem8 = 223, OemBackslash = 226,
    }

    /// <summary>No key is ever down here. The front end reads the keyboard and sends commands.</summary>
    public struct KeyboardState { public bool IsKeyDown(Keys key) => false; }
}
