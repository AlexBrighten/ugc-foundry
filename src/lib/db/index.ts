import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let dbInstance: DatabaseSync | null = null;
let dbResolvedPath: string | null = null;

export function getDbPath(): string {
  const custom = process.env.UGC_DB_PATH?.trim();
  if (custom) return path.resolve(custom);
  return path.resolve(process.cwd(), "data", "ugc-foundry.db");
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#10b981',
      one_liner TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      product_type TEXT NOT NULL DEFAULT 'B2C',
      business_model TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      aov REAL NOT NULL DEFAULT 0,
      gross_margin_pct REAL NOT NULL DEFAULT 70,
      target_cpa REAL NOT NULL DEFAULT 0,
      hard_floor_cpa REAL NOT NULL DEFAULT 0,
      target_roas REAL NOT NULL DEFAULT 2.5,
      hard_floor_roas REAL NOT NULL DEFAULT 1.5,
      monthly_budget REAL NOT NULL DEFAULT 0,
      daily_budget REAL NOT NULL DEFAULT 0,
      primary_platform TEXT NOT NULL DEFAULT 'instagram_reels',
      landing_page_url TEXT NOT NULL DEFAULT '',
      approved_cta TEXT NOT NULL DEFAULT '',
      account_state TEXT NOT NULL DEFAULT 'exploration',
      target_audience TEXT NOT NULL DEFAULT '',
      segments_json TEXT NOT NULL DEFAULT '[]',
      jtbd_json TEXT NOT NULL DEFAULT '[]',
      core_problem TEXT NOT NULL DEFAULT '',
      alternatives_fall_short_json TEXT NOT NULL DEFAULT '[]',
      emotional_tension TEXT NOT NULL DEFAULT '',
      differentiators_json TEXT NOT NULL DEFAULT '[]',
      direct_competitors_json TEXT NOT NULL DEFAULT '[]',
      anti_persona TEXT NOT NULL DEFAULT '',
      objections_json TEXT NOT NULL DEFAULT '[]',
      customer_phrases_use_json TEXT NOT NULL DEFAULT '[]',
      words_to_avoid_json TEXT NOT NULL DEFAULT '[]',
      terms_we_own_json TEXT NOT NULL DEFAULT '[]',
      voice_attributes_json TEXT NOT NULL DEFAULT '[]',
      tone_social TEXT NOT NULL DEFAULT '',
      compliance_notes TEXT NOT NULL DEFAULT '',
      proof_points_json TEXT NOT NULL DEFAULT '[]',
      conversion_action TEXT NOT NULL DEFAULT 'purchase',
      doc_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grounded_inputs (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      source_label TEXT NOT NULL,
      content TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ugc_hooks (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      parent_hook_id TEXT,
      generation INTEGER NOT NULL DEFAULT 1,
      mutation_axis TEXT NOT NULL DEFAULT 'none',
      mutation_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      platform TEXT NOT NULL DEFAULT 'instagram_reels',
      format_id TEXT NOT NULL,
      format_tier TEXT NOT NULL DEFAULT 'A',
      production_tier TEXT NOT NULL DEFAULT 'T2',
      evidence_tier INTEGER NOT NULL DEFAULT 2,
      segment TEXT NOT NULL DEFAULT '',
      motivation TEXT NOT NULL DEFAULT '',
      angle_category TEXT NOT NULL DEFAULT '',
      opening_move TEXT NOT NULL DEFAULT 'relatability_pov',
      source_ref_id TEXT,
      source_quote TEXT NOT NULL DEFAULT '',
      visual_action TEXT NOT NULL,
      spoken_line TEXT NOT NULL,
      caption_text TEXT NOT NULL,
      on_ramp_script TEXT NOT NULL DEFAULT '',
      full_script TEXT NOT NULL DEFAULT '',
      cta_line TEXT NOT NULL DEFAULT '',
      storyboard_json TEXT NOT NULL DEFAULT '[]',
      test_hypothesis TEXT NOT NULL DEFAULT '',
      ftc_disclosure TEXT NOT NULL DEFAULT '',
      primary_metric TEXT NOT NULL DEFAULT 'thumbstopRate',
      lint_score INTEGER NOT NULL DEFAULT 100,
      lint_issues_json TEXT NOT NULL DEFAULT '[]',
      discard_reason TEXT,
      failure_stage TEXT,
      retired_pattern_key TEXT,
      generated_by TEXT NOT NULL DEFAULT 'local_heuristic',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS metric_snapshots (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      hook_id TEXT NOT NULL,
      window_start TEXT NOT NULL,
      window_end TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'instagram_reels',
      spend REAL NOT NULL DEFAULT 0,
      impressions INTEGER NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      views_3s INTEGER NOT NULL DEFAULT 0,
      views_15s INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      landing_views INTEGER NOT NULL DEFAULT 0,
      add_to_carts INTEGER NOT NULL DEFAULT 0,
      purchases INTEGER NOT NULL DEFAULT 0,
      revenue REAL NOT NULL DEFAULT 0,
      refunds REAL NOT NULL DEFAULT 0,
      frequency REAL NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (hook_id) REFERENCES ugc_hooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS experiments (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      name TEXT NOT NULL,
      hypothesis TEXT NOT NULL,
      axis_tested TEXT NOT NULL,
      primary_metric TEXT NOT NULL DEFAULT 'thumbstopRate',
      guardrail_metric TEXT NOT NULL DEFAULT 'CPA <= target CPA',
      baseline_rate REAL NOT NULL DEFAULT 0.25,
      mde_relative REAL NOT NULL DEFAULT 0.2,
      alpha REAL NOT NULL DEFAULT 0.05,
      power REAL NOT NULL DEFAULT 0.8,
      required_sample_per_variant INTEGER NOT NULL DEFAULT 0,
      daily_traffic INTEGER NOT NULL DEFAULT 2000,
      exposure_fraction REAL NOT NULL DEFAULT 1,
      estimated_days INTEGER NOT NULL DEFAULT 14,
      ice_impact INTEGER NOT NULL DEFAULT 7,
      ice_confidence INTEGER NOT NULL DEFAULT 6,
      ice_ease INTEGER NOT NULL DEFAULT 8,
      ice_score REAL NOT NULL DEFAULT 7,
      status TEXT NOT NULL DEFAULT 'running',
      winning_variant_id TEXT,
      conclusion_summary TEXT,
      created_at TEXT NOT NULL,
      concluded_at TEXT,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS experiment_variants (
      id TEXT PRIMARY KEY,
      experiment_id TEXT NOT NULL,
      hook_id TEXT NOT NULL,
      label TEXT NOT NULL,
      is_control INTEGER NOT NULL DEFAULT 0,
      allocation_pct REAL NOT NULL DEFAULT 50,
      FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE,
      FOREIGN KEY (hook_id) REFERENCES ugc_hooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS evolution_runs (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      engine TEXT NOT NULL,
      evaluated_count INTEGER NOT NULL DEFAULT 0,
      discarded_hook_ids_json TEXT NOT NULL DEFAULT '[]',
      winner_hook_ids_json TEXT NOT NULL DEFAULT '[]',
      created_hook_ids_json TEXT NOT NULL DEFAULT '[]',
      summary TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learnings (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      learning TEXT NOT NULL,
      evidence TEXT NOT NULL,
      applies_to TEXT NOT NULL DEFAULT 'UGC & paid creative',
      status TEXT NOT NULL DEFAULT 'active',
      retire_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS changelog (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      doc_version INTEGER NOT NULL,
      date TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mcp_logs (
      id TEXT PRIMARY KEY,
      tool_name TEXT NOT NULL,
      transport TEXT NOT NULL,
      product_id TEXT,
      status TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      claude_model TEXT NOT NULL DEFAULT 'claude-sonnet-5-6',
      kill_switch_active INTEGER NOT NULL DEFAULT 0,
      require_approval_for_tier2 INTEGER NOT NULL DEFAULT 1,
      min_impressions_to_judge INTEGER NOT NULL DEFAULT 1000,
      max_iterations_per_run INTEGER NOT NULL DEFAULT 3,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS geelark_profiles (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      phone_id TEXT NOT NULL UNIQUE,
      phone_name TEXT NOT NULL DEFAULT '',
      proxy_region TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_synced_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS geelark_tasks (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      hook_id TEXT NOT NULL,
      phone_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      endpoint_path TEXT NOT NULL DEFAULT '',
      task_id TEXT,
      trace_id TEXT NOT NULL,
      resource_url TEXT NOT NULL DEFAULT '',
      width INTEGER,
      height INTEGER,
      codec TEXT,
      file_size_bytes INTEGER,
      duration_sec REAL,
      caption TEXT NOT NULL DEFAULT '',
      ftc_disclosure TEXT NOT NULL DEFAULT '',
      scheduled_at TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      dry_run INTEGER NOT NULL DEFAULT 1,
      last_error TEXT,
      raw_response_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (hook_id) REFERENCES ugc_hooks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_inputs_product ON grounded_inputs(product_id);
    CREATE INDEX IF NOT EXISTS idx_hooks_product ON ugc_hooks(product_id);
    CREATE INDEX IF NOT EXISTS idx_hooks_status ON ugc_hooks(product_id, status);
    CREATE INDEX IF NOT EXISTS idx_metrics_hook ON metric_snapshots(hook_id);
    CREATE INDEX IF NOT EXISTS idx_metrics_product ON metric_snapshots(product_id);
    CREATE INDEX IF NOT EXISTS idx_exp_product ON experiments(product_id);
    CREATE INDEX IF NOT EXISTS idx_learnings_product ON learnings(product_id);
    CREATE INDEX IF NOT EXISTS idx_geelark_profiles_product ON geelark_profiles(product_id);
    CREATE INDEX IF NOT EXISTS idx_geelark_tasks_product ON geelark_tasks(product_id);
    CREATE INDEX IF NOT EXISTS idx_geelark_tasks_hook ON geelark_tasks(hook_id);
    CREATE INDEX IF NOT EXISTS idx_geelark_tasks_task_id ON geelark_tasks(task_id);
  `);

  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO app_settings (id, claude_model, kill_switch_active, require_approval_for_tier2, min_impressions_to_judge, max_iterations_per_run, updated_at)
    VALUES (1, ?, 0, 1, 1000, 3, ?)
  `).run(process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-6", now);
}

export function getDb(): DatabaseSync {
  const target = getDbPath();
  if (dbInstance && dbResolvedPath === target) return dbInstance;
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors during path switch
    }
  }
  const dir = path.dirname(target);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(target);
  initSchema(db);
  dbInstance = db;
  dbResolvedPath = target;
  return db;
}

export function resetDbConnectionForTests() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
  }
  dbInstance = null;
  dbResolvedPath = null;
}
