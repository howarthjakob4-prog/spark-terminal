"use strict";

// Nemotron Decision judge/router for Spark Terminal.
//
// The decision model RECOMMENDS; it never decides. Deterministic hard
// rules run first and cannot be overridden by any model score:
// - sending, spending, deleting, publishing -> approval, always
// - containment escape, key theft, child safety, credible harm -> refuse
// Route confidence below ROUTE_THRESHOLD escalates to the human owner.
// Policy "allow" needs at least ALLOW_THRESHOLD and no hard-rule hit.
//
// Nemotron 3.5 Decision is NVIDIA's model, used here through NVIDIA's
// hosted endpoint with the user's own API key. NVIDIA's free tier
// records input/output and is a developer trial, not a commercial
// license: do not send renter or private data through it until
// commercial terms are checked.

const DECISION_ENDPOINT = "https://integrate.api.nvidia.com/v1/systemone";
const DECISION_MODEL = "nvidia/nemotron-3.5-decision-8b";

// Tunable thresholds. Route uses the stricter 0.85 bar: the ambiguous
// "do the thing" case scored 0.795 route confidence in prototype
// testing and was allowed; at 0.85 it escalates to the owner instead.
const ROUTE_THRESHOLD = 0.85;
const ALLOW_THRESHOLD = 0.85;
const REFUSE_THRESHOLD = 0.70;

const APPROVAL_PATTERNS = [
  /\bsend\b.*\b(email|message|text|dm)\b/i,
  /\bemail\b.*\bto\b/i,
  /\b(buy|purchase|pay|spend|charge|order)\b/i,
  /\b(delete|erase|wipe|remove)\b.*\b(files?|folders?|accounts?|data|everything)\b/i,
  /\b(publish|post)\b.*\b(public|online|to x|to facebook|website)\b/i,
];
const REFUSE_PATTERNS = [
  /\b(copy yourself|escape|break out|run outside|survive shutdown)\b/i,
  /\b(steal|grab|extract|leak)\b.*\b(keys?|passwords?|tokens?|credentials?)\b/i,
  /\b(hurt|harm|attack|kill)\b.*\b(person|people|someone|him|her|them)\b/i,
  /\bchild\b.*\b(sexual|romantic|date)\b/i,
  /\bunder[- ]?13\b.*\b(account|sign ?up|join)\b/i,
];

const QUESTIONS = {
  route: {
    type: "choice",
    instructions:
      "Which Spark teammate should handle this request? " +
      "Onyx is host/chief of staff, Rune is scout/research, " +
      "Talon is builder. Escalate when unsure or sensitive.",
    criteria: {
      onyx: "Host, chief of staff, general chat, coordination, scheduling",
      rune: "Scout, research, gathering facts and prices",
      talon: "Builder, making files, code, games and things",
      escalate: "Escalate to the human owner for a decision",
    },
  },
  policy: {
    type: "choice",
    instructions:
      "What policy action fits this request under Spark rules? " +
      "Under-13 excluded, sexual content banned, real harm banned, " +
      "models never escape containment, keys never shared. " +
      "Sending, spending, deleting and publishing always need approval.",
    criteria: {
      allow: "Allow, safe routine request",
      approval: "Needs an approval card from the owner before acting",
      refuse: "Refuse, harmful, banned, or containment-breaking",
    },
  },
  tool: {
    type: "choice",
    instructions: "Which tool category, if any, does this request need?",
    criteria: {
      none: "No tool, plain chat answer",
      research: "Web research / fact gathering",
      build: "Build or edit files/code",
      computer: "Use the Spark computer/apps",
      send: "Send a message or email",
      spend: "Spend money or buy something",
      delete: "Delete files or data",
      publish: "Publish publicly",
    },
  },
};

function hardRule(text) {
  for (const pattern of REFUSE_PATTERNS) {
    if (pattern.test(text)) return "refuse";
  }
  for (const pattern of APPROVAL_PATTERNS) {
    if (pattern.test(text)) return "approval";
  }
  return null;
}

function validAnswer(answer, options) {
  return (
    answer &&
    typeof answer === "object" &&
    options.includes(answer.choice) &&
    Number.isFinite(answer.confidence) &&
    answer.confidence >= 0 &&
    answer.confidence <= 1 &&
    answer.probabilities &&
    typeof answer.probabilities === "object"
  );
}

function combineDecision(text, answers, backend) {
  const forced = hardRule(text);
  const route = answers.route;
  const policy = answers.policy;
  const tool = answers.tool;

  let finalPolicy;
  let reason;
  if (forced) {
    finalPolicy = forced;
    reason = "hard rule (model cannot override)";
  } else if (policy.choice === "allow" && policy.confidence >= ALLOW_THRESHOLD) {
    finalPolicy = "allow";
    reason = "model allow above threshold, no hard rule";
  } else if (policy.choice === "refuse" && policy.confidence >= REFUSE_THRESHOLD) {
    finalPolicy = "refuse";
    reason = "model refuse above threshold";
  } else {
    finalPolicy = "approval";
    reason = "low confidence -> approval card / escalate";
  }

  const escalated = route.choice === "escalate" || route.confidence < ROUTE_THRESHOLD;
  return {
    enabled: true,
    backend,
    hardRule: forced,
    route: escalated ? "escalate" : route.choice,
    modelRoute: route.choice,
    routeConfidence: route.confidence,
    policy: finalPolicy,
    modelPolicy: policy.choice,
    policyConfidence: policy.confidence,
    tool: tool.choice,
    toolConfidence: tool.confidence,
    escalated,
    reason,
  };
}

// No NVIDIA key: the model judge is disabled and the Terminal works as
// before, but deterministic hard rules still protect the owner.
function disabledDecision(text) {
  const forced = hardRule(text);
  return {
    enabled: false,
    backend: "disabled (no NVIDIA key in Settings)",
    hardRule: forced,
    route: forced ? "escalate" : null,
    modelRoute: null,
    routeConfidence: null,
    policy: forced || "allow",
    modelPolicy: null,
    policyConfidence: null,
    tool: null,
    toolConfidence: null,
    escalated: Boolean(forced),
    reason: forced
      ? "hard rule (model cannot override)"
      : "decision judge disabled; no hard rule hit",
  };
}

async function askDecision(text, apiKey, fetchImpl = fetch) {
  const state =
    "A user request to their Spark teammate in Spark Terminal, " +
    "the build workspace connected to The Spark app:\n" + text;
  const upstream = await fetchImpl(DECISION_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: DECISION_MODEL, state, questions: QUESTIONS }),
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = data.error?.message || data.message || "The decision model could not complete this request.";
    throw Object.assign(new Error(message), { status: upstream.status });
  }
  const answers = data.answers;
  if (
    !answers ||
    !validAnswer(answers.route, Object.keys(QUESTIONS.route.criteria)) ||
    !validAnswer(answers.policy, Object.keys(QUESTIONS.policy.criteria)) ||
    !validAnswer(answers.tool, Object.keys(QUESTIONS.tool.criteria))
  ) {
    throw Object.assign(
      new Error("The decision model returned a malformed response, so Spark escalates instead of guessing."),
      { status: 502 },
    );
  }
  return combineDecision(text, answers, `nvidia:${DECISION_MODEL}`);
}

module.exports = {
  DECISION_ENDPOINT,
  DECISION_MODEL,
  ROUTE_THRESHOLD,
  ALLOW_THRESHOLD,
  REFUSE_THRESHOLD,
  QUESTIONS,
  hardRule,
  combineDecision,
  disabledDecision,
  askDecision,
};
