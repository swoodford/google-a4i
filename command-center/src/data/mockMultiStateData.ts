import type {
  AcsTractDemographics,
  ActiveInFlightCase,
  CareNode,
  IdeaPartCAgencyPerformance,
  NschScreeningStratum,
  SampleFormPreset,
  StateCode,
  StateProgramMeta,
} from '../types/domain.ts';

export const STATE_PROGRAMS: Record<StateCode, StateProgramMeta> = {
  MS: {
    state_code: 'MS',
    state_name: 'Mississippi',
    state_fips: '28',
    program_name: 'Mississippi First Steps',
    lead_agency: 'Mississippi State Department of Health (MSDH)',
    official_form_code: 'MSDH Form 1037',
    timely_ifsp_pct: 52.5,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
  AL: {
    state_code: 'AL',
    state_name: 'Alabama',
    state_fips: '01', // Leading zero preserved
    program_name: 'Alabama Early Intervention System (AEIS)',
    lead_agency: 'Alabama Dept. of Rehabilitation Services (ADRS)',
    official_form_code: 'ADRS Intake Form',
    timely_ifsp_pct: 61.8,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
  GA: {
    state_code: 'GA',
    state_name: 'Georgia',
    state_fips: '13',
    program_name: "Babies Can't Wait (BCW)",
    lead_agency: 'Georgia Department of Public Health (DPH)',
    official_form_code: 'DPH Child Health Referral',
    timely_ifsp_pct: 58.4,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
  TX: {
    state_code: 'TX',
    state_name: 'Texas',
    state_fips: '48',
    program_name: 'Early Childhood Intervention (ECI)',
    lead_agency: 'Texas Health and Human Services Commission (HHSC)',
    official_form_code: 'HHSC Universal Referral',
    timely_ifsp_pct: 64.2,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
  CA: {
    state_code: 'CA',
    state_name: 'California',
    state_fips: '06', // Leading zero preserved
    program_name: 'California Early Start',
    lead_agency: 'CA Dept. of Developmental Services (DDS)',
    official_form_code: 'DDS Regional Center Packet',
    timely_ifsp_pct: 68.9,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
  NY: {
    state_code: 'NY',
    state_name: 'New York',
    state_fips: '36',
    program_name: 'NY Early Intervention Program (EIP)',
    lead_agency: 'New York State Department of Health (NYSDOH)',
    official_form_code: 'NYSDOH Form DOH-5775',
    timely_ifsp_pct: 55.1,
    statutory_limit_days: 45,
    age_out_months: 36,
  },
};

export const STATE_ORDER: StateCode[] = ['MS', 'AL', 'GA', 'TX', 'CA', 'NY'];

export const ACS_TRACTS_BY_STATE: Record<StateCode, AcsTractDemographics[]> = {
  MS: [
    {
      census_tract_geoid: '28011950100',
      county_fips: '28011',
      state_code: 'MS',
      tract_label: 'Bolivar County Tract 9501 (Cleveland / Rural Delta)',
      centroid_lat: 33.745,
      centroid_lng: -90.735,
      children_under_5_count: 342,
      poverty_rate: 0.438,
      no_vehicle_rate: 0.194,
      limited_english_rate: 0.0,
      audit_black_share: 0.682,
      audit_hispanic_share: 0.141,
      audit_asian_share: 0.008,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.165,
      km_to_bilingual_medicaid_eval_hub: 35.1,
    },
    {
      census_tract_geoid: '28049001800',
      county_fips: '28049',
      state_code: 'MS',
      tract_label: 'Hinds County Tract 0018 (West Jackson Metro)',
      centroid_lat: 32.304,
      centroid_lng: -90.228,
      children_under_5_count: 418,
      poverty_rate: 0.372,
      no_vehicle_rate: 0.161,
      limited_english_rate: 0.0,
      audit_black_share: 0.745,
      audit_hispanic_share: 0.098,
      audit_asian_share: 0.011,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.143,
      km_to_bilingual_medicaid_eval_hub: 11.4,
    },
    {
      census_tract_geoid: '28053950200',
      county_fips: '28053',
      state_code: 'MS',
      tract_label: 'Humphreys County Tract 9502 (Belzoni / Lower Delta)',
      centroid_lat: 33.181,
      centroid_lng: -90.489,
      children_under_5_count: 265,
      poverty_rate: 0.465,
      no_vehicle_rate: 0.221,
      limited_english_rate: 0.0,
      audit_black_share: 0.728,
      audit_hispanic_share: 0.119,
      audit_asian_share: 0.005,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.144,
      km_to_bilingual_medicaid_eval_hub: 47.2,
    },
    {
      census_tract_geoid: '28083950300',
      county_fips: '28083',
      state_code: 'MS',
      tract_label: 'Leflore County Tract 9503 (Greenwood / Central Delta)',
      centroid_lat: 33.516,
      centroid_lng: -90.179,
      children_under_5_count: 309,
      poverty_rate: 0.419,
      no_vehicle_rate: 0.183,
      limited_english_rate: 0.0,
      audit_black_share: 0.714,
      audit_hispanic_share: 0.106,
      audit_asian_share: 0.007,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.17,
      km_to_bilingual_medicaid_eval_hub: 27.8,
    },
    {
      census_tract_geoid: '28151000600',
      county_fips: '28151',
      state_code: 'MS',
      tract_label: 'Washington County Tract 0006 (Greenville / River Delta)',
      centroid_lat: 33.401,
      centroid_lng: -91.049,
      children_under_5_count: 376,
      poverty_rate: 0.408,
      no_vehicle_rate: 0.179,
      limited_english_rate: 0.0,
      audit_black_share: 0.706,
      audit_hispanic_share: 0.112,
      audit_asian_share: 0.009,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.17,
      km_to_bilingual_medicaid_eval_hub: 44.1,
    },
    {
      census_tract_geoid: '28089030104',
      county_fips: '28089',
      state_code: 'MS',
      tract_label: 'Madison County Tract 0301.04 (North Jackson Suburban)',
      centroid_lat: 32.459,
      centroid_lng: -90.115,
      children_under_5_count: 510,
      poverty_rate: 0.094,
      no_vehicle_rate: 0.028,
      limited_english_rate: 0.0,
      audit_black_share: 0.241,
      audit_hispanic_share: 0.062,
      audit_asian_share: 0.048,
      audit_indigenous_share: 0.002,
      audit_white_share: 0.647,
      km_to_bilingual_medicaid_eval_hub: 8.6,
    },
  ],
  AL: [
    {
      census_tract_geoid: '01073003200',
      county_fips: '01073',
      state_code: 'AL',
      tract_label: 'Jefferson County Tract 0032 (West Birmingham)',
      children_under_5_count: 388,
      poverty_rate: 0.369,
      no_vehicle_rate: 0.172,
      limited_english_rate: 0.0,
      audit_black_share: 0.694,
      audit_hispanic_share: 0.138,
      audit_asian_share: 0.012,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.152,
      km_to_bilingual_medicaid_eval_hub: 16.5,
    },
    {
      census_tract_geoid: '01047956700',
      county_fips: '01047',
      state_code: 'AL',
      tract_label: 'Dallas County Tract 9567 (Black Belt Rural)',
      children_under_5_count: 276,
      poverty_rate: 0.442,
      no_vehicle_rate: 0.208,
      limited_english_rate: 0.0,
      audit_black_share: 0.731,
      audit_hispanic_share: 0.089,
      audit_asian_share: 0.006,
      audit_indigenous_share: 0.005,
      audit_white_share: 0.169,
      km_to_bilingual_medicaid_eval_hub: 43.9,
    },
    {
      census_tract_geoid: '01117030342',
      county_fips: '01117',
      state_code: 'AL',
      tract_label: 'Shelby County Tract 0303.42',
      children_under_5_count: 492,
      poverty_rate: 0.088,
      no_vehicle_rate: 0.024,
      limited_english_rate: 0.0,
      audit_black_share: 0.185,
      audit_hispanic_share: 0.082,
      audit_asian_share: 0.039,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.691,
      km_to_bilingual_medicaid_eval_hub: 9.8,
    },
  ],
  GA: [
    {
      census_tract_geoid: '13121007808',
      county_fips: '13121',
      state_code: 'GA',
      tract_label: 'Fulton County Tract 0078.08 (Southwest Atlanta)',
      children_under_5_count: 454,
      poverty_rate: 0.348,
      no_vehicle_rate: 0.169,
      limited_english_rate: 0.0,
      audit_black_share: 0.712,
      audit_hispanic_share: 0.154,
      audit_asian_share: 0.018,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.113,
      km_to_bilingual_medicaid_eval_hub: 15.2,
    },
    {
      census_tract_geoid: '13095001400',
      county_fips: '13095',
      state_code: 'GA',
      tract_label: 'Dougherty County Tract 0014 (Southwest Rural GA)',
      children_under_5_count: 312,
      poverty_rate: 0.421,
      no_vehicle_rate: 0.189,
      limited_english_rate: 0.0,
      audit_black_share: 0.698,
      audit_hispanic_share: 0.112,
      audit_asian_share: 0.011,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.175,
      km_to_bilingual_medicaid_eval_hub: 39.4,
    },
    {
      census_tract_geoid: '13135050541',
      county_fips: '13135',
      state_code: 'GA',
      tract_label: 'Gwinnett County Tract 0505.41',
      children_under_5_count: 580,
      poverty_rate: 0.142,
      no_vehicle_rate: 0.041,
      limited_english_rate: 0.0,
      audit_black_share: 0.294,
      audit_hispanic_share: 0.312,
      audit_asian_share: 0.136,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.254,
      km_to_bilingual_medicaid_eval_hub: 7.9,
    },
  ],
  TX: [
    {
      census_tract_geoid: '48201222401',
      county_fips: '48201',
      state_code: 'TX',
      tract_label: 'Harris County Tract 2224.01 (Northline Corridor)',
      children_under_5_count: 612,
      poverty_rate: 0.364,
      no_vehicle_rate: 0.146,
      limited_english_rate: 0.0,
      audit_black_share: 0.192,
      audit_hispanic_share: 0.684,
      audit_asian_share: 0.022,
      audit_indigenous_share: 0.007,
      audit_white_share: 0.095,
      km_to_bilingual_medicaid_eval_hub: 18.7,
    },
    {
      census_tract_geoid: '48215021304',
      county_fips: '48215',
      state_code: 'TX',
      tract_label: 'Hidalgo County Tract 0213.04 (Rio Grande Valley)',
      children_under_5_count: 685,
      poverty_rate: 0.449,
      no_vehicle_rate: 0.158,
      limited_english_rate: 0.0,
      audit_black_share: 0.014,
      audit_hispanic_share: 0.918,
      audit_asian_share: 0.008,
      audit_indigenous_share: 0.005,
      audit_white_share: 0.055,
      km_to_bilingual_medicaid_eval_hub: 36.1,
    },
    {
      census_tract_geoid: '48085031654',
      county_fips: '48085',
      state_code: 'TX',
      tract_label: 'Collin County Tract 0316.54',
      children_under_5_count: 540,
      poverty_rate: 0.072,
      no_vehicle_rate: 0.021,
      limited_english_rate: 0.0,
      audit_black_share: 0.132,
      audit_hispanic_share: 0.168,
      audit_asian_share: 0.214,
      audit_indigenous_share: 0.004,
      audit_white_share: 0.482,
      km_to_bilingual_medicaid_eval_hub: 6.4,
    },
  ],
  CA: [
    {
      census_tract_geoid: '06037206020', // Leading zero preserved
      county_fips: '06037',
      state_code: 'CA',
      tract_label: 'Los Angeles County Tract 2060.20 (Boyle Heights)',
      children_under_5_count: 478,
      poverty_rate: 0.334,
      no_vehicle_rate: 0.182,
      limited_english_rate: 0.0,
      audit_black_share: 0.048,
      audit_hispanic_share: 0.812,
      audit_asian_share: 0.068,
      audit_indigenous_share: 0.009,
      audit_white_share: 0.063,
      km_to_bilingual_medicaid_eval_hub: 13.8,
    },
    {
      census_tract_geoid: '06019006802', // Leading zero preserved
      county_fips: '06019',
      state_code: 'CA',
      tract_label: 'Fresno County Tract 0068.02 (Central Valley Rural)',
      children_under_5_count: 524,
      poverty_rate: 0.418,
      no_vehicle_rate: 0.165,
      limited_english_rate: 0.0,
      audit_black_share: 0.056,
      audit_hispanic_share: 0.784,
      audit_asian_share: 0.072,
      audit_indigenous_share: 0.014,
      audit_white_share: 0.074,
      km_to_bilingual_medicaid_eval_hub: 38.6,
    },
    {
      census_tract_geoid: '06059062644',
      county_fips: '06059',
      state_code: 'CA',
      tract_label: 'Orange County Tract 0626.44',
      children_under_5_count: 430,
      poverty_rate: 0.079,
      no_vehicle_rate: 0.025,
      limited_english_rate: 0.0,
      audit_black_share: 0.031,
      audit_hispanic_share: 0.184,
      audit_asian_share: 0.342,
      audit_indigenous_share: 0.003,
      audit_white_share: 0.44,
      km_to_bilingual_medicaid_eval_hub: 6.1,
    },
  ],
  NY: [
    {
      census_tract_geoid: '36005005100',
      county_fips: '36005',
      state_code: 'NY',
      tract_label: 'Bronx County Tract 0051 (Mott Haven South Bronx)',
      children_under_5_count: 594,
      poverty_rate: 0.426,
      no_vehicle_rate: 0.642,
      limited_english_rate: 0.0,
      audit_black_share: 0.298,
      audit_hispanic_share: 0.638,
      audit_asian_share: 0.016,
      audit_indigenous_share: 0.008,
      audit_white_share: 0.04,
      km_to_bilingual_medicaid_eval_hub: 9.4,
    },
    {
      census_tract_geoid: '36089491100',
      county_fips: '36089',
      state_code: 'NY',
      tract_label: 'St. Lawrence County Tract 4911 (North Country Rural)',
      children_under_5_count: 238,
      poverty_rate: 0.312,
      no_vehicle_rate: 0.148,
      limited_english_rate: 0.0,
      audit_black_share: 0.042,
      audit_hispanic_share: 0.068,
      audit_asian_share: 0.019,
      audit_indigenous_share: 0.064,
      audit_white_share: 0.807,
      km_to_bilingual_medicaid_eval_hub: 44.5,
    },
    {
      census_tract_geoid: '36059406702',
      county_fips: '36059',
      state_code: 'NY',
      tract_label: 'Nassau County Tract 4067.02',
      children_under_5_count: 465,
      poverty_rate: 0.068,
      no_vehicle_rate: 0.052,
      limited_english_rate: 0.0,
      audit_black_share: 0.118,
      audit_hispanic_share: 0.192,
      audit_asian_share: 0.184,
      audit_indigenous_share: 0.002,
      audit_white_share: 0.504,
      km_to_bilingual_medicaid_eval_hub: 5.8,
    },
  ],
};

// 6 Statewide NSCH strata per state (never joined directly to tracts without filtering to avoid 6x fan-out)
export function getNschStrataForState(stateCode: StateCode): NschScreeningStratum[] {
  const baseRates: Record<StateCode, { nonEng: number; eng: number; lowInc: number; highInc: number; pubIns: number; privIns: number }> = {
    MS: { nonEng: 19.4, eng: 33.8, lowInc: 26.2, highInc: 41.5, pubIns: 28.9, privIns: 39.7 },
    AL: { nonEng: 21.2, eng: 36.4, lowInc: 29.1, highInc: 44.0, pubIns: 31.4, privIns: 42.3 },
    GA: { nonEng: 22.8, eng: 38.1, lowInc: 30.5, highInc: 46.2, pubIns: 32.7, privIns: 44.8 },
    TX: { nonEng: 23.6, eng: 37.9, lowInc: 28.8, highInc: 45.4, pubIns: 30.9, privIns: 44.1 },
    CA: { nonEng: 26.5, eng: 41.2, lowInc: 32.4, highInc: 49.6, pubIns: 34.8, privIns: 47.9 },
    NY: { nonEng: 24.9, eng: 39.5, lowInc: 31.0, highInc: 48.1, pubIns: 33.2, privIns: 46.5 },
  };
  const r = baseRates[stateCode];
  return [
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Home Language',
      stratum_label: 'Non-English Primary Home Language',
      developmental_screening_rate_pct: r.nonEng,
      sample_note: 'HRSA NSCH Statewide Stratum (1 of 6) — Filtered to prevent 6x tract fan-out',
    },
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Home Language',
      stratum_label: 'English Primary Home Language',
      developmental_screening_rate_pct: r.eng,
      sample_note: 'HRSA NSCH Statewide Reference Stratum (2 of 6)',
    },
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Household Income',
      stratum_label: '<100% Federal Poverty Level',
      developmental_screening_rate_pct: r.lowInc,
      sample_note: 'HRSA NSCH Statewide Income Stratum (3 of 6)',
    },
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Household Income',
      stratum_label: '>=400% Federal Poverty Level',
      developmental_screening_rate_pct: r.highInc,
      sample_note: 'HRSA NSCH Statewide Income Stratum (4 of 6)',
    },
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Insurance Type',
      stratum_label: 'Public / Medicaid / CHIP',
      developmental_screening_rate_pct: r.pubIns,
      sample_note: 'HRSA NSCH Statewide Insurance Stratum (5 of 6)',
    },
    {
      state_code: stateCode,
      geography_level: 'Statewide',
      stratum_category: 'Insurance Type',
      stratum_label: 'Private Commercial Insurance',
      developmental_screening_rate_pct: r.privIns,
      sample_note: 'HRSA NSCH Statewide Insurance Stratum (6 of 6)',
    },
  ];
}

// Deterministic 100% [Synthetic] CareNode graph per state
export function getProvidersForState(stateCode: StateCode): CareNode[] {
  const regionNames: Record<
    StateCode,
    {
      clinicA: string;
      clinicB: string;
      coord012: string;
      coord014: string;
      evalSaturatedNonBilingual: string;
      evalFastBilingual: string;
      evalProximityBilingual: string;
      evalPrivateOnly: string;
      vendorFast: string;
      vendorLocal: string;
    }
  > = {
    MS: {
      clinicA: '[Synthetic] Delta Community Pediatrics Clinic',
      clinicB: '[Synthetic] Riverbend Well-Child Screening Practice',
      coord012: '[Synthetic] Delta Region Part C Intake Hub',
      coord014: '[Synthetic] Central Capitol Part C Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Magnolia Regional Developmental Eval Center',
      evalFastBilingual: '[Synthetic] Yazoo Bilingual Multidisciplinary Eval Hub',
      evalProximityBilingual: '[Synthetic] Bolivar Mobile & Clinic Speech-Autism Hub',
      evalPrivateOnly: '[Synthetic] Pine Belt Private Neurodevelopmental Clinic',
      vendorFast: '[Synthetic] First Steps Early Speech & Motor Partners',
      vendorLocal: '[Synthetic] Delta Home-Based IFSP Therapy Collective',
    },
    AL: {
      clinicA: '[Synthetic] Magic City Pediatric Screening Clinic',
      clinicB: '[Synthetic] Black Belt Family Health Pediatrics',
      coord012: '[Synthetic] Central Alabama AEIS Intake District Hub',
      coord014: '[Synthetic] Gulf & River Region AEIS Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Red Mountain Developmental Assessment Center',
      evalFastBilingual: '[Synthetic] Cahaba Bilingual Multidisciplinary Eval Hub',
      evalProximityBilingual: '[Synthetic] Jefferson Community Speech & Motor Eval Unit',
      evalPrivateOnly: '[Synthetic] Overbrook Commercial Pediatric Eval Group',
      vendorFast: '[Synthetic] Vulcan Early Childhood IFSP Therapy Network',
      vendorLocal: '[Synthetic] Selma-Birmingham Home Visiting EI Vendors',
    },
    GA: {
      clinicA: '[Synthetic] Peachtree South Pediatric Primary Care',
      clinicB: '[Synthetic] Flint River Child Health Screening Clinic',
      coord012: '[Synthetic] Metro South BCW District Intake Hub',
      coord014: '[Synthetic] Coastal & Southwest BCW Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Piedmont Legacy Developmental Eval Hub',
      evalFastBilingual: '[Synthetic] Chattahoochee Bilingual Early Eval Center',
      evalProximityBilingual: '[Synthetic] West End Neighborhood Multidisciplinary Hub',
      evalPrivateOnly: '[Synthetic] Buckhead Private Pediatric Assessment Suite',
      vendorFast: '[Synthetic] Georgia Peach Early Speech & Autism Therapy',
      vendorLocal: '[Synthetic] Metro Home-Based IFSP Therapy Guild',
    },
    TX: {
      clinicA: '[Synthetic] Bayou Northline Community Pediatrics',
      clinicB: '[Synthetic] Rio Valley Well-Baby Screening Center',
      coord012: '[Synthetic] Gulf Coast ECI Regional Intake Hub',
      coord014: '[Synthetic] South Texas Border ECI Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Lone Star General Developmental Eval Center',
      evalFastBilingual: '[Synthetic] San Jacinto Bilingual Multidisciplinary Hub',
      evalProximityBilingual: '[Synthetic] Northline Community ECI Eval & Speech Hub',
      evalPrivateOnly: '[Synthetic] Memorial Commercial Developmental Specialists',
      vendorFast: '[Synthetic] Bluebonnet Early Intervention Therapy Group',
      vendorLocal: '[Synthetic] Barrio & Home-Visit Bilingual IFSP Therapists',
    },
    CA: {
      clinicA: '[Synthetic] Eastside Community Pediatric Screening Clinic',
      clinicB: '[Synthetic] San Joaquin Valley Well-Child Clinic',
      coord012: '[Synthetic] East LA Early Start Regional Intake Hub',
      coord014: '[Synthetic] Central Valley Early Start Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Pacific Crest General Developmental Eval Center',
      evalFastBilingual: '[Synthetic] Arroyo Seco Bilingual Early Start Eval Hub',
      evalProximityBilingual: '[Synthetic] Boyle Heights Community Speech & Autism Hub',
      evalPrivateOnly: '[Synthetic] Westside Private Developmental Diagnostics',
      vendorFast: '[Synthetic] Golden State IFSP Speech & Motor Vendors',
      vendorLocal: '[Synthetic] Comunidad Early Start Home Therapy Team',
    },
    NY: {
      clinicA: '[Synthetic] South Bronx Pediatric Screening Practice',
      clinicB: '[Synthetic] North Country Family Pediatrics',
      coord012: '[Synthetic] Bronx Borough EIP Municipal Intake Hub',
      coord014: '[Synthetic] Hudson & Upstate EIP Regional Intake Hub',
      evalSaturatedNonBilingual: '[Synthetic] Tri-Borough Legacy Developmental Eval Center',
      evalFastBilingual: '[Synthetic] Harlem River Bilingual Multidisciplinary Hub',
      evalProximityBilingual: '[Synthetic] Mott Haven Community Speech & Autism Eval Hub',
      evalPrivateOnly: '[Synthetic] Upper East Commercial Developmental Practice',
      vendorFast: '[Synthetic] Empire State Early Intervention Therapy Partners',
      vendorLocal: '[Synthetic] Bronx Bilingual Home-Based IFSP Providers',
    },
  };

  const n = regionNames[stateCode];
  const fipsPrefix = STATE_PROGRAMS[stateCode].state_fips;

  const baseProviders: CareNode[] = [
    {
      provider_id: `SYN-PROV-${stateCode}-001`,
      state_code: stateCode,
      synthetic_organization_name: n.clinicA,
      node_role: 'Screening_Pediatric_Clinic',
      county_fips: `${fipsPrefix}011`,
      provider_lat: 33.744,
      provider_lng: -90.724,
      median_internal_wait_days: 2,
      active_waitlist_count: 8,
      monthly_slot_capacity: 95,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: false,
      contact_title: 'Pediatric Referral Nurse',
      distance_km: 4.2,
    },
    {
      provider_id: `SYN-PROV-${stateCode}-002`,
      state_code: stateCode,
      synthetic_organization_name: n.clinicB,
      node_role: 'Screening_Pediatric_Clinic',
      county_fips: `${fipsPrefix}049`,
      provider_lat: 32.309,
      provider_lng: -90.215,
      median_internal_wait_days: 3,
      active_waitlist_count: 11,
      monthly_slot_capacity: 80,
      accepts_medicaid: true,
      bilingual_services_listed: false,
      supported_languages: ['English'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: false,
      contact_title: 'Developmental Screening Coordinator',
      distance_km: 12.6,
    },
    // Coordinator 012: Looks completely healthy in flat SQL (5d wait, 23 waitlist), yet triggers 9/11 breaches via paper_fax + non-bilingual routing!
    {
      provider_id: `SYN-PROV-${stateCode}-012`,
      state_code: stateCode,
      synthetic_organization_name: n.coord012,
      node_role: 'Part_C_Intake_Coordinator',
      county_fips: `${fipsPrefix}011`,
      provider_lat: 33.451,
      provider_lng: -90.651,
      median_internal_wait_days: 5,
      active_waitlist_count: 23,
      monthly_slot_capacity: 65,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'Lead Regional Part C Intake Coordinator',
      distance_km: 14.5,
    },
    {
      provider_id: `SYN-PROV-${stateCode}-014`,
      state_code: stateCode,
      synthetic_organization_name: n.coord014,
      node_role: 'Part_C_Intake_Coordinator',
      county_fips: `${fipsPrefix}049`,
      provider_lat: 32.315,
      provider_lng: -90.184,
      median_internal_wait_days: 4,
      active_waitlist_count: 19,
      monthly_slot_capacity: 75,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish', 'Vietnamese'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'District Part C Service Coordinator',
      distance_km: 26.0,
    },
    // Eval Hub 101: Saturated, non-bilingual -> causes Hop 3 Re-Referral Bounce in status quo!
    {
      provider_id: `SYN-PROV-${stateCode}-101`,
      state_code: stateCode,
      synthetic_organization_name: n.evalSaturatedNonBilingual,
      node_role: 'Multidisciplinary_Eval_Hub',
      county_fips: `${fipsPrefix}011`,
      provider_lat: 33.682,
      provider_lng: -90.648,
      median_internal_wait_days: 22,
      active_waitlist_count: 78,
      monthly_slot_capacity: 28,
      accepts_medicaid: true,
      bilingual_services_listed: false,
      supported_languages: ['English'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: false,
      contact_title: 'Eval Scheduling Desk (English-Only)',
      distance_km: 12.1,
    },
    // Eval Hub 102: Fastest compliant Bilingual + Medicaid Eval Hub in Delta/Yazoo (~35.1 km from Bolivar -> triggers NEMT transport guardrail for zero-vehicle homes)
    {
      provider_id: `SYN-PROV-${stateCode}-102`,
      state_code: stateCode,
      synthetic_organization_name: n.evalFastBilingual,
      node_role: 'Multidisciplinary_Eval_Hub',
      county_fips: `${fipsPrefix}083`,
      provider_lat: 33.512,
      provider_lng: -90.478,
      median_internal_wait_days: 8,
      active_waitlist_count: 18,
      monthly_slot_capacity: 52,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish', 'Vietnamese'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'Bilingual Multidisciplinary Triage Lead',
      distance_km: 35.1,
    },
    // Eval Hub 103: Closest Proximity Bilingual + Medicaid Eval Hub to Bolivar (~6.8 km, fuller queue -> ~36-38d total, still <=45d)
    {
      provider_id: `SYN-PROV-${stateCode}-103`,
      state_code: stateCode,
      synthetic_organization_name: n.evalProximityBilingual,
      node_role: 'Multidisciplinary_Eval_Hub',
      county_fips: `${fipsPrefix}011`,
      provider_lat: 33.712,
      provider_lng: -90.674,
      median_internal_wait_days: 17,
      active_waitlist_count: 42,
      monthly_slot_capacity: 34,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: false,
      contact_title: 'Mobile & Clinic Speech-Autism Scheduler',
      distance_km: 6.8,
    },
    // Eval Hub 104: Commercial-only (does NOT accept Medicaid -> viable for Commercial insurance, bounces Medicaid!)
    {
      provider_id: `SYN-PROV-${stateCode}-104`,
      state_code: stateCode,
      synthetic_organization_name: n.evalPrivateOnly,
      node_role: 'Multidisciplinary_Eval_Hub',
      county_fips: `${fipsPrefix}089`,
      provider_lat: 32.441,
      provider_lng: -90.132,
      median_internal_wait_days: 7,
      active_waitlist_count: 16,
      monthly_slot_capacity: 38,
      accepts_medicaid: false,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'Commercial Intake Specialist',
      distance_km: 19.8,
    },
    // Therapy Vendor 201: Fast EHR Part C Therapy Vendor
    {
      provider_id: `SYN-PROV-${stateCode}-201`,
      state_code: stateCode,
      synthetic_organization_name: n.vendorFast,
      node_role: 'EI_Therapy_Vendor',
      county_fips: `${fipsPrefix}083`,
      provider_lat: 33.548,
      provider_lng: -90.582,
      median_internal_wait_days: 6,
      active_waitlist_count: 14,
      monthly_slot_capacity: 60,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish', 'Vietnamese', 'Cantonese'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'IFSP Therapy Placement Lead',
      distance_km: 26.1,
    },
    // Therapy Vendor 202: Hyper-local Delta Home-Visit Vendor (3.6 km from Bolivar)
    {
      provider_id: `SYN-PROV-${stateCode}-202`,
      state_code: stateCode,
      synthetic_organization_name: n.vendorLocal,
      node_role: 'EI_Therapy_Vendor',
      county_fips: `${fipsPrefix}011`,
      provider_lat: 33.729,
      provider_lng: -90.701,
      median_internal_wait_days: 9,
      active_waitlist_count: 26,
      monthly_slot_capacity: 40,
      accepts_medicaid: true,
      bilingual_services_listed: true,
      supported_languages: ['English', 'Spanish'],
      part_c_vendor_enrolled: true,
      tele_eval_capable: true,
      contact_title: 'Natural Environment Home-Visit Lead',
      distance_km: 3.6,
    },
  ];

  if (stateCode === 'MS') {
    baseProviders.push(
      {
        provider_id: 'SYN-PROV-MS-003',
        state_code: 'MS',
        synthetic_organization_name:
          '[Synthetic] Leflore & Tallahatchie Family Pediatrics',
        node_role: 'Screening_Pediatric_Clinic',
        county_fips: '28083',
        provider_lat: 33.519,
        provider_lng: -90.184,
        median_internal_wait_days: 2,
        active_waitlist_count: 6,
        monthly_slot_capacity: 70,
        accepts_medicaid: true,
        bilingual_services_listed: true,
        supported_languages: ['English', 'Spanish'],
        part_c_vendor_enrolled: true,
        tele_eval_capable: true,
        contact_title: 'Rural Delta Pediatric Nurse Practitioner',
        distance_km: 18.4,
      },
      {
        provider_id: 'SYN-PROV-MS-105',
        state_code: 'MS',
        synthetic_organization_name:
          '[Synthetic] Capitol Metro Multilingual & Autism Eval Center',
        node_role: 'Multidisciplinary_Eval_Hub',
        county_fips: '28049',
        provider_lat: 32.322,
        provider_lng: -90.205,
        median_internal_wait_days: 10,
        active_waitlist_count: 24,
        monthly_slot_capacity: 48,
        accepts_medicaid: true,
        bilingual_services_listed: true,
        supported_languages: [
          'English',
          'Spanish',
          'Vietnamese',
          'Cantonese',
          'Arabic',
        ],
        part_c_vendor_enrolled: true,
        tele_eval_capable: true,
        contact_title: 'Metro Autism & Multilingual Diagnostics Lead',
        distance_km: 2.9,
      },
      {
        provider_id: 'SYN-PROV-MS-203',
        state_code: 'MS',
        synthetic_organization_name:
          '[Synthetic] Jackson Metro Bilingual Home-Visit IFSP Team',
        node_role: 'EI_Therapy_Vendor',
        county_fips: '28049',
        provider_lat: 32.311,
        provider_lng: -90.219,
        median_internal_wait_days: 7,
        active_waitlist_count: 17,
        monthly_slot_capacity: 55,
        accepts_medicaid: true,
        bilingual_services_listed: true,
        supported_languages: ['English', 'Spanish', 'Vietnamese', 'Arabic'],
        part_c_vendor_enrolled: true,
        tele_eval_capable: true,
        contact_title: 'Metro IFSP Home-Visiting Coordinator',
        distance_km: 1.4,
      }
    );
  }

  return baseProviders;
}

export function getAgencyPerformanceForState(stateCode: StateCode): IdeaPartCAgencyPerformance[] {
  const meta = STATE_PROGRAMS[stateCode];
  return [
    {
      agency_id: `SYN-PARTC-${stateCode}-A01`,
      state_code: stateCode,
      synthetic_agency_name: `[Synthetic] ${meta.state_name} Region 1 Part C Lead District`,
      coordinator_provider_id: `SYN-PROV-${stateCode}-012`,
      timely_45d_ifsp_pct: Math.max(38.0, Number((meta.timely_ifsp_pct - 11.4).toFixed(1))),
      total_referrals_cohort: 44,
      breached_over_45d_count: 26,
      ifsp_delayed_capacity_count: 20, // ~3.3:1 capacity vs family delay ratio
      ifsp_delayed_family_count: 6,
    },
    {
      agency_id: `SYN-PARTC-${stateCode}-A02`,
      state_code: stateCode,
      synthetic_agency_name: `[Synthetic] ${meta.state_name} Region 2 Metro Part C District`,
      coordinator_provider_id: `SYN-PROV-${stateCode}-014`,
      timely_45d_ifsp_pct: Math.min(89.5, Number((meta.timely_ifsp_pct + 14.2).toFixed(1))),
      total_referrals_cohort: 38,
      breached_over_45d_count: 9,
      ifsp_delayed_capacity_count: 7,
      ifsp_delayed_family_count: 2,
    },
  ];
}

export const SAMPLE_FORM_PRESETS: SampleFormPreset[] = [
  {
    preset_id: 'PRESET_MS_1037_DELTA',
    label: 'MSDH Form 1037 #1 · Bolivar County (32m · Spanish · Zero-Vehicle)',
    short_tag: 'Delta 32m Hero Case',
    state_code: 'MS',
    coordinator_hub_id: 'SYN-PROV-MS-012',
    highlight_callout: 'Bolivar County Tract "28011950100" · Expressive Speech · 32m age-out warning + zero-vehicle NEMT guardrail',
    intake_case: {
      case_id: 'MS1037-2026-001',
      state_code: 'MS',
      coordinator_hub_id: 'SYN-PROV-MS-012',
      origin_clinic_id: 'SYN-PROV-MS-001',
      child_Display_Label: 'MSDH-1037 #001 (Mateo R., 32m — Bolivar Co.)',
      child_age_months: 32,
      concern_domain: 'Expressive Speech/Language',
      child_home_tract_geoid: '28011950100',
      medicaid_required: true,
      primary_home_language: 'Spanish',
      has_vehicle: false,
      inbound_channel: 'paper_fax',
      written_eval_consent_obtained: false,
      qualifying_medical_fast_track: false,
      referral_received_date: '2026-12-08',
      raw_referral_form_text: `MISSISSIPPI STATE DEPARTMENT OF HEALTH — FIRST STEPS EARLY INTERVENTION
OFFICIAL PEDIATRIC REFERRAL FORM (MSDH FORM 1037 — REV. 2026)
--------------------------------------------------------------------------------
SECTION A — REFERRAL SOURCE & TRANSMISSION
Referring Clinic : SYN-PROV-MS-001 ([Synthetic] Delta Community Pediatrics Clinic)
Receiving EI Hub : SYN-PROV-MS-012 ([Synthetic] Delta Region Part C Intake Hub)
Submission Mode  : Paper Fax Transmittal -> Digitized Form 1037 | Date: 2026-12-08

SECTION B — CHILD & HOUSEHOLD IDENTIFICATION
Form Tracking ID : MS1037-2026-001 | Child Age: 32 Months (4m to 36m Part C Cutoff)
MS Census Tract  : 28011950100 (Bolivar County Tract 9501 — Rural Mississippi Delta)
Home Language    : Español (Spanish interpreter & bilingual SLP team required)
Coverage / Payer : Mississippi Medicaid (CAN / Medicaid ID Active)
Household Vehicle: NO weekday vehicle access (Medicaid NEMT or Tele-Eval needed)

SECTION C — DEVELOPMENTAL SCREENING & CLINICAL CONCERN
Primary Domain   : Expressive Speech/Language (<10 single words at 32m well-child screen)
Auto-Eligibility : None (Requires Hop 2 Multidisciplinary Evaluation)

SECTION D — PARENTAL NOTICE & HOP 2 EVALUATION CONSENT
45-Day Clock     : STARTED 2026-12-08 (No consent required to open Part C referral)
Eval Consent     : PENDING written caregiver signature prior to Hop 2 Evaluation`,
    },
  },
  {
    preset_id: 'PRESET_MS_1037_JACKSON_CLIFF',
    label: 'MSDH Form 1037 #2 · West Jackson (34m Critical Age-Out Cliff)',
    short_tag: 'Jackson 34m Cliff',
    state_code: 'MS',
    coordinator_hub_id: 'SYN-PROV-MS-012',
    highlight_callout: 'Hinds County Tract "28049001800" · 34-month-old Autism Screen · ~61 days before 36m Part C cutoff!',
    intake_case: {
      case_id: 'MS1037-2026-002',
      state_code: 'MS',
      coordinator_hub_id: 'SYN-PROV-MS-012',
      origin_clinic_id: 'SYN-PROV-MS-002',
      child_Display_Label: 'MSDH-1037 #002 (Camila V., 34m — Hinds Co.)',
      child_age_months: 34,
      concern_domain: 'Social-Communication / Autism Screen',
      child_home_tract_geoid: '28049001800',
      medicaid_required: true,
      primary_home_language: 'Spanish',
      has_vehicle: false,
      inbound_channel: 'paper_fax',
      written_eval_consent_obtained: true,
      qualifying_medical_fast_track: false,
      referral_received_date: '2026-12-08',
      raw_referral_form_text: `MISSISSIPPI STATE DEPARTMENT OF HEALTH — FIRST STEPS EARLY INTERVENTION
OFFICIAL PEDIATRIC REFERRAL FORM (MSDH FORM 1037 — URGENT AGE-OUT TRIAGE)
--------------------------------------------------------------------------------
SECTION A — REFERRAL SOURCE & TRANSMISSION
Referring Clinic : SYN-PROV-MS-002 ([Synthetic] Riverbend Well-Child Screening Practice)
Receiving EI Hub : SYN-PROV-MS-012 ([Synthetic] Delta Region Part C Intake Hub)
Submission Mode  : Paper Fax Transmittal | Date: 2026-12-08

SECTION B — CHILD & HOUSEHOLD IDENTIFICATION
Form Tracking ID : MS1037-2026-002 | Child Age: 34 Months (CRITICAL 36M PART C CLIFF!)
MS Census Tract  : 28049001800 (Hinds County Tract 0018 — West Jackson)
Home Language    : Español (Spanish-speaking household)
Coverage / Payer : Mississippi Medicaid
Household Vehicle: Zero household vehicles

SECTION C — DEVELOPMENTAL SCREENING & CLINICAL CONCERN
Primary Domain   : Social-Communication / Autism Screen (Positive M-CHAT-R/F score 8)
Auto-Eligibility : None (Urgent Multidisciplinary Autism Eval required <45d)

SECTION D — PARENTAL NOTICE & HOP 2 EVALUATION CONSENT
45-Day Clock     : STARTED 2026-12-08
Eval Consent     : WRITTEN PARENTAL CONSENT SIGNED & ATTACHED`,
    },
  },
  {
    preset_id: 'PRESET_MS_1037_NICU_FASTTRACK',
    label: 'MSDH Form 1037 #3 · Humphreys County (18m NICU Fast-Track)',
    short_tag: 'Lower Delta NICU 18m',
    state_code: 'MS',
    coordinator_hub_id: 'SYN-PROV-MS-014',
    highlight_callout: 'Humphreys County Tract "28053950200" · Qualifying NICU diagnosis eligible for 16d 2-Hop Option C!',
    intake_case: {
      case_id: 'MS1037-2026-003',
      state_code: 'MS',
      coordinator_hub_id: 'SYN-PROV-MS-014',
      origin_clinic_id: 'SYN-PROV-MS-001',
      child_Display_Label: 'MSDH-1037 #003 (Jordan T., 18m — Humphreys Co.)',
      child_age_months: 18,
      concern_domain: 'Global Developmental Delay / NICU Follow-Up',
      child_home_tract_geoid: '28053950200',
      medicaid_required: true,
      primary_home_language: 'English',
      has_vehicle: false,
      inbound_channel: 'ehr_electronic_portal',
      written_eval_consent_obtained: true,
      qualifying_medical_fast_track: true,
      referral_received_date: '2026-12-08',
      raw_referral_form_text: `MISSISSIPPI STATE DEPARTMENT OF HEALTH — FIRST STEPS EARLY INTERVENTION
OFFICIAL PEDIATRIC REFERRAL FORM (MSDH FORM 1037 — NICU ESTABLISHED CONDITION)
--------------------------------------------------------------------------------
SECTION A — REFERRAL SOURCE & TRANSMISSION
Referring Clinic : SYN-PROV-MS-001 ([Synthetic] Delta Community Pediatrics Clinic)
Receiving EI Hub : SYN-PROV-MS-014 ([Synthetic] Central Capitol Part C Intake Hub)
Submission Mode  : MSDH Electronic Portal | Date: 2026-12-08

SECTION B — CHILD & HOUSEHOLD IDENTIFICATION
Form Tracking ID : MS1037-2026-003 | Child Age: 18 Months
MS Census Tract  : 28053950200 (Humphreys County Tract 9502 — Lower Delta, 47.2 km desert)
Home Language    : English
Coverage / Payer : Mississippi Medicaid
Household Vehicle: No weekday vehicle available

SECTION C — DEVELOPMENTAL SCREENING & CLINICAL CONCERN
Primary Domain   : Global Developmental Delay / NICU Follow-Up (28-week prematurity / VLBW)
Auto-Eligibility : QUALIFYING ESTABLISHED MEDICAL DIAGNOSIS ATTACHED (Interim IFSP Fast-Track)

SECTION D — PARENTAL NOTICE & HOP 2 EVALUATION CONSENT
45-Day Clock     : STARTED 2026-12-08
Eval Consent     : WRITTEN PARENTAL CONSENT SIGNED & VERIFIED`,
    },
  },
];

export function buildDefaultIntakeForState(stateCode: StateCode): SampleFormPreset {
  const existing = SAMPLE_FORM_PRESETS.find((p) => p.state_code === stateCode);
  if (existing) return existing;

  const meta = STATE_PROGRAMS[stateCode];
  const tract = ACS_TRACTS_BY_STATE[stateCode][0];
  const caseId = `NEW-${stateCode}-02`;
  return {
    preset_id: `PRESET_${stateCode}_DEFAULT`,
    label: `${meta.official_form_code} · 31m · Spanish · Medicaid`,
    short_tag: `${stateCode} Default Case`,
    state_code: stateCode,
    coordinator_hub_id: `SYN-PROV-${stateCode}-012`,
    highlight_callout: `${tract.tract_label} · GEOID ${tract.census_tract_geoid} (FIPS "${meta.state_fips}")`,
    intake_case: {
      case_id: caseId,
      state_code: stateCode,
      coordinator_hub_id: `SYN-PROV-${stateCode}-012`,
      origin_clinic_id: `SYN-PROV-${stateCode}-001`,
      child_Display_Label: `Case #${caseId} (31m Referral)`,
      child_age_months: 31,
      concern_domain: 'Expressive Speech/Language',
      child_home_tract_geoid: tract.census_tract_geoid,
      medicaid_required: true,
      primary_home_language: 'Spanish',
      has_vehicle: false,
      inbound_channel: 'paper_fax',
      written_eval_consent_obtained: false,
      qualifying_medical_fast_track: false,
      referral_received_date: '2026-12-08',
      raw_referral_form_text: `${meta.lead_agency.toUpperCase()} — ${meta.program_name.toUpperCase()}
OFFICIAL REFERRAL FORM (${meta.official_form_code})
--------------------------------------------------------------------------------
TRANSMISSION: PAPER FAX             | RECEIVED: 2026-12-08 08:30 (45-DAY STATUTORY CLOCK START)
ORIGIN CLINIC: SYN-PROV-${stateCode}-001
ASSIGNED HUB : SYN-PROV-${stateCode}-012

CHILD IDENTIFIER : CASE #${caseId} (31 MONTHS OLD — APPROACHING 36-MONTH PART C CUTOFF)
HOME CENSUS TRACT: ${tract.census_tract_geoid} (${tract.tract_label} — FIPS "${meta.state_fips}")
PRIMARY LANGUAGE : Español (Bilingual evaluation team required)
PAYER / COVERAGE : ${meta.state_name} Medicaid
HOUSEHOLD VEHICLE: Zero household vehicles reported
DEVELOPMENTAL CONCERN: Expressive Speech/Language delay noted at 30-month checkup
PARENTAL CONSENT : Initial clock active; written Hop 2 evaluation consent pending`,
    },
  };
}

export function getInitialWatchlistForState(stateCode: StateCode): ActiveInFlightCase[] {
  const providers = getProvidersForState(stateCode);
  const coord = providers.find((p) => p.provider_id.endsWith('-012'))!;
  const eval101 = providers.find((p) => p.provider_id.endsWith('-101'))!;
  const eval102 = providers.find((p) => p.provider_id.endsWith('-102'))!;
  const vendor201 = providers.find((p) => p.provider_id.endsWith('-201'))!;

  return [
    {
      case_id: `ACT-${stateCode}-408`,
      state_code: stateCode,
      child_age_months: 33,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      concern_domain: 'Social-Communication / Autism Screen',
      current_custodian_id: eval101.provider_id,
      current_custodian_name: eval101.synthetic_organization_name,
      current_custodian_role: 'Multidisciplinary_Eval_Hub',
      current_hop: 2,
      total_hops_planned: 3,
      days_elapsed: 37,
      days_remaining_to_45: 8,
      projected_completion_day: 54,
      latest_case_update: 'Paper fax queued 14d; hub lacks Spanish SLP — high bounce risk',
      responsible_contact: eval101.contact_title,
      recommended_next_step: 'Escalate Stalled Fax',
    },
    {
      case_id: `ACT-${stateCode}-411`,
      state_code: stateCode,
      child_age_months: 31,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      concern_domain: 'Expressive Speech/Language',
      current_custodian_id: coord.provider_id,
      current_custodian_name: coord.synthetic_organization_name,
      current_custodian_role: 'Part_C_Intake_Coordinator',
      current_hop: 1,
      total_hops_planned: 3,
      days_elapsed: 9,
      days_remaining_to_45: 36,
      projected_completion_day: 29,
      latest_case_update: 'Intake packet verified; awaiting signed parental consent before Hop 2 EHR release',
      responsible_contact: coord.contact_title,
      recommended_next_step: 'Request Eval Consent',
    },
    {
      case_id: `ACT-${stateCode}-415`,
      state_code: stateCode,
      child_age_months: 24,
      primary_home_language: 'English',
      medicaid_required: true,
      concern_domain: 'Gross/Fine Motor & Speech Delay',
      current_custodian_id: eval102.provider_id,
      current_custodian_name: eval102.synthetic_organization_name,
      current_custodian_role: 'Multidisciplinary_Eval_Hub',
      current_hop: 2,
      total_hops_planned: 3,
      days_elapsed: 19,
      days_remaining_to_45: 26,
      projected_completion_day: 28,
      latest_case_update: 'Eval scheduled Day 22; family needs Medicaid NEMT van confirmation (31 km)',
      responsible_contact: eval102.contact_title,
      recommended_next_step: 'Schedule NEMT Transport',
    },
    {
      case_id: `ACT-${stateCode}-419`,
      state_code: stateCode,
      child_age_months: 18,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      concern_domain: 'Global Developmental Delay / NICU Follow-Up',
      current_custodian_id: vendor201.provider_id,
      current_custodian_name: vendor201.synthetic_organization_name,
      current_custodian_role: 'EI_Therapy_Vendor',
      current_hop: 3,
      total_hops_planned: 3,
      days_elapsed: 23,
      days_remaining_to_45: 22,
      projected_completion_day: 27,
      latest_case_update: 'Evaluation complete; bilingual home-visit IFSP therapy slot ready to lock',
      responsible_contact: vendor201.contact_title,
      recommended_next_step: 'Confirm Therapy Slot',
    },
  ];
}
