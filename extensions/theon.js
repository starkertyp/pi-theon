import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const missingDependency = "pi-subagents fehlt oder ist deaktiviert. pi install npm:pi-subagents ausführen, Pi neu starten oder /reload verwenden und /subagents-doctor prüfen. Alternativ: /theon off für direkte Arbeit.";

const classifierStart = "<!-- classifier:start -->";
const classifierEnd = "<!-- classifier:end -->";

const factorySkillName = "theon-factory";
const factorySkillPath = fileURLToPath(new URL("../skills/theon-factory/SKILL.md", import.meta.url));

// `theon.classifier`: missing/false → undefined (disabled), object with nonempty
// string provider/model → that pair, anything else → "invalid".
function parseClassifier(value) {
  if (value === undefined || value === false) return undefined;
  if (
    value !== null && typeof value === "object" && !Array.isArray(value) &&
    typeof value.provider === "string" && value.provider !== "" &&
    typeof value.model === "string" && value.model !== ""
  ) {
    return { provider: value.provider, model: value.model };
  }
  return "invalid";
}

const classifierToolName = "theon_classifier";

const classifierToolParameters = {
  type: "object",
  properties: {
    acceptance_criteria: { type: "string", description: "The brief's acceptance criteria, expected evidence and validation commands, verbatim." },
    worker_report: { type: "string", description: "The worker or reviewer completion summary." },
    diff_validation_summary: { type: "string", description: "The parent's own reading of the real diff and actual validation results." },
  },
  required: ["acceptance_criteria", "worker_report", "diff_validation_summary"],
  additionalProperties: false,
};

// The classifier API cannot return free-form gap text, so ask one typed question
// per criterion and turn each `gap` answer into a gap naming that criterion.
function splitAcceptanceCriteria(text) {
  const items = [];
  for (const line of text.split(/\r?\n/)) {
    const bullet = line.trim().match(/^(?:[-*+]|\d+[.)]|\[[ xX]\])\s+(.*)$/);
    if (bullet) items.push(bullet[1].trim());
    else if (items.length > 0 && line.trim() !== "") items[items.length - 1] += ` ${line.trim()}`;
  }
  if (items.length > 0) return items.filter(Boolean);
  const blocks = text.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return blocks.length > 0 ? blocks : [text.trim()];
}

function buildClassifierContext(input) {
  const criteria = splitAcceptanceCriteria(input.acceptance_criteria);
  const questions = {};
  criteria.forEach((criterion, index) => {
    questions[`criterion_${index + 1}`] = {
      type: "choice",
      instructions: `Is this acceptance criterion backed by concrete evidence in state.diff_validation_summary? Criterion: ${criterion}`,
      criteria: {
        met: "state.diff_validation_summary contains concrete evidence that satisfies this criterion.",
        gap: "state.diff_validation_summary lacks concrete evidence for this criterion, or contradicts it.",
      },
    };
  });
  return {
    state: {
      acceptance_criteria: input.acceptance_criteria,
      worker_report: input.worker_report,
      diff_validation_summary: input.diff_validation_summary,
    },
    questions,
    criteria,
  };
}

function classifierToolResult(status, { reason = null, model = null, complete = null, gaps = [], stopReason = null, errorMessage = null } = {}) {
  const details = { status, model, reason, complete, gaps, stopReason, errorMessage };
  return {
    content: [{ type: "text", text: JSON.stringify(details, null, 2) }],
    details,
    ...(status === "error" ? { isError: true } : {}),
  };
}

/** @param {import('@earendil-works/pi-coding-agent').ExtensionAPI} pi */
export default function theon(pi) {
  // Foreground children do not load ambient extensions; the async runner sets this marker.
  if (process.env.PI_SUBAGENT_CHILD === "1") return;

  const file = readFileSync(new URL("../instructions/orchestrator.md", import.meta.url), "utf8").trim();
  const start = file.indexOf(classifierStart);
  const end = file.indexOf(classifierEnd);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`instructions/orchestrator.md: missing ${classifierStart} or ${classifierEnd} marker`);
  }
  const head = file.slice(0, start).trim();
  const classifierTemplate = file.slice(start + classifierStart.length, end).trim();
  const tail = file.slice(end + classifierEnd.length).trim();
  let mode = "simple";
  const isEnabled = () => mode !== "off";
  const canDelegate = () => pi.getActiveTools().some((name) => name === "subagent" || name === "subagents_enable");
  const status = () => `Theon: ${mode}${isEnabled() && !canDelegate() ? ` — ${missingDependency}` : ""}`;
  const setClassifierToolActive = (active) => {
    const activeTools = pi.getActiveTools();
    const present = activeTools.includes(classifierToolName);
    if (active === present) return;
    pi.setActiveTools(active ? [...activeTools, classifierToolName] : activeTools.filter((name) => name !== classifierToolName));
  };

  pi.registerTool({
    name: classifierToolName,
    label: "Theon classifier",
    description: "Run Theon's advisory reconciler classifier check. The helper builds the classifier state and questions itself and resolves only the configured theon.classifier provider/model. Returns status ok with complete/gaps, skipped (disabled, off, invalid, or unavailable), or error (provider failure).",
    promptSnippet: "Run the advisory Theon reconciler classifier check with the configured model",
    promptGuidelines: ["Use theon_classifier before a final success claim after a worker/reviewer run; pass acceptance_criteria, worker_report, and diff_validation_summary."],
    parameters: classifierToolParameters,
    defaultActive: false,
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const input = {
        acceptance_criteria: typeof params?.acceptance_criteria === "string" ? params.acceptance_criteria.trim() : "",
        worker_report: typeof params?.worker_report === "string" ? params.worker_report.trim() : "",
        diff_validation_summary: typeof params?.diff_validation_summary === "string" ? params.diff_validation_summary.trim() : "",
      };
      if (!input.acceptance_criteria || !input.worker_report || !input.diff_validation_summary) {
        throw new Error("theon_classifier requires non-empty acceptance_criteria, worker_report, and diff_validation_summary.");
      }
      if (!isEnabled()) return classifierToolResult("skipped", { reason: "Theon is off." });
      const classifierValue = pi.getSettings()?.theon?.classifier;
      const classifier = parseClassifier(classifierValue);
      if (classifier === undefined) return classifierToolResult("skipped", { reason: "theon.classifier is not configured." });
      if (classifier === "invalid") {
        return classifierToolResult("skipped", {
          reason: `theon.classifier is invalid: ${JSON.stringify(classifierValue)}. Expected false or {"provider": "<provider>", "model": "<model-id>"}.`,
        });
      }
      const modelRef = { provider: classifier.provider, model: classifier.model };
      if (typeof ctx.modelRegistry?.getModelOfType !== "function" || typeof ctx.modelRegistry?.classify !== "function") {
        return classifierToolResult("skipped", { reason: "The installed Pi does not expose the classifier model API.", model: modelRef });
      }
      let model;
      try {
        model = ctx.modelRegistry.getModelOfType("classifier", classifier.provider, classifier.model);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        return classifierToolResult("error", {
          reason: `Classifier model resolution failed: ${errorMessage}`,
          model: modelRef,
          errorMessage,
        });
      }
      if (!model) {
        return classifierToolResult("skipped", {
          reason: `Configured classifier model "${classifier.provider}/${classifier.model}" is unavailable.`,
          model: modelRef,
        });
      }
      const { state, questions, criteria } = buildClassifierContext(input);
      let result;
      try {
        result = await ctx.modelRegistry.classify(model, { state, questions }, signal ? { signal } : undefined);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        return classifierToolResult("error", {
          reason: `Classifier call threw: ${errorMessage}`,
          model: modelRef,
          errorMessage,
        });
      }
      if (result.stopReason !== "stop") {
        return classifierToolResult("error", {
          reason: `Classifier call did not complete${result.errorMessage ? `: ${result.errorMessage}` : "."}`,
          model: modelRef,
          stopReason: result.stopReason,
          errorMessage: result.errorMessage ?? null,
        });
      }
      const gaps = [];
      for (const [index, criterion] of criteria.entries()) {
        const questionId = `criterion_${index + 1}`;
        const answer = result.answers?.[questionId];
        if (answer?.type !== "choice" || (answer.choice !== "met" && answer.choice !== "gap")) {
          return classifierToolResult("error", {
            reason: `Classifier returned no valid met/gap answer for ${questionId}.`,
            model: modelRef,
          });
        }
        if (answer.choice === "gap") {
          gaps.push(`${criterion} — missing evidence: state.diff_validation_summary has no concrete proof for this criterion, or contradicts it.`);
        }
      }
      return {
        ...classifierToolResult("ok", { model: modelRef, complete: gaps.length === 0, gaps }),
        usage: result.usage,
      };
    },
  });

  pi.on("session_start", (_event, ctx) => {
    mode = "simple";
    const classifier = parseClassifier(pi.getSettings()?.theon?.classifier);
    setClassifierToolActive(typeof classifier === "object");
    ctx.ui.notify(status(), canDelegate() ? "info" : "warning");
  });

  pi.registerCommand("theon", {
    description: "Orchestrierung: /theon on|simple|factory|off|status",
    handler: async (args, ctx) => {
      const input = args.trim() || "status";
      const requested = input === "on" ? "simple" : input;
      if (!["simple", "factory", "off", "status"].includes(requested)) {
        ctx.ui.notify("Verwendung: /theon on|simple|factory|off|status", "warning");
        return;
      }
      if (requested !== "status") {
        mode = requested;
        const classifier = isEnabled() ? parseClassifier(pi.getSettings()?.theon?.classifier) : undefined;
        setClassifierToolActive(isEnabled() && typeof classifier === "object");
      }
      ctx.ui.notify(status(), isEnabled() && !canDelegate() ? "warning" : "info");
    },
  });

  pi.on("before_agent_start", (event, ctx) => {
    if (!isEnabled()) {
      setClassifierToolActive(false);
      return;
    }
    const classifierValue = pi.getSettings()?.theon?.classifier;
    const classifier = parseClassifier(classifierValue);
    setClassifierToolActive(typeof classifier === "object");
    if (classifier === "invalid") {
      ctx.ui.notify(
        `theon.classifier ungültig: ${JSON.stringify(classifierValue)}. Erwartet: false oder {"provider": "<provider>", "model": "<model-id>"}. Der Klassifikator bleibt aus.`,
        "warning",
      );
    }
    const factorySection = mode === "factory"
      ? `Factory mode: use the shipped \`${factorySkillName}\` skill for this request. Read ${factorySkillPath} and follow its phases, gates and references; it is the authoritative workflow.`
      : "";
    const classifierSection = typeof classifier === "object"
      ? classifierTemplate.replaceAll("{{provider}}", classifier.provider).replaceAll("{{model}}", classifier.model)
      : "";
    const instructions = [head, factorySection, classifierSection, tail].filter(Boolean).join("\n\n");
    const prompt = `${instructions}\n\n${canDelegate()
      ? "Delegation: use the active subagent tool; if only subagents_enable is active, call it first and delegate on the next request."
      : `Delegation is unavailable. Tell the user: ${missingDependency} Do not claim delegation or implement directly while Theon is on. You may still read and plan.`}`;
    // Keep opaque prompt overrides intact, too; never replace another extension's text.
    if (event.systemPromptOptions.forceSystemPrompt !== undefined) {
      return { systemPrompt: `${event.systemPrompt}\n\n<pi_theon>\n${prompt}\n</pi_theon>` };
    }
    event.systemPromptOptions.sections.pi_theon = prompt;
  });

  pi.on("tool_call", (event) => {
    if (isEnabled() && (event.toolName === "edit" || event.toolName === "write")) {
      return { block: true, reason: "Theon: Änderungen an worker delegieren; /theon off erlaubt wieder direkte edit/write-Aufrufe." };
    }
  });
}
