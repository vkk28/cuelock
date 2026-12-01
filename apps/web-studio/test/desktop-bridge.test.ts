import { describe, expect, it } from "vitest";
import { cleanMediaFilename, parseDesktopWindowTitle, parseMpvState, parseVlcStatus } from "../../desktop-bridge/parsers";

describe("Desktop companion bridge parsers", () => {
  it("cleans video filenames and extracts season/episode tags", () => {
    expect(cleanMediaFilename("Tears.of.Steel.2012.1080p.WebRip.mkv")).toEqual({ title: "Tears of Steel 2012", episodeTag: undefined });
    expect(cleanMediaFilename("Dark.S02E05.1080p.mkv - VLC media player")).toEqual({ title: "Dark", episodeTag: "S2E5" });
  });

  it("parses VLC HTTP status JSON and ignores stopped playback", () => {
    expect(parseVlcStatus({
      state: "paused",
      time: 92,
      length: 734,
      information: { category: { meta: { filename: "Tears_of_Steel.mp4" } } },
    })).toEqual({
      source: "VLC",
      title: "Tears of Steel",
      kind: "video",
      position: 92,
      duration: 734,
      paused: true,
      episodeTag: undefined,
    });
    expect(parseVlcStatus({ state: "stopped", time: 0 })).toBeUndefined();
  });

  it("parses mpv IPC state and desktop reader window titles", () => {
    expect(parseMpvState("Charade.1963.1080p.mkv", 850, 6772, false)).toMatchObject({
      source: "mpv",
      title: "Charade 1963",
      position: 850,
      paused: false,
    });
    expect(parseDesktopWindowTitle("Preview", "The_Count_of_Monte_Cristo.pdf — Page 255 of 400")).toMatchObject({
      source: "Preview",
      title: "The Count of Monte Cristo",
      kind: "book",
      pageNumber: 255,
      totalPages: 400,
    });
  });
});
