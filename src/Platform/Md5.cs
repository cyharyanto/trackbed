// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// MD5 as RFC 1321 describes it. .NET leaves it out in a browser, and Open Rails names its cache files by it when it opens a timetable.
// It protects nothing here.

using System;
using System.Buffers.Binary;
using System.Linq;
using System.Numerics;
using System.Security.Cryptography;

namespace Trackbed.Platform
{
    public sealed class Md5 : MD5
    {
        const int BlockSize = 64;
        const int LengthSize = 8;

        // RFC 1321, 3.4: how far each step turns the bits, and the whole part of 2^32 times the sine of each step's number.
        static readonly int[][] Turns = { new[] { 7, 12, 17, 22 }, new[] { 5, 9, 14, 20 }, new[] { 4, 11, 16, 23 }, new[] { 6, 10, 15, 21 } };
        static readonly uint[] Sines = Enumerable.Range(1, BlockSize).Select(step => (uint)(Math.Abs(Math.Sin(step)) * 4294967296.0)).ToArray();

        readonly byte[] block = new byte[BlockSize];
        readonly uint[] state = new uint[4];
        long length;

        public Md5() => Initialize();

        public override void Initialize()
        {
            (state[0], state[1], state[2], state[3]) = (0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476);
            length = 0;
        }

        protected override void HashCore(byte[] array, int start, int size)
        {
            for (var i = start; i < start + size; i++)
            {
                Add(array[i]);
            }
        }

        protected override byte[] HashFinal()
        {
            var bits = length * 8;
            Add(0x80);
            while (length % BlockSize != BlockSize - LengthSize)
            {
                Add(0);
            }

            var end = new byte[LengthSize];
            BinaryPrimitives.WriteInt64LittleEndian(end, bits);
            foreach (var value in end)
            {
                Add(value);
            }

            var hash = new byte[16];
            for (var i = 0; i < state.Length; i++)
            {
                BinaryPrimitives.WriteUInt32LittleEndian(hash.AsSpan(i * 4), state[i]);
            }

            return hash;
        }

        void Add(byte value)
        {
            block[length++ % BlockSize] = value;
            if (length % BlockSize == 0)
            {
                Mix();
            }
        }

        void Mix()
        {
            var (a, b, c, d) = (state[0], state[1], state[2], state[3]);
            for (var step = 0; step < BlockSize; step++)
            {
                var (mixed, word) = (step / 16) switch
                {
                    0 => ((b & c) | (~b & d), step),
                    1 => ((d & b) | (~d & c), (5 * step + 1) % 16),
                    2 => (b ^ c ^ d, (3 * step + 5) % 16),
                    _ => (c ^ (b | ~d), 7 * step % 16),
                };
                var sum = a + mixed + Sines[step] + BinaryPrimitives.ReadUInt32LittleEndian(block.AsSpan(word * 4));
                (a, d, c, b) = (d, c, b, b + BitOperations.RotateLeft(sum, Turns[step / 16][step % 4]));
            }
            (state[0], state[1], state[2], state[3]) = (state[0] + a, state[1] + b, state[2] + c, state[3] + d);
        }
    }
}
