import test from "node:test";
import assert from "node:assert/strict";
import {
  migrationPath,
  scenarioFrom,
  withPlan,
  describe,
  type Scenario,
} from "../src/lib/scenario";
import { parseBuild, storageHint } from "../src/lib/generate";
import { examples } from "../src/lib/examples";

const page =
  '<!doctype html><html><head></head><body><button id="add">+</button></body></html>';
const plan: Scenario = {
  goal: "计数 +1",
  steps: [
    ["click", "add", "加一"],
    ["expect", "total", "1"],
  ],
  reload: true,
};

test("extract a scenario before the doctype and round-trip literals", () => {
  const scenario = { ...plan, goal: "$& -- 进度" };
  const { html, plan: parsed } = parseBuild(
    "~~~html\n<!--FORMA " + JSON.stringify(scenario) + "-->\n" + page + "\n~~~",
  );
  assert.deepEqual(parsed, scenario);
  assert.ok(html.startsWith("<!doctype html>"));
  assert.deepEqual(scenarioFrom(html), scenario);
  assert.equal(withPlan(html, scenario), html);
});

test("edits and repairs cannot silently remove or weaken the earlier check", () => {
  for (const source of [page, withPlan(page, { ...plan, reload: false })]) {
    const build = parseBuild(source, plan);
    assert.deepEqual(build.plan, plan);
    assert.deepEqual(scenarioFrom(build.html), plan);
    assert.equal(build.html.match(/<!--FORMA/g)?.length, 1);
  }
});

test("malformed actions, selectors, oversized text and markup yield no receipt", () => {
  const [click, expect] = plan.steps;
  for (const steps of [
    [],
    [click],
    [expect],
    [expect, click],
    [click, expect, click],
    [["click", "foo"], expect],
    [["run", "btn", "js"], expect],
    [["click", "button a", "go"], expect],
    [click, ["expect", "s", "<b>"]],
    [click, ["expect", "s", "x".repeat(101)]],
    [...Array(9).fill(click), expect],
  ]) {
    assert.equal(
      scenarioFrom("<!--FORMA " + JSON.stringify({ ...plan, steps }) + "-->"),
      undefined,
    );
  }
  assert.equal(parseBuild(page).plan, undefined);
  assert.equal(scenarioFrom("<!--FORMA {broken}-->"), undefined);
});

test("every starter defines a bounded path and a relevant reload policy", () => {
  assert.equal(examples.length, 6);
  for (const example of examples) {
    const scenario = scenarioFrom(example.html);
    assert.ok(scenario, example.name);
    assert.equal(scenario.reload, example.name !== "专注时钟");
    assert.equal(
      describe(scenario, true).length,
      scenario.steps.length + (scenario.reload ? 3 : 0),
    );
  }
});

test("repair diagnostics extract only literal keys from existing source", () => {
  assert.equal(
    storageHint(
      "localStorage.setItem('books', 'secret'); localStorage.getItem('books')",
    ),
    "旧版存储键为 books，请兼容这些键。",
  );
  assert.equal(storageHint("localStorage.getItem(key)"), "");
});

test("normalize a redundant reload while preserving the exact numeric expectation", () => {
  const [click, expect] = plan.steps;
  const progress = ["expect", "progress", "12.5%"];
  const check = (after: string[], reload = true) =>
    scenarioFrom(
      "<!--FORMA " +
        JSON.stringify({
          ...plan,
          steps: [click, expect, progress, ["reload", ""], expect, after],
          reload,
        }) +
        "-->",
    );
  assert.deepEqual(check(progress)?.steps, [click, expect, progress]);
  assert.equal(check(["expect", "progress", "13%"]), undefined);
  assert.equal(check(progress, false), undefined);
});

test("retains intermediate checks for games and rechecks the final state on reload", () => {
  const journey: Scenario = {
    goal: "得分后重玩",
    steps: [
      ["click", "jump", "跳跃"],
      ["expect", "score", "1"],
      ["click", "restart", "重玩"],
      ["expect", "score", "0"],
      ["expect", "best", "1"],
    ],
    reload: true,
  };
  assert.deepEqual(scenarioFrom(withPlan(page, journey)), journey);
  assert.deepEqual(describe(journey, true).slice(-3), [
    "重新加载，复查结果",
    "旧版写入测试记录",
    "新版读回旧版记录",
  ]);
});

test("migration checks the named record before deletion while ordinary reload still checks the full flow", () => {
  const journey: Scenario = {
    goal: "添加并移除",
    reload: true,
    steps: [
      ["fill", "name", "小麦"],
      ["click", "add", "加入"],
      ["expect", "list", "小麦"],
      ["expect", "count", "1"],
      ["click", "remove", "移除"],
      ["expect", "count", "0"],
    ],
  };
  const { path, value } = migrationPath(journey);
  assert.equal(value, "小麦");
  assert.deepEqual(path.steps, journey.steps.slice(0, 4));
  assert.equal(journey.steps.length, 6);
  assert.match(describe(journey, true).at(-1)!, /小麦/);
  assert.equal(migrationPath(path).path, path);
});
