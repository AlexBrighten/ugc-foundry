import type { LintIssue, LintReport, Platform } from "@/lib/types";
import { PLATFORM_SPECS } from "@/lib/marketing/catalog";

/**
 * Copy linter derived from marketingskills/skills/copywriting/references/ai-tells.md
 * and skills/ad-creative/SKILL.md.
 */
const BAN_PATTERNS: { rule: string; regex: RegExp; suggestion: string }[] = [
  {
    rule: "Contrast reveal (negative parallelism)",
    regex: /\b(it'?s not|this isn'?t|not because|not just)\b[^.?!\n]{1,60}[.,]\s*(it'?s|this is|because|but)\b/i,
    suggestion: "State the real claim directly with its concrete reason instead of negating an assumption.",
  },
  {
    rule: "Negation list",
    regex: /\b(no|zero|without)\s+[\w\s]{1,20},\s*(no|zero|without)\s+[\w\s]{1,20}/i,
    suggestion: "Replace stacked negations with what actually happens. Keep at most one plain absence.",
  },
  {
    rule: "Self-answered rhetorical question",
    regex: /\b(the result|the best part|the catch|why does this matter|want to know the secret)\?\s/i,
    suggestion: "Delete the label question and state the payoff directly.",
  },
  {
    rule: "Colon reveal",
    regex: /\b(the best part|here'?s the secret|here'?s the thing|one word|the truth)\s*:/i,
    suggestion: "Write it as a plain sentence without the drumroll.",
  },
  {
    rule: "Em dash in short copy",
    regex: /—/,
    suggestion: "Replace em dashes with a period, comma, or line break in ad hooks and social copy.",
  },
  {
    rule: "Hook slop",
    regex: /^(stop scrolling|here'?s what nobody tells you|wait till the end|don'?t scroll)\b/i,
    suggestion: "Open with a situation, receipt, or question specific to the buyer instead of generic scroll-bait.",
  },
  {
    rule: "CTA slop",
    regex: /\b(get started today|join thousands of happy customers|unlock your potential|take it to the next level)\b/i,
    suggestion: "Name the exact action and what the buyer receives.",
  },
  {
    rule: "Stock marketing phrase",
    regex: /\b(say goodbye to|reimagined|redefined|game[- ]changer|this changes everything|effortless|in just a few clicks|all-in-one|everything you need)\b/i,
    suggestion: "Swap for a measurable fact, step count, or concrete before/after.",
  },
  {
    rule: "Throat-clearing opener",
    regex: /^(in today'?s fast-paced|let me be clear|when it comes to|imagine never)\b/i,
    suggestion: "Cut the setup and start with the customer's moment or problem.",
  },
  {
    rule: "Banned AI vocabulary",
    regex: /\b(delve|tapestry|testament to|realm|embark|beacon|multifaceted|paradigm|synergy|myriad|plethora|meticulous|intricate|utilize|leverage|supercharge|turbocharge|ever-evolving landscape)\b/i,
    suggestion: "Use plain spoken buyer language instead of inflated filler words.",
  },
  {
    rule: "Weasel source",
    regex: /\b(experts agree|studies show|scientists say|trusted by industry leaders)\b/i,
    suggestion: "Cite the named source or review, or cut the claim.",
  },
];

const CAP_WORDS = [
  "seamless",
  "robust",
  "streamline",
  "empower",
  "elevate",
  "unlock",
  "unleash",
  "harness",
  "foster",
  "enhance",
  "optimize",
  "cutting-edge",
  "innovative",
  "revolutionary",
  "transformative",
  "holistic",
  "comprehensive",
  "pivotal",
  "crucial",
  "vital",
  "powerful",
  "next-level",
  "world-class",
  "best-in-class",
];

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !["the", "and", "for", "that", "this", "with", "you", "your", "was", "are", "but", "not"].includes(w))
  );
}

function tokenOverlap(a: Set<string>, b: Set<string>): { jaccard: number; containment: number } {
  if (a.size === 0 || b.size === 0) return { jaccard: 0, containment: 0 };
  let inter = 0;
  for (const token of a) {
    if (b.has(token)) inter++;
  }
  const union = a.size + b.size - inter;
  const minSize = Math.min(a.size, b.size);
  return {
    jaccard: union === 0 ? 0 : inter / union,
    containment: minSize === 0 ? 0 : inter / minSize,
  };
}

export function lintCopyText(
  text: string,
  options?: { bannedBrandWords?: string[]; fieldLabel?: string }
): LintIssue[] {
  const issues: LintIssue[] = [];
  const trimmed = text.trim();
  if (!trimmed) return issues;

  for (const rule of BAN_PATTERNS) {
    const match = trimmed.match(rule.regex);
    if (match) {
      issues.push({
        severity: "ban",
        rule: options?.fieldLabel ? `${options.fieldLabel}: ${rule.rule}` : rule.rule,
        excerpt: match[0].slice(0, 60),
        suggestion: rule.suggestion,
      });
    }
  }

  const lower = trimmed.toLowerCase();
  const capHits = CAP_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(lower));
  if (capHits.length >= 2) {
    issues.push({
      severity: "cap",
      rule: "Stacked AI filler words",
      excerpt: capHits.join(", "),
      suggestion: "Replace abstract adjectives with concrete facts from customer reviews.",
    });
  }

  if (/[!?]{2,}/.test(trimmed)) {
    issues.push({
      severity: "cap",
      rule: "Hype punctuation",
      excerpt: trimmed.match(/[!?]{2,}/)?.[0] ?? "?!",
      suggestion: "Use single, calm punctuation so the claim reads like a real person.",
    });
  }

  for (const banned of options?.bannedBrandWords ?? []) {
    const clean = banned.trim();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(trimmed)) {
      issues.push({
        severity: "ban",
        rule: "Brand never-use word",
        excerpt: clean,
        suggestion: `Remove "${clean}" per product brand voice rules.`,
      });
    }
  }

  return issues;
}

export function lintHookComponents(input: {
  visualAction: string;
  spokenLine: string;
  captionText: string;
  ctaLine: string;
  onRampScript?: string;
  platform: Platform;
  bannedBrandWords?: string[];
  approvedCta?: string;
}): LintReport {
  const issues: LintIssue[] = [
    ...lintCopyText(input.spokenLine, { bannedBrandWords: input.bannedBrandWords, fieldLabel: "Spoken" }),
    ...lintCopyText(input.captionText, { bannedBrandWords: input.bannedBrandWords, fieldLabel: "Caption" }),
    ...lintCopyText(input.ctaLine, { bannedBrandWords: input.bannedBrandWords, fieldLabel: "CTA" }),
    ...(input.onRampScript
      ? lintCopyText(input.onRampScript, { bannedBrandWords: input.bannedBrandWords, fieldLabel: "On-ramp" })
      : []),
  ];

  // Three-component no-duplication check (per hook-system.md)
  const spokenTokens = tokenize(input.spokenLine);
  const captionTokens = tokenize(input.captionText);
  const { jaccard, containment } = tokenOverlap(spokenTokens, captionTokens);
  if (jaccard >= 0.55 || (captionTokens.size >= 2 && containment >= 0.75)) {
    const pct = Math.round(Math.max(jaccard, containment) * 100);
    issues.push({
      severity: "duplication",
      rule: "Spoken & caption duplicate each other",
      excerpt: `${pct}% word overlap`,
      suggestion: "Split the work: let the caption anchor the claim or receipt while the spoken line opens the loop.",
    });
  }

  // Platform caption character spec check
  const spec = PLATFORM_SPECS[input.platform];
  if (input.captionText.length > spec.captionMax) {
    issues.push({
      severity: "spec",
      rule: `Caption exceeds ${spec.label} limit`,
      excerpt: `${input.captionText.length}/${spec.captionMax} chars`,
      suggestion: `Trim caption under ${spec.captionRecommended} chars so it stays readable in the safe zone.`,
    });
  } else if (input.captionText.length > spec.captionRecommended && input.platform === "tiktok") {
    issues.push({
      severity: "spec",
      rule: "Caption above TikTok recommended length",
      excerpt: `${input.captionText.length}/${spec.captionRecommended} chars`,
      suggestion: "Shorten on-screen hook overlay for 1-second sound-off scanning.",
    });
  }

  // Approved CTA exactness check (per ad-creative/SKILL.md)
  if (
    input.approvedCta &&
    input.approvedCta.trim().length > 0 &&
    !input.ctaLine.toLowerCase().includes(input.approvedCta.trim().toLowerCase())
  ) {
    issues.push({
      severity: "spec",
      rule: "Approved CTA missing verbatim",
      excerpt: input.ctaLine.slice(0, 50),
      suggestion: `Use approved CTA verbatim: "${input.approvedCta.trim()}".`,
    });
  }

  const penalty = issues.reduce((acc, issue) => {
    if (issue.severity === "ban") return acc + 20;
    if (issue.severity === "duplication") return acc + 18;
    if (issue.severity === "spec") return acc + 10;
    return acc + 8;
  }, 0);

  const score = Math.max(0, 100 - penalty);
  const hasHardBan = issues.some((i) => i.severity === "ban" || i.severity === "duplication");

  return {
    score,
    passed: !hasHardBan && score >= 75,
    issues,
  };
}
