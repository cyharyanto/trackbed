// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Runs the engine with no page, to check a railway or compare platforms.
//
//   trackbed drive <content folder> <route> <path> <consist> [seconds]
//   trackbed drive <content folder> <route> - <activity> [seconds]
//   trackbed watch <content folder> <route> - <activity> [seconds]     obeys the signals, and prints every train
//   trackbed check <content folder> <route> <path> <consist>

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Trackbed.Engine;
using Trackbed.Platform;

if (args.Length < 5 || args[0] is not ("drive" or "check" or "watch"))
{
    Console.Error.WriteLine("usage: trackbed drive|check|watch <content folder> <route> <path> <consist> [seconds]");
    return 2;
}
AddFiles(Path.GetFullPath(args[1]));

Session session;
try
{
    var isActivity = args[3] == "-";
    session = new Session(isActivity ? new SessionOptions(args[2], "", "") { Activity = args[4] } : new SessionOptions(args[2], args[3], args[4]));
}
catch (Exception error)
{
    Console.Error.WriteLine($"{Session.Log}\n{error}");
    return 1;
}
Console.WriteLine(session.Railway());
Console.WriteLine(session.Roster());

double Seconds(double usual) => args.Length > 5 ? double.Parse(args[5]) : usual;
switch (args[0])
{
    case "check":
        Check(session);
        break;
    case "watch":
        Console.WriteLine(new SignalDriver(session).Run(Seconds(600)));
        Console.WriteLine(session.Details());
        break;
    default:
        Console.WriteLine(new ScriptedDrive(session).Run(Seconds(240), print: true));
        break;
}
Console.WriteLine("missing files: " + (VirtualFiles.Missing.Count == 0 ? "none" : string.Join(", ", VirtualFiles.Missing)));
Console.WriteLine(Session.Log);
return 0;

static void AddFiles(string folder)
{
    foreach (var file in Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories))
    {
        var path = Path.GetRelativePath(folder, file).Replace('/', '\\');
        VirtualFiles.Add(ContentPaths.Whole(path), () => File.ReadAllBytes(file));
    }
}

static void Check(Session session)
{
    var state = session.State();
    var at = Session.StateFields.Length;
    var (x, y, z) = (state[at], state[at + 1], state[at + 2]); // the place of the first vehicle
    var under = Enumerable.Range(1, 5000)
        .SelectMany(part => PlacesOn(session.TrackPart(part)))
        .MinBy(point => Math.Pow(point.X - x, 2) + Math.Pow(point.Z - z, 2));
    var (length, longest) = Measure(session);
    Console.WriteLine($"first vehicle is {y - under.Y:F4} m above the track line");
    Console.WriteLine($"next station {session.NextStation()}");
    Console.WriteLine($"track {length:F1} m, longest step between samples {longest:F4} m");
}

static IEnumerable<(double X, double Y, double Z)> PlacesOn(double[] points) => points.Chunk(3).Select(point => (point[0], point[1], point[2]));

// Neighbouring track sections must meet. A gap would show as a bend in the rails and a jolt in the train.
static (double Length, double Longest) Measure(Session session)
{
    double length = 0;
    double longest = 0;
    for (var part = 0; part < 100000; part++)
    {
        var points = session.TrackPart(part);
        for (var i = 3; i < points.Length; i += 3)
        {
            var step = Math.Sqrt(Enumerable.Range(0, 3).Sum(k => Math.Pow(points[i + k] - points[i + k - 3], 2)));
            length += step;
            longest = Math.Max(longest, step);
        }
        // Nothing says here how many parts there are. Parts without length lie among the others, so the first of them does not end the list.
        if (part > 5000 && points.Length == 0)
        {
            break;
        }
    }
    return (length, longest);
}
