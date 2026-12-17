import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { canvasCheck, canvasIssue } from "../src/lib/canvas";
import { previewSource } from "../src/lib/sandbox";

// Only run the fixed, trusted layout observer against a simulated layout.
// Never execute generated HTML on the server.
function inspect(
  size: number,
  width = 390,
  height = 506,
  overflow = "hidden",
  display = true,
) {
  const parentElement = {
    clientWidth: width,
    clientHeight: height,
    overflowX: overflow,
    overflowY: overflow,
  };
  const canvas = {
    width: 320,
    height: 320,
    visibility: "visible",
    parentElement,
    getClientRects: () => (display ? [{}] : []),
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: size, height: size }),
  };
  return runInNewContext(canvasCheck + "\ncanvasProblem()", {
    innerWidth: width,
    innerHeight: height,
    addEventListener: () => {},
    document: { querySelectorAll: () => [canvas] },
    getComputedStyle: (element: unknown) => element,
  });
}
test("fixed logical resolution cannot mask a collapsed CSS play surface", () => {
  assert.equal(inspect(0), "zero");
  assert.match(canvasIssue(inspect(0)), /零/);
  assert.equal(inspect(320), "");
  assert.equal(inspect(0, 390, 506, "hidden", false), "");
});
test("viewport-specific cropping is flagged without blocking scrollable worlds", () => {
  assert.equal(inspect(960, 1062, 542), "clipped");
  assert.equal(inspect(460, 880, 600), "");
  assert.equal(inspect(460), "clipped");
  assert.equal(inspect(460, 390, 506, "auto"), "");
});
test("layout observer only runs in previews that contain canvas markup", () => {
  assert.match(
    previewSource("<CANVAS></CANVAS>", {}, "test"),
    /function canvasProblem/,
  );
  assert.doesNotMatch(
    previewSource("<h1>canvas</h1>", {}, "test"),
    /function canvasProblem/,
  );
  assert.equal(canvasIssue("arbitrary data"), "");
});
