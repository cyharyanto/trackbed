// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Offers the engine interface to JavaScript. web/engine-worker.js is its only caller.

using System;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using Trackbed.Engine;
using Trackbed.Platform;

[assembly: SupportedOSPlatform("browser")]

Console.WriteLine($"Trackbed engine interface {Session.InterfaceVersion}");

public static partial class Bridge
{
    static Session session;

    /// <summary>Returns a content file. Supplied by the worker, and called only when the engine opens the file.</summary>
    [JSImport("readFile", "trackbed")]
    private static partial byte[] ReadFile(string path);

    [JSExport]
    public static void AddFiles(string[] paths)
    {
        foreach (var path in paths)
        {
            var file = path;
            VirtualFiles.Add(Session.ContentFolder + "\\" + file, () => ReadFile(file));
        }
    }

    /// <summary>Starts a drive. SessionOptions.FromJson says what the text may hold.</summary>
    [JSExport] public static void Start(string options) => Open(options, null);

    /// <summary>Goes on with a drive that Save gave. The options must be those it was started with.</summary>
    [JSExport] public static void Resume(string options, byte[] saved) => Open(options, saved);

    [JSExport] public static byte[] Save() => session.Save();

    static void Open(string options, byte[] saved)
    {
        try { session = new Session(SessionOptions.FromJson(options), saved); }
        catch (Exception error)
        {
            Trace.TraceError(error.ToString());
            // Open Rails wraps the cause in errors that only name the file. JavaScript is given one message, so it gets them all.
            var reasons = new System.Collections.Generic.List<string>();
            for (var reason = error; reason != null; reason = reason.InnerException) reasons.Add(reason.Message);
            throw new InvalidOperationException(string.Join(": ", reasons.Distinct()), error);
        }
    }

    [JSExport] public static string StateFields() => string.Join(',', Session.StateFields);
    [JSExport] public static string VehicleFields() => string.Join(',', Session.VehicleFields);
    [JSExport] public static string Railway() => session.Railway();
    [JSExport] public static string Roster() => session.Roster();
    [JSExport] public static string NextStation() => session.NextStation();
    [JSExport] public static string Events() => session.Events();
    [JSExport] public static string SoundFields() => string.Join(',', Session.SoundFields);
    [JSExport] public static double[] SoundValues() => session.SoundValues();
    [JSExport] public static string SoundEvents() => session.SoundEvents();
    [JSExport] public static string Log() => Session.Log;
    [JSExport] public static string MissingFiles() => string.Join('\n', VirtualFiles.Missing);
    [JSExport] public static string Details() => session.Details();
    [JSExport] public static string Instruments() => session.Instruments();
    [JSExport] public static double[] InstrumentValues() => session.InstrumentValues();
    [JSExport] public static int[] Switches() => session.Switches();
    [JSExport] public static int[] Signals() => session.Signals();
    [JSExport] public static double[] TrackPart(int index) => session.TrackPart(index);
    [JSExport] public static double[] Joints() => session.Joints();
    [JSExport] public static double[] State() => session.State();
    [JSExport] public static void Step(double seconds) => session.Step(seconds);
    [JSExport] public static bool Command(string name, double value) => session.Command(name, value);

    // What things look like. These need no session. web/content-worker.js calls them.
    [JSExport] public static void PrepareScenery() => Scenery.Prepare();
    [JSExport] public static string Offered() => Scenery.Offered();
    [JSExport] public static string Runs(string route) => Scenery.Runs(route);
    [JSExport] public static byte[] Shape(string path, bool still) => Scenery.Shape(path, still);
    [JSExport] public static string World(string route, string file) => Scenery.World(route, file);
    [JSExport] public static string Sound(string file) => SoundFiles.Read(Session.ContentFolder + "\\" + file);
    [JSExport] public static string TrackSounds(string file) => SoundFiles.Track(Session.ContentFolder + "\\" + file);
    [JSExport] public static string Ground(string file) => Scenery.Ground(file);
    [JSExport] public static string GroundName(int tileX, int tileZ, int size) => Scenery.GroundName(tileX, tileZ, size);

    /// <summary>The scripted drive used to compare platforms. See tests/Parity.</summary>
    [JSExport] public static string ScriptedDrive(double seconds) => new ScriptedDrive(session).Run(seconds, print: false);
}
