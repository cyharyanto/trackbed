// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Runs the engine with no page, to check a railway or compare platforms.
//
//   trackbed drive <content folder> <route> <path> <consist> [seconds]
//   trackbed drive <content folder> <route> - <activity> [seconds]
//   trackbed watch <content folder> <route> - <activity> [seconds]     obeys the signals, and prints every train
//   trackbed check <content folder> <route> <path> <consist>

using System;
using System.IO;
using System.Linq;
using Trackbed.Engine;
using Trackbed.Platform;

if (args.Length < 5 || args[0] is not ("drive" or "check" or "watch"))
{
    Console.Error.WriteLine("usage: trackbed drive|check|watch <content folder> <route> <path> <consist> [seconds]");
    return 2;
}

var folder = Path.GetFullPath(args[1]);
foreach (var file in Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories))
    VirtualFiles.Add(Path.Combine(Session.ContentFolder, Path.GetRelativePath(folder, file)).Replace('/', '\\'), () => File.ReadAllBytes(file));

Session session;
try
{
    session = new Session(args[3] == "-" ? new SessionOptions(args[2], "", "") { Activity = args[4] } : new SessionOptions(args[2], args[3], args[4]));
}
catch (Exception error)
{
    Console.Error.WriteLine($"{Session.Log}\n{error}");
    return 1;
}
Console.WriteLine(session.Railway());
Console.WriteLine(session.Roster());

if (args[0] == "check")
{
    // Neighbouring track sections must meet. A gap would show as a bend in the rails and a jolt in the train.
    double worst = 0, length = 0;
    for (var part = 0; part < 100000; part++)
    {
        var points = session.TrackPart(part);
        for (var i = 3; i < points.Length; i += 3)
        {
            var step = Math.Sqrt(Enumerable.Range(0, 3).Sum(k => Math.Pow(points[i + k] - points[i + k - 3], 2)));
            length += step;
            worst = Math.Max(worst, step);
        }
        if (part > 0 && points.Length == 0 && part > 5000) break;
    }
    var state = session.State();
    var at = Session.StateFields.Length;
    var under = Enumerable.Range(1, 5000).Select(session.TrackPart).Where(points => points.Length > 0)
        .SelectMany(points => Enumerable.Range(0, points.Length / 3).Select(i => (x: points[i * 3], y: points[i * 3 + 1], z: points[i * 3 + 2])))
        .MinBy(point => Math.Pow(point.x - state[at], 2) + Math.Pow(point.z - state[at + 2], 2));
    Console.WriteLine($"first vehicle is {state[at + 1] - under.y:F4} m above the track line");
    Console.WriteLine($"next station {session.NextStation()}");
    Console.WriteLine($"track {length:F1} m, longest step between samples {worst:F4} m");
}
else if (args[0] == "watch")
{
    var watcher = new SignalDriver(session);
    Console.WriteLine(watcher.Run(args.Length > 5 ? double.Parse(args[5]) : 600));
    Console.WriteLine(session.Details());
}
else
{
    var drive = new ScriptedDrive(session);
    Console.WriteLine(drive.Run(args.Length > 5 ? double.Parse(args[5]) : 240, print: true));
}
Console.WriteLine("missing files: " + (VirtualFiles.Missing.Count == 0 ? "none" : string.Join(", ", VirtualFiles.Missing)));
Console.WriteLine(Session.Log);
return 0;
