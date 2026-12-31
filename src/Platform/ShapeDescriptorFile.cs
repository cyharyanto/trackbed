// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Stands in for the Open Rails file of the same name, which looks for its file on the real disk by the full name of
// System.IO.File, and so finds nothing here. It reads the same words and gives the same answers.

using System.Collections.Generic;
using Orts.Parsers.Msts;

namespace Orts.Formats.Msts
{
    public class ShapeDescriptorFile
    {
        public static Dictionary<string, SDShape> Cache = new();
        public SDShape shape;

        /// <summary>For shapes with no descriptor.</summary>
        public ShapeDescriptorFile() => shape = new SDShape();

        /// <summary>shape is null when there is no such file.</summary>
        public ShapeDescriptorFile(string filename)
        {
            var key = filename.ToLowerInvariant();
            if (Cache.TryGetValue(key, out shape) || !File.Exists(filename))
            {
                return;
            }

            using var words = new STFReader(filename, false);
            words.ParseFile(new[] { new STFReader.TokenProcessor("shape", () => shape = new SDShape(words)) });
            if (shape == null)
            {
                throw new STFException(words, "Missing shape statement");
            }

            Cache.Add(key, shape);
        }

        public class SDShape
        {
            public int ESD_Detail_Level;
            public int ESD_Alternative_Texture;
            public ESD_Bounding_Box ESD_Bounding_Box;
            public bool ESD_No_Visual_Obstruction;
            public bool ESD_Snapable;
            public bool ESD_SubObj;
            public string ESD_SoundFileName = "";
            public float ESD_CustomAnimationFPS = 8;

            public SDShape() => ESD_Bounding_Box = new ESD_Bounding_Box();

            public SDShape(STFReader words)
            {
                void Rate() => ESD_CustomAnimationFPS = words.ReadFloatBlock(STFReader.UNITS.Frequency, null);
                words.ReadString();     // the shape's own name
                words.ParseBlock(new STFReader.TokenProcessor[]
                {
                    new("esd_detail_level", () => ESD_Detail_Level = words.ReadIntBlock(null)),
                    new("esd_alternative_texture", () => ESD_Alternative_Texture = words.ReadIntBlock(null)),
                    new("esd_no_visual_obstruction", () => ESD_No_Visual_Obstruction = words.ReadBoolBlock(true)),
                    new("esd_snapable", () => ESD_Snapable = words.ReadBoolBlock(true)),
                    new("esd_subobj", () => { ESD_SubObj = true; words.SkipBlock(); }),
                    new("esd_bounding_box", () =>
                    {
                        var box = new ESD_Bounding_Box(words);
                        ESD_Bounding_Box = box.Min == null || box.Max == null ? null : box;
                    }),
                    new("esd_ortssoundfilename", () => ESD_SoundFileName = words.ReadStringBlock(null)),
                    new("esd_ortsbellanimationfps", Rate),
                    new("esd_ortscustomanimationfps", Rate),
                });
            }
        }

        public class ESD_Bounding_Box
        {
            public TWorldPosition Min, Max;

            public ESD_Bounding_Box()
            {
                Min = new TWorldPosition(0, 0, 0);
                Max = new TWorldPosition(0, 0, 0);
            }

            /// <summary>Min and Max stay null for an empty block.</summary>
            public ESD_Bounding_Box(STFReader words)
            {
                words.MustMatch("(");
                if (words.ReadString() == ")")
                {
                    return;
                }

                words.StepBackOneItem();
                TWorldPosition Corner()
                {
                    var x = words.ReadFloat(STFReader.UNITS.None, null);
                    var y = words.ReadFloat(STFReader.UNITS.None, null);
                    return new TWorldPosition(x, y, words.ReadFloat(STFReader.UNITS.None, null));
                }
                Min = Corner();
                Max = Corner();
                words.SkipRestOfBlock();    // some files have more numbers
            }
        }
    }
}
