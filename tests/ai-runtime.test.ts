import { test } from "node:test";
import assert from "node:assert/strict";

import { getClaudeRuntimeInfo } from "../src/lib/ai/claude-engine";

const ENV_KEYS = [
  "AI_GATEWAY_API_KEY",
  "ANTHROPIC_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "CLAUDE_MODEL",
  "GEMINI_MODEL",
] as const;

function withCleanEnv(overrides: Record<string, string | undefined>, fn: () => void) {
  const backup: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) {
    backup[key] = process.env[key];
    delete process.env[key];
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) process.env[k] = v;
  }
  try {
    fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (backup[key] === undefined) delete process.env[key];
      else process.env[key] = backup[key];
    }
  }
}

test("AI runtime falls back to local_heuristic when no API keys are set", () => {
  withCleanEnv({}, () => {
    const info = getClaudeRuntimeInfo();
    assert.equal(info.live, false);
    assert.equal(info.provider, "local_heuristic");
    assert.equal(info.engine, "local_heuristic");
  });
});

test("AI runtime auto-activates Google Gemini when only GEMINI_API_KEY is set", () => {
  withCleanEnv({ GEMINI_API_KEY: "gem-test" }, () => {
    const info = getClaudeRuntimeInfo("claude-sonnet-5-6");
    assert.equal(info.live, true);
    assert.equal(info.provider, "google_gemini");
    assert.equal(info.engine, "gemini");
    assert.equal(info.modelId, "gemini-4-hydrogen");
  });

  withCleanEnv({ GOOGLE_GENERATIVE_AI_API_KEY: "goog-test", GEMINI_MODEL: "gemini-3.8-flash" }, () => {
    const info = getClaudeRuntimeInfo();
    assert.equal(info.provider, "google_gemini");
    assert.equal(info.modelId, "gemini-3.8-flash");
  });
});

test("AI runtime routes explicit Gemini and Claude models cleanly", () => {
  withCleanEnv({ GEMINI_API_KEY: "gem-test", ANTHROPIC_API_KEY: "ant-test" }, () => {
    const gem = getClaudeRuntimeInfo("gemini-4-hydrogen");
    assert.equal(gem.provider, "google_gemini");
    assert.equal(gem.engine, "gemini");
    assert.equal(gem.modelId, "gemini-4-hydrogen");

    const cld = getClaudeRuntimeInfo("claude-sonnet-5-6");
    assert.equal(cld.provider, "anthropic_direct");
    assert.equal(cld.engine, "claude");
    assert.equal(cld.modelId, "claude-sonnet-5-6");
  });

  withCleanEnv({ AI_GATEWAY_API_KEY: "gw-test" }, () => {
    const gem = getClaudeRuntimeInfo("gemini-2.5-flash");
    assert.equal(gem.provider, "vercel_ai_gateway");
    assert.equal(gem.engine, "gemini");

    const cld = getClaudeRuntimeInfo("claude-sonnet-5-6");
    assert.equal(cld.provider, "vercel_ai_gateway");
    assert.equal(cld.engine, "claude");
  });
});
