import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

describe("Gemini cinematic image connection", () => {
  it("uses the private Gemini connection and a wide image rather than the public painting queue", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-only");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: "aW1hZ2U=" } }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const { geminiImage } = await import("@/lib/gemini.server");
    expect(await geminiImage("A spacecraft above a planet")).toBe("data:image/png;base64,aW1hZ2U=");
    const request = fetcher.mock.calls[0];
    if (!request) throw new Error("No image request");
    expect(request[0]).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent");
    expect(JSON.parse(request[1].body).generationConfig.imageConfig.aspectRatio).toBe("16:9");
  });
  it("falls back to another image model when one is rate limited", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-only");
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("Rate limited", { status: 429 })).mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/jpeg", data: "aW1hZ2U=" } }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const { geminiImage } = await import("@/lib/gemini.server");
    expect(await geminiImage("A nuclear explosion in space")).toBe("data:image/jpeg;base64,aW1hZ2U=");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("reports zero image quota instead of claiming a picture is ready", async () => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-only");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("Quota exceeded, limit: 0", { status: 429 })));
    const { geminiImage } = await import("@/lib/gemini.server");
    await expect(geminiImage("A control room")).rejects.toMatchObject({ status: 429, message: "Image quota is zero" });
    await expect(geminiImage("Another room during cooldown")).rejects.toMatchObject({ status: 429, message: "Image quota is zero" });
  });
});