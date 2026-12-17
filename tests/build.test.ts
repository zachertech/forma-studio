import test from "node:test";
import assert from "node:assert/strict";
import { buildApplication } from "../src/lib/build";
import { makeVersion } from "../src/lib/projects";
import { scenarioFrom, withPlan, type Scenario } from "../src/lib/scenario";
const source =
  '<!doctype html><html><head></head><body><button id="add">+</button><p id="value">0</p></body></html>';
const plan: Scenario = {
  goal: "计数",
  steps: [
    ["click", "add", "加一"],
    ["expect", "value", "1"],
  ],
  reload: true,
};
const good = withPlan(source, plan);
const base = {
  prompt: "保存计数",
  signal: new AbortController().signal,
  check: async () => "",
  update: () => {},
  run: async () => ({ passed: true, index: 4 }),
};

test("a brand new project with no comment requests a plan and executes it before saving", async () => {
  const calls: string[] = [];
  const build = await buildApplication({
    ...base,
    complete: async (req) => {
      calls.push(req.mode);
      return req.mode === "build" ? source : JSON.stringify(plan);
    },
    run: async (html, path, previous) => {
      assert.deepEqual(scenarioFrom(html), plan);
      assert.deepEqual(path, plan);
      assert.equal(previous, undefined);
      calls.push("execute");
      return { passed: true, index: 4 };
    },
  });
  assert.deepEqual(calls, ["build", "scenario", "execute"]);
  assert.equal(build.receipt.planned, true);
  assert.ok(build.receipt.checkedAt);
});
test("a failed migration is repaired from the diagnostic then rerun against the unchanged prior version", async () => {
  const version = makeVersion("v1", good, "");
  const input: string[] = [];
  const results = [
    { passed: false, index: 5, reason: "旧版记录未读回" },
    { passed: true, index: 6 },
  ];
  const next = await buildApplication({
    ...base,
    version,
    complete: async (req) => {
      input.push(req.diagnostic ?? "");
      return withPlan(source, { ...plan, reload: false });
    },
    run: async (_, locked, old) => {
      assert.equal(old?.id, version.id);
      assert.deepEqual(locked, plan);
      return results.shift()!;
    },
  });
  assert.equal(input.length, 2);
  assert.match(input[1], /旧版记录未读回/);
  assert.equal(next.receipt.previousId, version.id);
  assert.equal(next.receipt.result.passed, true);
  assert.equal(next.receipt.first?.result.passed, false);
  assert.equal(version.html, good);
});
test("a broken interaction cannot disappear via missing plan, even after a failed repair", async () => {
  const modes: string[] = [];
  const build = await buildApplication({
    ...base,
    complete: async (req) => {
      modes.push(req.mode);
      return req.mode === "scenario" ? "{}" : source;
    },
    run: async (_, path) => {
      assert.equal(path.kind, "missing");
      return { index: 2, passed: false, reason: "没有可执行路径" };
    },
  });
  assert.deepEqual(modes, ["build", "scenario", "build"]);
  assert.equal(build.receipt.result.passed, false);
  assert.match(build.receipt.repaired!, /没有可执行路径/);
});
test("static pages have an explicit layout-only path", async () => {
  const build = await buildApplication({
    ...base,
    complete: async (req) => {
      assert.equal(req.mode, "build");
      return source.replace(/<button.*?button>/, "");
    },
    run: async (_, path) => {
      assert.equal(path.kind, "layout");
      return { index: 2, passed: true };
    },
  });
  assert.equal(build.receipt.plan.kind, "layout");
});
test("rejected startup and cancellation never promote an unchecked build", async () => {
  let calls = 0;
  await assert.rejects(
    buildApplication({
      ...base,
      complete: async () => {
        calls++;
        return good;
      },
      check: async () => "脚本错误",
    }),
    /脚本错误/,
  );
  assert.equal(calls, 2);
  const abort = new AbortController();
  await assert.rejects(
    buildApplication({
      ...base,
      signal: abort.signal,
      complete: async () => {
        abort.abort();
        return good;
      },
      run: async () => {
        throw Error("unexpected");
      },
    }),
    { name: "AbortError" },
  );
});
test("a failed repair preserves the runnable first attempt and the reason", async () => {
  for (const retry of ["partial", good, "offline"]) {
    let n = 0;
    const built = await buildApplication({
      ...base,
      complete: async (req) => {
        if (!req.diagnostic) return good;
        if (retry === "offline") throw Error("断开");
        return retry;
      },
      check: async () => (++n === 1 ? "" : "脚本错误"),
      run: async () => ({ passed: false, index: 1, reason: "按钮无效" }),
    });
    assert.equal(built.receipt.result.passed, false);
    assert.equal(built.html, good);
    assert.match(built.receipt.repaired!, /按钮无效/);
    assert.ok(built.receipt.repairError);
  }
});
test("a migration repair sees keys from the previous sandbox and its script, never app data", async () => {
  const script =
    "const KEY='counter_v1'; localStorage.setItem(KEY, JSON.stringify({value}));";
  const version = makeVersion(
    "count",
    good.replace("</body>", "<script>" + script + "</script></body>"),
    "",
  );
  const results = [
    { passed: false, index: 4, reason: "没有读回", legacyKeys: ["counter_v1"] },
    { passed: true, index: 5 },
  ];
  const next = await buildApplication({
    ...base,
    version,
    complete: async (req) => {
      if (req.diagnostic) {
        assert.equal(req.baseline, script);
        assert.match(req.diagnostic, /counter_v1/);
      } else assert.equal(req.baseline, undefined);
      return good;
    },
    run: async () => results.shift()!,
  });
  assert.equal(next.receipt.result.passed, true);
  assert.equal(results.length, 0);
});
test("a user-requested reload cannot silently become a temporary check", async () => {
  const next = await buildApplication({
    ...base,
    prompt: "计数器，刷新后保留",
    complete: async (req) =>
      req.mode === "scenario"
        ? JSON.stringify(plan)
        : withPlan(source, { ...plan, reload: false }),
    run: async (_, path) => {
      assert.equal(path.reload, true);
      return { passed: true, index: 3 };
    },
  });
  assert.equal(next.receipt.planned, true);
});
test("a manual retry starts from the saved failure and has a single repair budget", async () => {
  const version = makeVersion("v1", good, "");
  const retry = {
    prompt: "add search",
    html: good.replace("+", "add"),
    receipt: {
      plan,
      result: {
        index: 4,
        passed: false,
        reason: "旧记录丢失",
        legacyKeys: ["counter_v1"],
      },
    },
  };
  let calls = 0;
  const next = await buildApplication({
    ...base,
    version,
    retry,
    complete: async (req) => {
      calls++;
      assert.equal(req.html, retry.html);
      assert.match(req.diagnostic!, /counter_v1/);
      return good;
    },
    run: async () => ({ passed: false, index: 1, reason: "按钮未响应" }),
  });
  assert.equal(calls, 1);
  assert.equal(next.receipt.first?.html, retry.html);
  assert.equal(next.receipt.result.passed, false);
  assert.equal(retry.receipt.result.reason, "旧记录丢失");
});
test("a stalled tab reruns locally, without a paid repair, even if it times out again", async () => {
  for (const recovers of [true, false]) {
    let model = 0,
      run = 0,
      startup = 0;
    const build = await buildApplication({
      ...base,
      complete: async () => {
        model++;
        return good;
      },
      check: async () => (++startup === 1 ? "预览加载超时" : ""),
      run: async () =>
        ++run === 2 && recovers
          ? { index: 3, passed: true }
          : { index: 0, passed: false, timedOut: true, reason: "检查超时" },
    });
    assert.equal(model, 1);
    assert.equal(run, 2);
    assert.equal(startup, 2);
    assert.equal(build.receipt.result.passed, recovers);
    assert.equal(build.receipt.repaired, undefined);
  }
});
