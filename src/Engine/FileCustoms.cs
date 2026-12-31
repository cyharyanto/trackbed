// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// How the files of Open Rails are written, whatever computer reads them: numbers with a point, and texts in old alphabets that .NET leaves out unless asked.

using System.Globalization;
using System.Text;

namespace Trackbed.Engine
{
    public static class FileCustoms
    {
        /// <summary>Call it before the first file is read, in every runtime.</summary>
        public static void Follow()
        {
            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        }
    }
}
