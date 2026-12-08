import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACS_TRACTS_BY_STATE,
  getProvidersForState,
  SAMPLE_FORM_PRESETS,
  STATE_ORDER,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData';
import {
  buildObservatoryDataset,
  computeRoutingRecommendations,
  computeStatutoryClock,
  evaluateManualWhatIf,
  evaluateRegionalFixes,
  generateClarificationReply,
  validateLeadingZeroStringIds,
} from './graphEngine';

test('Preserves leading-zero 2-char state FIPS and 11-char census tract GEOIDs across all states', () => {
  assert.equal(STATE_PROGRAMS.AL.state_fips, '01');
  assert.equal(STATE_PROGRAMS.CA.state_fips, '06');
  assert.equal(STATE_PROGRAMS.MS.state_fips, '28');

  for (const state of STATE_ORDER) {
    for (const tract of ACS_TRACTS_BY_STATE[state]) {
      const check = validateLeadingZeroStringIds(state, tract.census_tract_geoid);
      assert.equal(
        check.valid,
        true,
        `Failed leading-zero check for ${state}: ${tract.census_tract_geoid}`
      );
      assert.equal(tract.census_tract_geoid.length, 11);
      assert.equal(tract.limited_english_rate, 0.0);
    }
  }
});

test('Statutory 45-day clock and 36-month aging-out cliff classification work accurately', () => {
  const cliff34 = computeStatutoryClock('2026-12-08', 34);
  assert.equal(cliff34.statutoryDueDate, '2027-01-22');
  assert.equal(cliff34.ageOutCliffLevel, 'CRITICAL');
  assert.ok(cliff34.daysUntil36mAgeOut <= 62);

  const warn32 = computeStatutoryClock('2026-12-08', 32);
  assert.equal(warn32.ageOutCliffLevel, 'WARNING');

  const safe19 = computeStatutoryClock('2026-12-08', 19);
  assert.equal(safe19.ageOutCliffLevel, 'SAFE');
});

test('Dynamic ReferralGraph computes distinct Haversine ST_DISTANCE pathways for Rural Delta vs West Jackson MS tracts', () => {
  const deltaCase = SAMPLE_FORM_PRESETS[0].intake_case; // Bolivar County "28011950100", 32m, Spanish, Medicaid, zero-vehicle
  const deltaRec = computeRoutingRecommendations(deltaCase);

  assert.equal(deltaRec.counterfactual_status_quo.compliant_45d, false);
  assert.ok(deltaRec.counterfactual_status_quo.total_expected_days > 45);
  assert.equal(
    deltaRec.counterfactual_status_quo.edges.some((e) => e.is_re_referral_bounce),
    true
  );

  assert.equal(deltaRec.recommended_paths.length, 3);
  for (const path of deltaRec.recommended_paths) {
    assert.equal(path.compliant_45d, true);
    assert.ok(path.total_expected_days <= 45);
  }

  // Delta Option A triggers zero-vehicle transport guardrail (>25 km) while Option B is local Bolivar (<10 km)
  assert.equal(deltaRec.recommended_paths[0].transport_action_required, true);
  assert.ok(deltaRec.recommended_paths[1].max_travel_km < 10);

  // Switching the exact same child to West Jackson Tract "28049001800" dynamically selects Jackson Metro providers (<5 km!)
  const jacksonCase = {
    ...deltaCase,
    child_home_tract_geoid: '28049001800',
    origin_clinic_id: 'SYN-PROV-MS-002',
    coordinator_hub_id: 'SYN-PROV-MS-014',
  };
  const jacksonRec = computeRoutingRecommendations(jacksonCase);
  assert.equal(jacksonRec.recommended_paths[0].nodes[2].provider_id, 'SYN-PROV-MS-105');
  assert.ok(jacksonRec.recommended_paths[0].max_travel_km < 6);
  assert.equal(jacksonRec.recommended_paths[0].transport_action_required, false);

  // Rigor locks verified
  assert.equal(deltaRec.rigor_locks.audit_columns_excluded, true);
  assert.equal(deltaRec.rigor_locks.acs_lep_zero_trap_bypassed, true);
  assert.equal(deltaRec.rigor_locks.leading_zero_geoid_verified, true);
});

test('Consent hold, NICU fast-track promotion, and live provider waitlist surges dynamically shift wait days and rankings', () => {
  const baseCase = SAMPLE_FORM_PRESETS[0].intake_case; // written_eval_consent_obtained = false
  const withoutConsent = computeRoutingRecommendations(baseCase);
  const withConsent = computeRoutingRecommendations({
    ...baseCase,
    written_eval_consent_obtained: true,
  });

  // Signed evaluation consent saves 3 days of pre-Hop-2 consent hold
  assert.equal(
    withoutConsent.recommended_paths[0].total_expected_days -
      withConsent.recommended_paths[0].total_expected_days,
    3
  );

  // Qualifying NICU / medical fast-track promotes Option C (2-Hop) to is_recommended = true
  const nicuRec = computeRoutingRecommendations({
    ...baseCase,
    qualifying_medical_fast_track: true,
  });
  assert.equal(nicuRec.recommended_paths[2].option_code, 'OPTION_C');
  assert.equal(nicuRec.recommended_paths[2].is_recommended, true);
  assert.equal(nicuRec.recommended_paths[0].is_recommended, false);

  // Surging SYN-PROV-MS-102 waitlist from 14 -> 54 dynamically increases its queue wait days
  const surgedProviders = getProvidersForState('MS').map((p) =>
    p.provider_id === 'SYN-PROV-MS-102'
      ? { ...p, active_waitlist_count: 54 }
      : p
  );
  const surgedRec = computeRoutingRecommendations(baseCase, surgedProviders);
  assert.notEqual(
    surgedRec.recommended_paths[0].nodes[2].provider_id,
    'SYN-PROV-MS-102',
    'Expected saturated SYN-PROV-MS-102 to lose fastest-route rank after +40 queue surge'
  );
});

test('Manual What-If simulator predicts Hop 3 Re-Referral Bounce and Regional/Observatory engines compute accurate metrics', () => {
  const msCase = SAMPLE_FORM_PRESETS[0].intake_case;

  const badWhatIf = evaluateManualWhatIf({
    intake_case: msCase,
    eval_hub_id: 'SYN-PROV-MS-101',
    therapy_vendor_id: 'SYN-PROV-MS-201',
    hop1_channel: 'paper_fax',
    hop2_channel: 'paper_fax',
    transport_accommodation: 'NONE',
  });

  assert.equal(badWhatIf.predicted_bounce_triggered, true);
  assert.equal(badWhatIf.manual_pathway.compliant_45d, false);
  assert.ok(badWhatIf.manual_pathway.total_expected_days > 45);

  const goodWhatIf = evaluateManualWhatIf({
    intake_case: { ...msCase, written_eval_consent_obtained: true },
    eval_hub_id: 'SYN-PROV-MS-102',
    therapy_vendor_id: 'SYN-PROV-MS-201',
    hop1_channel: 'ehr_electronic_portal',
    hop2_channel: 'ehr_electronic_portal',
    transport_accommodation: 'MEDICAID_NEMT_OR_MOBILE',
  });

  assert.equal(goodWhatIf.predicted_bounce_triggered, false);
  assert.equal(goodWhatIf.manual_pathway.compliant_45d, true);
  assert.ok(goodWhatIf.manual_pathway.total_expected_days <= 45);

  const sim = evaluateRegionalFixes('MS', 'SYN-PROV-MS-012', {
    upgrade_coordinator_fax_to_ehr: true,
    fund_bilingual_eval_specialist: true,
    deploy_mobile_tele_eval_van: false,
  });
  assert.equal(sim.before_breached_chains, 26);
  assert.equal(sim.after_breached_chains, 10);

  const obs = buildObservatoryDataset('MS');
  assert.equal(obs.state_meta.state_fips, '28');
  assert.equal(obs.spatial_access_deserts.length, 6);
  assert.equal(obs.graph_gql_coordinator_ranking[0].downstream_breaches_triggered, 9);

  const chat = generateClarificationReply({
    message: 'Why does Coordinator 012 look healthy in SQL yet trigger 9 breaches?',
    active_state: 'MS',
    active_coordinator_id: 'SYN-PROV-MS-012',
    active_case: msCase,
  });
  assert.ok(chat.tool_calls_executed.length >= 2);
  assert.ok(chat.reply_markdown.includes('SYN-PROV-MS-012'));
});
