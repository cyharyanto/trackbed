// This file is part of Trackbed, licensed under GPLv3 or later. See src/LICENSE.
//
// Redirects the file types Open Rails uses, without editing Open Rails.

global using File = Trackbed.Platform.VirtualFile;
global using Directory = Trackbed.Platform.VirtualFolder;
global using Path = Trackbed.Platform.WindowsPath;
global using StreamReader = Trackbed.Platform.VirtualStreamReader;
global using FileStream = Trackbed.Platform.VirtualFileStream;
global using MD5CryptoServiceProvider = Trackbed.Platform.Md5;
