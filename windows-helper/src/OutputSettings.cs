using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;

internal static class OutputSettings
{
    internal static string ReadDirectory(string settingsPath)
    {
        try
        {
            if (File.Exists(settingsPath))
            {
                var settings = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(File.ReadAllText(settingsPath));
                string directory;
                if (settings != null && settings.TryGetValue("outputDirectory", out directory) && Path.IsPathRooted(directory))
                    return Path.GetFullPath(directory);
            }
        }
        catch (ArgumentException) { }
        catch (InvalidOperationException) { }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        catch (NotSupportedException) { }

        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Chat2Hwp&Pdf");
    }
}
