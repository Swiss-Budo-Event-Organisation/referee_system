/**
 * The browser and system named by a user agent, roughly, to recognise a
 * device in the list of sessions. The order matters: Edge and Opera also
 * name Chrome, Chrome also names Safari, iOS also names Mac OS.
 */
const BROWSERS: [RegExp, string][] = [
    [/Edg(e|A|iOS)?\//, "Edge"],
    [/OPR\/|Opera/, "Opera"],
    [/Firefox\/|FxiOS\//, "Firefox"],
    [/SamsungBrowser\//, "Samsung Internet"],
    [/Chrome\/|CriOS\//, "Chrome"],
    [/Safari\//, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
    [/iPhone|iPad|iPod/, "iOS"],
    [/Android/, "Android"],
    [/Windows/, "Windows"],
    [/Mac OS X|Macintosh/, "macOS"],
    [/CrOS/, "ChromeOS"],
    [/Linux/, "Linux"],
];

function find(list: [RegExp, string][], userAgent: string): string | undefined {
    return list.find(([pattern]) => pattern.test(userAgent))?.[1];
}

export function describeUserAgent(userAgent: string): { browser?: string; system?: string } {
    return { browser: find(BROWSERS, userAgent), system: find(SYSTEMS, userAgent) };
}
