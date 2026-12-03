import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import theon from "../extensions/theon.js";

function runtime(marker, initialTools = ["read", "bash", "edit", "write", "subagent"], settings = {}) {
  const handlers = new Map();
  const commands = new Map();
  const tools = new Map();
  const notices = [];
  const active = [...initialTools];
  const setActiveCalls = [];
  const ctx = { ui: { notify: (text, level) => notices.push({ text, level }) } };
  const previous = process.env.PI_SUBAGENT_CHILD;
  try {
    if (marker === undefined) delete process.env.PI_SUBAGENT_CHILD;
    else process.env.PI_SUBAGENT_CHILD = marker;
    theon({
      on: (name, handler) => handlers.set(name, handler),
      registerCommand: (name, command) => commands.set(name, command),
      registerTool: (definition) => tools.set(definition.name, definition),
      getActiveTools: () => [...active],
      setActiveTools: (names) => {
        setActiveCalls.push([...names]);
        active.splice(0, active.length, ...names);
      },
      getSettings: () => settings,
    });
  } finally {
    if (previous === undefined) delete process.env.PI_SUBAGENT_CHILD;
    else process.env.PI_SUBAGENT_CHILD = previous;
  }
  return {
    handlers, commands, tools, notices, active, setActiveCalls,
    emit: (name, event = {}) => handlers.get(name)?.(event, ctx),
    command: (args) => commands.get("theon").handler(args, ctx),
  };
}

function classifierModel() {
  return { type: "classifier", provider: "openrouter", id: "vendor/classifier-a", name: "Classifier A", api: "typesafe", input: ["text"] };
}

function classifierParams(overrides = {}) {
  return {
    acceptance_criteria: "- Criterion one\n  continued\n- Criterion two",
    worker_report: "Worker report",
    diff_validation_summary: "Diff and validation summary",
    ...overrides,
  };
}

function classifierAnswer(choice) {
  return { type: "choice", choice, probabilities: { met: choice === "met" ? 1 : 0, gap: choice === "gap" ? 1 : 0 }, confidence: 1 };
}

function classifierTool(parent) {
  const tool = parent.tools.get("theon_classifier");
  assert.ok(tool, "theon_classifier is registered");
  return tool;
}

function promptEvent() {
  return {
    systemPrompt: "Host and other extensions",
    systemPromptOptions: {
      sections: { other_extension: "Keep me" },
      promptGuidelines: ["Existing rule"],
    },
  };
}

test("parent defaults to simple, adds a prompt section, and preserves other prompt/tools", () => {
  const parent = runtime();
  parent.emit("session_start");
  const event = promptEvent();
  assert.equal(parent.emit("before_agent_start", event), undefined);
  assert.equal(event.systemPrompt, "Host and other extensions");
  assert.equal(event.systemPromptOptions.sections.other_extension, "Keep me");
  assert.deepEqual(event.systemPromptOptions.promptGuidelines, ["Existing rule"]);
  const prompt = event.systemPromptOptions.sections.pi_theon;
  assert.match(prompt, /user opts into delegation/);
  assert.match(prompt, /Delegate ALL implementation/);
  assert.match(prompt, /no polling, sleep loops, or bg_wait/);
  assert.match(prompt, /ONE writer per cwd\/worktree/);
  assert.match(prompt, /Delegation: use the active subagent tool/);
  assert.doesNotMatch(prompt, /Factory mode/);
  assert.ok(parent.tools.has("theon_classifier"));
  assert.equal(parent.active.includes("theon_classifier"), false);
  assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);
  for (const toolName of ["read", "bash", "subagent", "other_extension_tool"]) {
    assert.equal(parent.emit("tool_call", { toolName }), undefined);
  }
  assert.deepEqual(parent.active, ["read", "bash", "edit", "write", "subagent"]);
});

test("async child marker makes the entire extension inert, even with write tools", () => {
  const child = runtime("1");
  assert.equal(child.handlers.size, 0);
  assert.equal(child.commands.size, 0);
  assert.equal(child.tools.size, 0);
  assert.deepEqual(child.setActiveCalls, []);
  assert.equal(child.emit("tool_call", { toolName: "write" }), undefined);
  assert.deepEqual(child.active, ["read", "bash", "edit", "write", "subagent"]);
  for (const marker of [undefined, "0", "true", ""]) {
    assert.ok(runtime(marker).commands.has("theon"), `exact marker only: ${marker}`);
  }
});

test("on/simple/factory/off/status is local, reversible, validated and resets to simple", async () => {
  const parent = runtime();
  const otherParent = runtime();
  await parent.command("off");
  assert.equal(parent.notices.at(-1).text, "Theon: off");
  assert.equal(parent.emit("tool_call", { toolName: "write" }), undefined);
  const offEvent = promptEvent();
  parent.emit("before_agent_start", offEvent);
  assert.equal(offEvent.systemPromptOptions.sections.pi_theon, undefined);
  assert.equal(otherParent.emit("tool_call", { toolName: "write" }).block, true);

  for (const args of ["", "status"]) {
    await parent.command(args);
    assert.equal(parent.notices.at(-1).text, "Theon: off");
  }
  for (const args of ["invalid", "on extra", "factory extra"]) await parent.command(args);
  assert.match(parent.notices.at(-1).text, /Verwendung/);
  assert.equal(parent.emit("tool_call", { toolName: "edit" }), undefined);

  await parent.command(" on ");
  assert.equal(parent.notices.at(-1).text, "Theon: simple");
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);

  await parent.command("factory");
  assert.equal(parent.notices.at(-1).text, "Theon: factory");
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);

  await parent.command("simple");
  assert.equal(parent.notices.at(-1).text, "Theon: simple");

  await parent.command("factory");
  parent.emit("session_start");
  assert.equal(parent.notices.at(-1).text, "Theon: simple");
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);

  await parent.command("off");
  assert.equal(parent.emit("tool_call", { toolName: "edit" }), undefined);
  parent.emit("session_start");
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);
  assert.deepEqual(parent.active, otherParent.active);
});

test("missing/disabled dependency is actionable in UI and model prompt, not a fallback", async () => {
  const parent = runtime(undefined, ["read", "bash", "edit", "write"]);
  parent.emit("session_start");
  assert.equal(parent.notices.at(-1).level, "warning");
  assert.match(parent.notices.at(-1).text, /pi install npm:pi-subagents/);
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.match(event.systemPromptOptions.sections.pi_theon, /Delegation is unavailable/);
  assert.match(event.systemPromptOptions.sections.pi_theon, /Do not claim delegation or implement directly/);
  assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
  await parent.command("status");
  assert.match(parent.notices.at(-1).text, /subagents-doctor/);
  await parent.command("off");
  assert.equal(parent.notices.at(-1).text, "Theon: off");
  assert.equal(parent.emit("tool_call", { toolName: "write" }), undefined);
  parent.active.push("subagents_enable");
  await parent.command("on");
  assert.equal(parent.notices.at(-1).text, "Theon: simple");
});

test("lazy pi-subagents loader is recognized without activating or removing tools", () => {
  const parent = runtime(undefined, ["read", "subagents_enable"]);
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.match(event.systemPromptOptions.sections.pi_theon, /call it first/);
  assert.doesNotMatch(event.systemPromptOptions.sections.pi_theon, /Delegation is unavailable/);
  assert.deepEqual(parent.active, ["read", "subagents_enable"]);
});

test("opaque simple-mode system prompt override is preserved and adds no factory instruction", () => {
  const parent = runtime();
  const event = promptEvent();
  event.systemPromptOptions.forceSystemPrompt = event.systemPrompt;
  const result = parent.emit("before_agent_start", event);
  assert.ok(result.systemPrompt.startsWith("Host and other extensions\n\n<pi_theon>"));
  assert.match(result.systemPrompt, /parent orchestration mode/);
  assert.doesNotMatch(result.systemPrompt, /Factory mode/);
  assert.deepEqual(event.systemPromptOptions.sections, { other_extension: "Keep me" });
});

test("factory mode survives an opaque system prompt override", async () => {
  const parent = runtime();
  await parent.command("factory");
  const event = promptEvent();
  event.systemPromptOptions.forceSystemPrompt = event.systemPrompt;
  const result = parent.emit("before_agent_start", event);
  assert.ok(result.systemPrompt.startsWith("Host and other extensions\n\n<pi_theon>"));
  assert.match(result.systemPrompt, /Factory mode/);
  assert.match(result.systemPrompt, /skills\/theon-factory\/SKILL\.md/);
  assert.deepEqual(event.systemPromptOptions.sections, { other_extension: "Keep me" });
});

test("factory skill is not model-invocable until factory mode instructs reading it", () => {
  const skill = readFileSync(new URL("../skills/theon-factory/SKILL.md", import.meta.url), "utf8");
  const frontmatter = skill.slice(4, skill.indexOf("\n---", 4));
  assert.match(frontmatter, /^disable-model-invocation: true$/m);
});

test("factory mode opts into the shipped skill by prompt while simple and off hide it", async () => {
  const parent = runtime();
  let event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.doesNotMatch(event.systemPromptOptions.sections.pi_theon, /Factory mode/);

  await parent.command("factory");
  assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
  event = promptEvent();
  parent.emit("before_agent_start", event);
  const prompt = event.systemPromptOptions.sections.pi_theon;
  assert.match(prompt, /Factory mode/);
  assert.match(prompt, /theon-factory/);
  assert.match(prompt, /skills\/theon-factory\/SKILL\.md/);

  await parent.command("simple");
  event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.doesNotMatch(event.systemPromptOptions.sections.pi_theon, /Factory mode/);

  await parent.command("off");
  event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.equal(event.systemPromptOptions.sections.pi_theon, undefined);
});

test("factory mode keeps classifier activation and the edit/write guard", async () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  parent.emit("session_start");
  await parent.command("factory");
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.ok(parent.active.includes("theon_classifier"));
  assert.match(event.systemPromptOptions.sections.pi_theon, /Reconciler classifier check/);
  assert.match(event.systemPromptOptions.sections.pi_theon, /Factory mode/);
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);
  assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
});

test("default simple: no theon.classifier key injects no classifier instructions", () => {
  const parent = runtime();
  parent.emit("session_start");
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  const prompt = event.systemPromptOptions.sections.pi_theon;
  assert.match(prompt, /parent orchestration mode/);
  assert.match(prompt, /ONE writer per cwd\/worktree/);
  assert.match(prompt, /Before claiming success, reconcile child results with actual artifacts/);
  assert.doesNotMatch(prompt, /Reconciler classifier check/);
  assert.doesNotMatch(prompt, /getModelOfType|getAvailableOfType/);
  assert.equal(parent.notices.filter((n) => n.text.includes("theon.classifier")).length, 0);
  assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);
  assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
  assert.deepEqual(parent.active, ["read", "bash", "edit", "write", "subagent"]);
});

test("enabled classifier injects the fixed tool and names exactly the configured provider and model", () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  const prompt = event.systemPromptOptions.sections.pi_theon;
  assert.match(prompt, /Reconciler classifier check/);
  assert.match(prompt, /theon_classifier/);
  assert.ok(prompt.includes("openrouter") && prompt.includes("vendor/classifier-a"));
  assert.match(prompt, /Do not construct classifier state or questions/);
  assert.doesNotMatch(prompt, /models\.getModelOfType|models\.classify|getAvailableOfType/);
  assert.doesNotMatch(prompt, /\{\{provider\}\}|\{\{model\}\}/);
  assert.ok(parent.active.includes("theon_classifier"));
  assert.equal(parent.notices.filter((n) => n.text.includes("theon.classifier")).length, 0);
});

test("merged settings boundary: false disables, project object supplies the model", () => {
  const disabled = runtime(undefined, undefined, { theon: { classifier: false } });
  const off = promptEvent();
  disabled.emit("before_agent_start", off);
  assert.doesNotMatch(off.systemPromptOptions.sections.pi_theon, /Reconciler classifier check|getModelOfType/);
  assert.equal(disabled.notices.length, 0);

  const project = runtime(undefined, undefined, {
    theon: { classifier: { provider: "project-provider", model: "project-model-1" } },
  });
  const on = promptEvent();
  project.emit("before_agent_start", on);
  assert.match(on.systemPromptOptions.sections.pi_theon, /project-provider/);
  assert.match(on.systemPromptOptions.sections.pi_theon, /project-model-1/);
});

test("/theon off suppresses prompt injection even with the classifier configured", async () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  await parent.command("off");
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  assert.equal(event.systemPromptOptions.sections.pi_theon, undefined);
});

test("invalid theon.classifier values warn once, disable only the classifier", () => {
  const invalidValues = [
    true, 42, [], {},
    { provider: "", model: "m" },
    { provider: "p", model: "" },
    { provider: "p" },
    { model: "m" },
    { provider: 42, model: "m" },
    { provider: "p", model: null },
  ];
  for (const value of invalidValues) {
    const label = JSON.stringify(value);
    const parent = runtime(undefined, undefined, { theon: { classifier: value } });
    parent.emit("session_start");
    const event = promptEvent();
    parent.emit("before_agent_start", event);
    const prompt = event.systemPromptOptions.sections.pi_theon;
    const warnings = parent.notices.filter((n) => n.level === "warning" && n.text.includes("theon.classifier"));
    assert.equal(warnings.length, 1, label);
    assert.ok(warnings[0].text.includes(label), warnings[0].text);
    assert.match(warnings[0].text, /Erwartet: false oder \{"provider": "<provider>", "model": "<model-id>"\}/);
    assert.doesNotMatch(prompt, /Reconciler classifier check|getModelOfType|getAvailableOfType/);
    assert.match(prompt, /parent orchestration mode/);
    assert.match(prompt, /Before claiming success, reconcile child results with actual artifacts/);
    assert.equal(parent.emit("tool_call", { toolName: "edit" }).block, true);
    assert.equal(parent.emit("tool_call", { toolName: "write" }).block, true);
    for (const toolName of ["read", "bash", "subagent"]) {
      assert.equal(parent.emit("tool_call", { toolName }), undefined, label);
    }
    assert.deepEqual(parent.active, ["read", "bash", "edit", "write", "subagent"], label);
  }
});

test("classifier prompt keeps skip semantics and advisory gap handling", () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  const event = promptEvent();
  parent.emit("before_agent_start", event);
  const prompt = event.systemPromptOptions.sections.pi_theon;
  assert.match(prompt, /status/);
  assert.match(prompt, /stopReason/);
  assert.match(prompt, /errorMessage/);
  assert.match(prompt, /Report the skipped check visibly in your final response/);
  assert.match(prompt, /Do not construct classifier state or questions/);
  assert.match(prompt, /If the tool is unavailable in this session, report the skipped check visibly/);
  assert.match(prompt, /auto-selected, alternative, or substitute model/);
  assert.match(prompt, /continue normal reconciliation, change no configuration/);
  assert.match(prompt, /retry with the same configured model at the next eligible check/);
  assert.match(prompt, /never a hard failure/);
  assert.match(prompt, /\{complete: boolean, gaps: string\[\]\}/);
  assert.match(prompt, /complete: true/);
  assert.match(prompt, /gaps: \[\]/);
  assert.match(prompt, /Each gap must be explicitly resolved/);
  assert.match(prompt, /route corrections back through worker/);
  assert.match(prompt, /overridden with the justification recorded in the final response/);
  assert.match(prompt, /advisory and non-binding/);
  assert.match(prompt, /Before claiming success, reconcile child results with actual artifacts/);
});

test("theon_classifier exposes only the three fixed evidence inputs", () => {
  const tool = classifierTool(runtime());
  assert.equal(tool.name, "theon_classifier");
  assert.equal(tool.defaultActive, false);
  assert.deepEqual(Object.keys(tool.parameters.properties), ["acceptance_criteria", "worker_report", "diff_validation_summary"]);
  assert.deepEqual(tool.parameters.required, ["acceptance_criteria", "worker_report", "diff_validation_summary"]);
  assert.equal(tool.parameters.additionalProperties, false);
});

test("theon_classifier resolves exactly the configured model and builds a valid context", async () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  const model = classifierModel();
  const usage = {
    input: 10, output: 2, cacheRead: 0, cacheWrite: 0, totalTokens: 12,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
  const calls = [];
  const ctx = {
    modelRegistry: {
      getModelOfType: (...args) => {
        calls.push({ kind: "getModelOfType", args });
        return model;
      },
      getAvailableOfType: () => assert.fail("the helper must not enumerate or substitute models"),
      classify: async (actualModel, context, options) => {
        calls.push({ kind: "classify", model: actualModel, context, options });
        return {
          stopReason: "stop",
          usage,
          answers: { criterion_1: classifierAnswer("met"), criterion_2: classifierAnswer("met") },
        };
      },
    },
  };

  const result = await classifierTool(parent).execute("call-1", classifierParams(), undefined, undefined, ctx);

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { kind: "getModelOfType", args: ["classifier", "openrouter", "vendor/classifier-a"] });
  assert.equal(calls[1].kind, "classify");
  assert.equal(calls[1].model, model);
  assert.deepEqual(calls[1].context.state, {
    acceptance_criteria: "- Criterion one\n  continued\n- Criterion two",
    worker_report: "Worker report",
    diff_validation_summary: "Diff and validation summary",
  });
  assert.deepEqual(Object.keys(calls[1].context.questions), ["criterion_1", "criterion_2"]);
  assert.match(calls[1].context.questions.criterion_1.instructions, /Criterion one continued/);
  for (const question of Object.values(calls[1].context.questions)) {
    assert.equal(question.type, "choice");
    assert.deepEqual(Object.keys(question.criteria), ["met", "gap"]);
  }
  assert.equal(result.details.status, "ok");
  assert.deepEqual(result.details.model, { provider: "openrouter", model: "vendor/classifier-a" });
  assert.equal(result.details.complete, true);
  assert.deepEqual(result.details.gaps, []);
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.usage, usage);
});

test("theon_classifier reports advisory gaps naming the unmet criterion", async () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  const ctx = {
    modelRegistry: {
      getModelOfType: () => classifierModel(),
      classify: async () => ({
        stopReason: "stop",
        answers: { criterion_1: classifierAnswer("met"), criterion_2: classifierAnswer("gap") },
      }),
    },
  };

  const result = await classifierTool(parent).execute("call-1", classifierParams(), undefined, undefined, ctx);

  assert.equal(result.details.status, "ok");
  assert.equal(result.details.complete, false);
  assert.equal(result.details.gaps.length, 1);
  assert.match(result.details.gaps[0], /Criterion two/);
  assert.match(result.details.gaps[0], /missing evidence/);
  assert.equal(result.isError, undefined);
});

test("theon_classifier distinguishes provider failure from no finding", async () => {
  const parent = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  const failed = await classifierTool(parent).execute("call-1", classifierParams(), undefined, undefined, {
    modelRegistry: {
      getModelOfType: () => classifierModel(),
      classify: async () => ({ stopReason: "error", errorMessage: "provider unavailable", answers: {} }),
    },
  });
  assert.equal(failed.details.status, "error");
  assert.equal(failed.isError, true);
  assert.equal(failed.details.complete, null);
  assert.deepEqual(failed.details.gaps, []);
  assert.equal(failed.details.stopReason, "error");
  assert.equal(failed.details.errorMessage, "provider unavailable");
  assert.match(failed.details.reason, /provider unavailable/);

  const thrown = await classifierTool(parent).execute("call-2", classifierParams(), undefined, undefined, {
    modelRegistry: {
      getModelOfType: () => classifierModel(),
      classify: async () => { throw new Error("boom"); },
    },
  });
  assert.equal(thrown.details.status, "error");
  assert.equal(thrown.details.errorMessage, "boom");
  assert.match(thrown.details.reason, /boom/);

  const malformed = await classifierTool(parent).execute("call-3", classifierParams(), undefined, undefined, {
    modelRegistry: {
      getModelOfType: () => classifierModel(),
      classify: async () => ({ stopReason: "stop", answers: { criterion_1: classifierAnswer("met") } }),
    },
  });
  assert.equal(malformed.details.status, "error");
  assert.match(malformed.details.reason, /no valid met\/gap answer for criterion_2/);

  const resolutionFailed = await classifierTool(parent).execute("call-4", classifierParams(), undefined, undefined, {
    modelRegistry: {
      getModelOfType: () => { throw new Error("registry down"); },
      classify: () => assert.fail("must not classify without a resolved model"),
    },
  });
  assert.equal(resolutionFailed.details.status, "error");
  assert.equal(resolutionFailed.details.errorMessage, "registry down");
  assert.match(resolutionFailed.details.reason, /registry down/);
});

test("theon_classifier skips disabled, invalid, off, and unavailable configurations without calling a model", async () => {
  const unusedRegistry = {
    getModelOfType: () => assert.fail("must not resolve a model"),
    classify: () => assert.fail("must not classify"),
  };

  const unconfigured = runtime();
  let result = await classifierTool(unconfigured).execute("call", classifierParams(), undefined, undefined, { modelRegistry: unusedRegistry });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /not configured/);
  assert.equal(result.isError, undefined);

  const disabled = runtime(undefined, undefined, { theon: { classifier: false } });
  result = await classifierTool(disabled).execute("call", classifierParams(), undefined, undefined, { modelRegistry: unusedRegistry });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /not configured/);

  const invalid = runtime(undefined, undefined, { theon: { classifier: true } });
  result = await classifierTool(invalid).execute("call", classifierParams(), undefined, undefined, { modelRegistry: unusedRegistry });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /invalid/);
  assert.match(result.details.reason, /true/);

  const off = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  await off.command("off");
  result = await classifierTool(off).execute("call", classifierParams(), undefined, undefined, { modelRegistry: unusedRegistry });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /Theon is off/);

  const unavailable = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  result = await classifierTool(unavailable).execute("call", classifierParams(), undefined, undefined, {
    modelRegistry: {
      getModelOfType: () => undefined,
      classify: () => assert.fail("must not classify an unavailable model"),
    },
  });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /unavailable/);
  assert.deepEqual(result.details.model, { provider: "openrouter", model: "vendor/classifier-a" });

  const unsupported = runtime(undefined, undefined, {
    theon: { classifier: { provider: "openrouter", model: "vendor/classifier-a" } },
  });
  result = await classifierTool(unsupported).execute("call", classifierParams(), undefined, undefined, { modelRegistry: {} });
  assert.equal(result.details.status, "skipped");
  assert.match(result.details.reason, /does not expose/);
});

test("theon_classifier rejects empty evidence fields", async () => {
  const parent = runtime();
  await assert.rejects(
    () => classifierTool(parent).execute("call", classifierParams({ worker_report: "  " }), undefined, undefined, { modelRegistry: {} }),
    /requires non-empty/,
  );
});

test("classifier tool activation follows configuration and the Theon switch", async () => {
  const configured = runtime(undefined, undefined, {
    theon: { classifier: { provider: "p", model: "m" } },
  });
  assert.equal(configured.active.includes("theon_classifier"), false);
  configured.emit("session_start");
  assert.ok(configured.active.includes("theon_classifier"));
  await configured.command("off");
  configured.emit("before_agent_start", promptEvent());
  assert.equal(configured.active.includes("theon_classifier"), false);
  await configured.command("on");
  assert.ok(configured.active.includes("theon_classifier"));
  configured.emit("before_agent_start", promptEvent());
  assert.equal(configured.active.filter((name) => name === "theon_classifier").length, 1);

  const unconfigured = runtime();
  unconfigured.emit("session_start");
  assert.equal(unconfigured.active.includes("theon_classifier"), false);

  const invalid = runtime(undefined, undefined, { theon: { classifier: true } });
  invalid.emit("session_start");
  assert.equal(invalid.active.includes("theon_classifier"), false);
  invalid.emit("before_agent_start", promptEvent());
  assert.equal(invalid.active.includes("theon_classifier"), false);
});

test("manifest exposes the extension, factory skill and subagent agents, keeping parent policy out of child resource discovery", () => {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.deepEqual(manifest.pi, {
    extensions: ["./extensions/theon.js"],
    skills: ["./skills/theon-factory"],
    subagents: { agents: ["./agents"] },
  });
  assert.deepEqual(manifest.files, [
    "agents/documenter.md",
    "extensions/theon.js",
    "instructions/orchestrator.md",
    "skills/theon-factory",
    "README.md",
  ]);
  for (const file of manifest.files) assert.ok(statSync(new URL(`../${file}`, import.meta.url)).size);
  assert.equal(manifest.dependencies, undefined);
});
