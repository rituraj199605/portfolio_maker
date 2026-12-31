// U6: images
import { describe, it, expect } from "vitest";
import { resolveImage } from "../../src/core/parse/images";

describe("U6 image metadata", () => {
  it("reads w/h/colour from the filename convention", () => {
    const img = resolveImage({
      url: "https://x.supabase.co/storage/v1/object/public/portfolio-images/uid/abc_1200x800_3a4a63.png",
      alt: "x",
    });
    expect(img.w).toBe(1200);
    expect(img.h).toBe(800);
    expect(img.color).toBe("#3a4a63");
    expect(img.ratio).toBe("1200/800");
  });

  it("uses the sample image map", () => {
    const img = resolveImage({ url: "/samples/portrait.svg", alt: "p" });
    expect(img.w).toBe(800);
    expect(img.h).toBe(1000);
    expect(img.color).toBe("#d8c3a5");
  });

  it("external/unknown falls back to 4/3 and a neutral tile", () => {
    const img = resolveImage({ url: "https://img.test/x.jpg", alt: "", tileColor: "#222" });
    expect(img.ratio).toBe("4/3");
    expect(img.color).toBe("#222");
    expect(img.decorative).toBe(true); // empty alt
  });
});
