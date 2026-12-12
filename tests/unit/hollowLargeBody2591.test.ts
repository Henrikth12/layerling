import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CAD_MODIFIER_REQUEST_TIMEOUT_MS,
  CAD_MODIFIER_SHELL_MAX_TIMEOUT_MS,
  CAD_MODIFIER_SHELL_MIN_TIMEOUT_MS,
  cadModifierPrepareTimeoutMs,
  cadModifierShellTimeoutMs,
} from "@/lib/cadModifierRuntime";

// Discussion #2591: the word "Pottery" from a DXF (7 script letters and 14 holes, all exact BREP bodies) grouped into one
// body timed out before it was hollowed, and the AI bridge hollowed a resized sketch body before it was built again.
const source = readFileSync(fileURLToPath(new URL("../../apps/web/src/components/LayerlingEditor.tsx", import.meta.url)), "utf8");

describe("hollowing a large body (Discussion #2591)", () => {
  it("gives 21 exact parts more than the 30 s of a request without parts to prepare", () => {
    expect(cadModifierPrepareTimeoutMs(0, 21)).toBeGreaterThan(CAD_MODIFIER_REQUEST_TIMEOUT_MS * 3);
  });

  it("counts a part sent as its BREP as an exact part, in both preparations", () => {
    const counts = source.match(/const profilePartCount = partInputs\.filter\(\(part\) => [^\n]*\)\.length;/g) ?? [];
    expect(counts).toHaveLength(2);
    counts.forEach((line) => expect(line).toContain("part.brep"));
  });

  it("lets the hollowing grow with the preparation's limit, between one and five minutes", () => {
    expect(cadModifierShellTimeoutMs(0)).toBe(CAD_MODIFIER_SHELL_MIN_TIMEOUT_MS);
    expect(cadModifierShellTimeoutMs(Number.NaN)).toBe(CAD_MODIFIER_SHELL_MIN_TIMEOUT_MS);
    expect(cadModifierShellTimeoutMs(CAD_MODIFIER_REQUEST_TIMEOUT_MS)).toBe(75_000);
    // The word took 112 s to hollow on a fast PC; its limit leaves room for a slower one.
    expect(cadModifierShellTimeoutMs(cadModifierPrepareTimeoutMs(0, 21))).toBeGreaterThan(2 * 112_000);
    expect(cadModifierShellTimeoutMs(10_000_000)).toBe(CAD_MODIFIER_SHELL_MAX_TIMEOUT_MS);
    expect(source).toContain("}, [], cadModifierShellTimeoutMs(prepareTimeoutMs));");
  });

  it("lets the AI bridge wait for a resized sketch body to be built again before the next command", () => {
    const poll = source.indexOf("await waitForSketchRebuildsRef.current?.();");
    const run = source.indexOf("const data = await executeMcpCommandRef.current?.(command);");
    expect(poll).toBeGreaterThan(0);
    expect(run).toBeGreaterThan(poll);
    expect(source).toContain("waitForSketchRebuildsRef.current = waitForSketchRebuilds;");
  });
});
