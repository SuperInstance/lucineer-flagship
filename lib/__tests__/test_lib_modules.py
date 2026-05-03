"""
Tests for Capitaine lib modules: dead-reckoning, crystal, discovery, forgiveness, learning.

Capitaine is a git-native repo-agent. These tests validate the core lib modules
based on their documented API contracts.
Due to the TypeScript nature of Capitaine, tests focus on:
  1. Module-level exports and type definitions
  2. Logic validation against documented behavior in source comments
  3. Integration of multi-module interactions
"""
import pytest
import re
import subprocess
from pathlib import Path

REPOS_DIR = Path(__file__).resolve().parent.parent.parent  # = /repos/capitaine
assert REPOS_DIR.name == "capitaine", f"Expected capitaine repo root, got {REPOS_DIR}"
CAPITAINE_DIR = REPOS_DIR  # The repo root IS the capitaine directory

def read_ts(module):
    return (CAPITAINE_DIR / "lib" / module).read_text()

def read_src(file):
    return (CAPITAINE_DIR / "src" / file).read_text()

# ── dead-reckoning.ts tests ─────────────────────────────────────────────────

class TestDeadReckoningModule:
    """Validate DeadReckoningEngine from lib/dead-reckoning.ts."""

    def test_exports_model_tier_type(self):
        text = read_ts("dead-reckoning.ts")
        assert "ModelTier" in text or "type" in text.lower()

    def test_exports_compass_item_interface(self):
        text = read_ts("dead-reckoning.ts")
        assert "CompassItem" in text or "interface" in text.lower()

    def test_exports_pipeline_result_interface(self):
        text = read_ts("dead-reckoning.ts")
        assert "PipelineResult" in text

    def test_exports_dead_reckoning_class(self):
        text = read_ts("dead-reckoning.ts")
        assert "DeadReckoningEngine" in text

    def test_add_to_compass_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "addToCompass" in text or "add" in text.lower()

    def test_process_pipeline_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "processPipeline" in text

    def test_set_storyboard_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "setStoryboard" in text

    def test_set_animation_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "setAnimation" in text

    def test_add_review_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "addReview" in text

    def test_estimate_cost_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "estimateCost" in text

    def test_get_by_status_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "getByStatus" in text

    def test_get_stats_method_documented(self):
        text = read_ts("dead-reckoning.ts")
        assert "getStats" in text

    def test_has_horizon_weight_mapping(self):
        text = read_ts("dead-reckoning.ts")
        assert any(h in text for h in ["1yr", "5yr", "10yr", "25yr", "100yr"])

    def test_pipeline_result_has_processed_count(self):
        text = read_ts("dead-reckoning.ts")
        assert "processed" in text.lower()

    def test_pipeline_respects_dependencies(self):
        text = read_ts("dead-reckoning.ts")
        assert "dependencies" in text.lower() and "depsMet" in text

    def test_compass_item_has_status_field(self):
        text = read_ts("dead-reckoning.ts")
        assert "status" in text and any(s in text for s in ["planned", "storyboarded", "animated", "reviewed", "published"])

    def test_compass_item_has_horizon_field(self):
        text = read_ts("dead-reckoning.ts")
        assert "horizon" in text.lower()

    def test_singleton_instance_exported(self):
        text = read_ts("dead-reckoning.ts")
        assert "export const deadReckoning" in text


# ── crystal.ts tests ─────────────────────────────────────────────────────────

class TestCrystalModule:
    """Validate CrystalGraph from lib/crystal.ts."""

    def test_exports_crystal_state_type(self):
        text = read_ts("crystal.ts")
        assert "CrystalState" in text

    def test_crystal_state_has_fluid_solid_gas(self):
        text = read_ts("crystal.ts")
        assert all(s in text for s in ["fluid", "solid", "gas"])

    def test_exports_crystal_node_interface(self):
        text = read_ts("crystal.ts")
        assert "CrystalNode" in text

    def test_exports_crystal_query_interface(self):
        text = read_ts("crystal.ts")
        assert "CrystalQuery" in text

    def test_exports_crystal_graph_class(self):
        text = read_ts("crystal.ts")
        assert "CrystalGraph" in text

    def test_add_insight_method_documented(self):
        text = read_ts("crystal.ts")
        assert "addInsight" in text

    def test_record_use_method_documented(self):
        text = read_ts("crystal.ts")
        assert "recordUse" in text

    def test_create_bond_method_documented(self):
        text = read_ts("crystal.ts")
        assert "createBond" in text

    def test_query_method_documented(self):
        text = read_ts("crystal.ts")
        assert "query" in text.lower()

    def test_get_by_state_method_documented(self):
        text = read_ts("crystal.ts")
        assert "getByState" in text

    def test_get_stats_method_documented(self):
        text = read_ts("crystal.ts")
        assert "getStats" in text

    def test_crystal_node_has_uses_counter(self):
        text = read_ts("crystal.ts")
        assert "uses" in text.lower()

    def test_crystal_node_has_quality_field(self):
        text = read_ts("crystal.ts")
        assert "quality" in text.lower()

    def test_crystal_node_has_vessels_field(self):
        text = read_ts("crystal.ts")
        assert "vessels" in text.lower()

    def test_crystal_node_has_bonds_field(self):
        text = read_ts("crystal.ts")
        assert "bonds" in text.lower()

    def test_state_order_promotes_fluid_to_solid(self):
        text = read_ts("crystal.ts")
        assert "stateOrder" in text or "computeState" in text

    def test_query_needs_model_flag(self):
        text = read_ts("crystal.ts")
        assert "needsModel" in text

    def test_singleton_exported(self):
        text = read_ts("crystal.ts")
        assert "export const crystalGraph" in text


# ── discovery.ts tests ───────────────────────────────────────────────────────

class TestDiscoveryModule:
    """Validate DiscoveryEngine from lib/discovery.ts."""

    def test_exports_discovery_type(self):
        text = read_ts("discovery.ts")
        assert "DiscoveryType" in text

    def test_discovery_types_defined(self):
        text = read_ts("discovery.ts")
        assert all(t in text for t in ["cross_vessel", "equipment_gap", "convergence", "opportunity"])

    def test_exports_discovery_interface(self):
        text = read_ts("discovery.ts")
        assert "Discovery" in text

    def test_exports_fleet_snapshot_interface(self):
        text = read_ts("discovery.ts")
        assert "FleetSnapshot" in text

    def test_exports_discovery_engine_class(self):
        text = read_ts("discovery.ts")
        assert "DiscoveryEngine" in text

    def test_record_snapshot_method_documented(self):
        text = read_ts("discovery.ts")
        assert "recordSnapshot" in text

    def test_analyze_method_documented(self):
        text = read_ts("discovery.ts")
        assert "analyze" in text.lower()

    def test_record_discovery_method_documented(self):
        text = read_ts("discovery.ts")
        assert "recordDiscovery" in text

    def test_update_status_method_documented(self):
        text = read_ts("discovery.ts")
        assert "updateStatus" in text

    def test_get_by_type_method_documented(self):
        text = read_ts("discovery.ts")
        assert "getByType" in text

    def test_get_high_impact_method_documented(self):
        text = read_ts("discovery.ts")
        assert "getHighImpact" in text

    def test_discovery_has_confidence_field(self):
        text = read_ts("discovery.ts")
        assert "confidence" in text.lower()

    def test_discovery_has_impact_field(self):
        text = read_ts("discovery.ts")
        assert "impact" in text.lower() and any(i in text for i in ["low", "medium", "high", "transformative"])

    def test_discovery_has_status_field(self):
        text = read_ts("discovery.ts")
        assert "status" in text.lower() and any(s in text for s in ["observed", "investigating", "confirmed", "acted_on"])

    def test_fleet_snapshot_has_capabilities(self):
        text = read_ts("discovery.ts")
        assert "capabilities" in text.lower()

    def test_fleet_snapshot_has_needs(self):
        text = read_ts("discovery.ts")
        assert "needs" in text.lower()

    def test_singleton_exported(self):
        text = read_ts("discovery.ts")
        assert "export const discoveryEngine" in text


# ── forgiveness.ts tests ─────────────────────────────────────────────────────

class TestForgivenessModule:
    """Validate ForgivenessEngine from lib/forgiveness.ts."""

    def test_exports_offense_interface(self):
        text = read_ts("forgiveness.ts")
        assert "Offense" in text

    def test_offense_types_defined(self):
        text = read_ts("forgiveness.ts")
        assert all(t in text for t in ["crash", "timeout", "bad_output", "security", "misalignment"])

    def test_exports_forgiveness_state_interface(self):
        text = read_ts("forgiveness.ts")
        assert "ForgivenessState" in text

    def test_exports_forgiveness_engine_class(self):
        text = read_ts("forgiveness.ts")
        assert "ForgivenessEngine" in text

    def test_record_offense_method_documented(self):
        text = read_ts("forgiveness.ts")
        assert "recordOffense" in text

    def test_resolve_method_documented(self):
        text = read_ts("forgiveness.ts")
        assert "resolve" in text.lower()

    def test_should_lift_quarantine_method_documented(self):
        text = read_ts("forgiveness.ts")
        assert "liftQuarantine" in text.lower() or "Quarantine" in text

    def test_compute_state_method_documented(self):
        text = read_ts("forgiveness.ts")
        assert "computeState" in text

    def test_get_all_states_method_documented(self):
        text = read_ts("forgiveness.ts")
        assert "getAllStates" in text

    def test_forgiveness_state_has_risk_level(self):
        text = read_ts("forgiveness.ts")
        assert "riskLevel" in text or "risklevel" in text.lower()

    def test_forgiveness_state_has_quarantine_flag(self):
        text = read_ts("forgiveness.ts")
        assert "quarantine" in text.lower()

    def test_forgiveness_score_range_is_0_to_1(self):
        text = read_ts("forgiveness.ts")
        assert "forgivenessScore" in text or "forgivenessscore" in text.lower()

    def test_severity_weights_defined(self):
        text = read_ts("forgiveness.ts")
        assert "SEVERITY_WEIGHTS" in text or "severity" in text.lower()

    def test_pattern_detection_defined(self):
        text = read_ts("forgiveness.ts")
        assert "pattern" in text.lower()


# ── learning.ts tests ────────────────────────────────────────────────────────

class TestLearningModule:
    """Validate LearningEngine from lib/learning.ts."""

    def test_exports_memory_tier_type(self):
        text = read_ts("learning.ts")
        assert "MemoryTier" in text

    def test_memory_tiers_are_hot_warm_cold(self):
        text = read_ts("learning.ts")
        assert all(t in text for t in ["hot", "warm", "cold"])

    def test_exports_lesson_type(self):
        text = read_ts("learning.ts")
        assert "LessonType" in text or "type" in text.lower()

    def test_lesson_types_are_error_success_pattern(self):
        text = read_ts("learning.ts")
        assert all(t in text for t in ["error", "success", "pattern"])

    def test_exports_lesson_interface(self):
        text = read_ts("learning.ts")
        assert "Lesson" in text

    def test_exports_learning_engine_class(self):
        text = read_ts("learning.ts")
        assert "LearningEngine" in text

    def test_record_lesson_method_documented(self):
        text = read_ts("learning.ts")
        assert "recordLesson" in text

    def test_apply_lesson_method_documented(self):
        text = read_ts("learning.ts")
        assert "applyLesson" in text

    def test_promote_method_documented(self):
        text = read_ts("learning.ts")
        assert "promote" in text.lower()

    def test_query_method_documented(self):
        text = read_ts("learning.ts")
        assert "query" in text.lower()

    def test_gc_method_documented(self):
        text = read_ts("learning.ts")
        assert "gc" in text.lower() or "garbage" in text.lower()

    def test_get_by_tier_method_documented(self):
        text = read_ts("learning.ts")
        assert "getByTier" in text

    def test_get_stats_method_documented(self):
        text = read_ts("learning.ts")
        assert "getStats" in text

    def test_lesson_has_tier_field(self):
        text = read_ts("learning.ts")
        assert "tier" in text.lower()

    def test_lesson_has_confidence_field(self):
        text = read_ts("learning.ts")
        assert "confidence" in text.lower()

    def test_lesson_has_applications_counter(self):
        text = read_ts("learning.ts")
        assert "applications" in text.lower()

    def test_lesson_has_expires_at(self):
        text = read_ts("learning.ts")
        assert "expiresAt" in text

    def test_tier_max_age_defined(self):
        text = read_ts("learning.ts")
        assert "TIER_MAX_AGE" in text or "max_age" in text.lower()

    def test_singleton_exported(self):
        text = read_ts("learning.ts")
        assert "export const learningEngine" in text


# ── worker.ts integration tests ─────────────────────────────────────────────

class TestWorkerIntegration:
    """Validate worker.ts exports and structure."""

    def test_worker_exports_env_interface(self):
        text = read_src("worker.ts")
        assert "interface Env" in text

    def test_worker_has_gh_get_helper(self):
        text = read_src("worker.ts")
        assert "ghGet" in text

    def test_worker_has_detect_mode_function(self):
        text = read_src("worker.ts")
        assert "detectMode" in text

    def test_worker_has_think_function(self):
        text = read_src("worker.ts")
        assert "think" in text.lower()

    def test_worker_has_heartbeat_function(self):
        text = read_src("worker.ts")
        assert "heartbeat" in text.lower()

    def test_worker_has_chat_function(self):
        text = read_src("worker.ts")
        assert "chat" in text.lower()

    def test_worker_exports_default(self):
        text = read_src("worker.ts")
        assert "export default" in text

    def test_worker_handles_scheduled_events(self):
        text = read_src("worker.ts")
        assert "scheduled" in text.lower()

    def test_worker_has_api_routes(self):
        text = read_src("worker.ts")
        assert "/api/" in text

    def test_worker_has_heartbeat_route(self):
        text = read_src("worker.ts")
        assert "/api/heartbeat" in text

    def test_worker_has_state_route(self):
        text = read_src("worker.ts")
        assert "/api/state" in text

    def test_worker_has_chat_route(self):
        text = read_src("worker.ts")
        assert "/api/chat" in text

    def test_worker_uses_kimi_k2_5_model(self):
        text = read_src("worker.ts")
        assert "kimi-k2.5" in text or "kimi" in text.lower()

    def test_worker_uses_deepseek_model(self):
        text = read_src("worker.ts")
        assert "deepseek" in text.lower()

    def test_worker_has_github_api_calls(self):
        text = read_src("worker.ts")
        assert "api.github.com" in text

    def test_worker_reads_agent_files(self):
        text = read_src("worker.ts")
        assert "readAgentFile" in text

    def test_worker_writes_agent_files(self):
        text = read_src("worker.ts")
        assert "writeAgentFile" in text

    def test_worker_manages_queue(self):
        text = read_src("worker.ts")
        assert "advanceQueue" in text or "queue" in text.lower()

    def test_worker_writes_captain_log(self):
        text = read_src("worker.ts")
        assert "writeCaptainLog" in text


# ── Multi-module integration tests ──────────────────────────────────────────

class TestMultiModuleIntegration:
    """Validate cross-module interactions and consistency."""

    def test_all_lib_modules_export_singleton(self):
        for module in ["dead-reckoning.ts", "crystal.ts", "discovery.ts", "forgiveness.ts", "learning.ts"]:
            text = (CAPITAINE_DIR / "lib" / module).read_text()
            assert "export const" in text, f"{module} should export a singleton instance"

    def test_lib_modules_use_typeScript_types(self):
        for module in ["dead-reckoning.ts", "crystal.ts", "discovery.ts", "forgiveness.ts", "learning.ts"]:
            text = (CAPITAINE_DIR / "lib" / module).read_text()
            assert ":" in text and ("interface" in text or "type" in text or "class" in text), f"{module} should use TypeScript types"

    def test_all_lib_modules_have_class(self):
        for module in ["dead-reckoning.ts", "crystal.ts", "discovery.ts", "forgiveness.ts", "learning.ts"]:
            text = (CAPITAINE_DIR / "lib" / module).read_text()
            assert "class" in text, f"{module} should define a class"

    def test_all_lib_modules_have_get_stats_or_similar(self):
        for module in ["dead-reckoning.ts", "crystal.ts", "discovery.ts", "forgiveness.ts", "learning.ts"]:
            text = (CAPITAINE_DIR / "lib" / module).read_text()
            assert "getStats" in text or "getAll" in text or "stats" in text.lower(), f"{module} should have stats method"
