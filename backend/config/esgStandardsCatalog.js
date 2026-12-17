// Curated ESG Reporting Standards Catalog (GRI & SASB)
// Each standard defines pre-configured KPIs that can be automatically added to an organization's metrics directory.

const ESG_STANDARDS_CATALOG = [
  // ==========================================
  // GRI STANDARDS (Global Reporting Initiative)
  // ==========================================
  {
    id: 'gri_302',
    framework: 'GRI',
    code: 'GRI 302',
    name: 'Energy',
    pillars: ['Environmental'],
    description:
      'Disclosures on energy consumption within and outside the organization, energy intensity, and reductions in energy usage.',
    kpis: [
      {
        name: 'Electricity Consumption',
        code: 'gri_302_1_electricity',
        standardCode: 'GRI 302-1',
        categoryCode: 'environmental',
        unit: 'MWh',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total electricity consumed within the organization from grid and self-generated sources.'
      },
      {
        name: 'Renewable Energy Share',
        code: 'gri_302_1_renewable_share',
        standardCode: 'GRI 302-1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of total organizational energy consumption derived from renewable sources.'
      },
      {
        name: 'Energy Intensity Ratio',
        code: 'gri_302_3_energy_intensity',
        standardCode: 'GRI 302-3',
        categoryCode: 'environmental',
        unit: 'MWh/$M',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Energy consumption relative to organizational revenue or production output.'
      },
      {
        name: 'Reduction of Energy Consumption',
        code: 'gri_302_4_energy_reduction',
        standardCode: 'GRI 302-4',
        categoryCode: 'environmental',
        unit: 'MWh',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Energy savings achieved through conservation and efficiency initiatives.'
      }
    ]
  },
  {
    id: 'gri_303',
    framework: 'GRI',
    code: 'GRI 303',
    name: 'Water and Effluents',
    pillars: ['Environmental'],
    description:
      'Tracks water withdrawal, discharge, and consumption across operations, including water-stressed regions.',
    kpis: [
      {
        name: 'Water Withdrawal',
        code: 'gri_303_3_water_withdrawal',
        standardCode: 'GRI 303-3',
        categoryCode: 'environmental',
        unit: 'm³',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total volume of water withdrawn from municipal, surface, and groundwater sources.'
      },
      {
        name: 'Water Discharge Volume',
        code: 'gri_303_4_water_discharge',
        standardCode: 'GRI 303-4',
        categoryCode: 'environmental',
        unit: 'm³',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Total effluents and water discharged to surface water, groundwater, or third-party utilities.'
      },
      {
        name: 'Water Recycled & Reused Share',
        code: 'gri_303_5_water_recycled',
        standardCode: 'GRI 303-5',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of total water consumption recycled or reclaimed in operational processes.'
      }
    ]
  },
  {
    id: 'gri_305',
    framework: 'GRI',
    code: 'GRI 305',
    name: 'Emissions (GHG)',
    pillars: ['Environmental'],
    description:
      'Core greenhouse gas accounting covering Scope 1 direct, Scope 2 indirect, Scope 3 value chain, and emissions intensity.',
    kpis: [
      {
        name: 'Scope 1 Direct GHG Emissions',
        code: 'gri_305_1_scope1',
        standardCode: 'GRI 305-1',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Gross direct (Scope 1) GHG emissions from owned or controlled combustion and fleet sources.'
      },
      {
        name: 'Scope 2 Location-based GHG',
        code: 'gri_305_2_scope2',
        standardCode: 'GRI 305-2',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Gross energy indirect (Scope 2) GHG emissions from purchased electricity, steam, heating, and cooling.'
      },
      {
        name: 'Scope 3 Value Chain GHG Emissions',
        code: 'gri_305_3_scope3',
        standardCode: 'GRI 305-3',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Other indirect (Scope 3) GHG emissions across upstream and downstream value chain activities.'
      },
      {
        name: 'GHG Emissions Intensity',
        code: 'gri_305_4_ghg_intensity',
        standardCode: 'GRI 305-4',
        categoryCode: 'environmental',
        unit: 'MT CO2e/$M',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Ratio of Scope 1 & 2 GHG emissions per million dollars of corporate revenue.'
      }
    ]
  },
  {
    id: 'gri_306',
    framework: 'GRI',
    code: 'GRI 306',
    name: 'Waste & Circularity',
    pillars: ['Environmental'],
    description:
      'Measures waste generation, diversion from disposal through recycling/reuse, and hazardous waste handling.',
    kpis: [
      {
        name: 'Total Waste Generated',
        code: 'gri_306_3_waste_generated',
        standardCode: 'GRI 306-3',
        categoryCode: 'environmental',
        unit: 'Metric Tons',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total weight of hazardous and non-hazardous operational waste generated.'
      },
      {
        name: 'Waste Diverted from Disposal',
        code: 'gri_306_4_waste_diverted',
        standardCode: 'GRI 306-4',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of total waste diverted from landfill via recycling, composting, or reuse.'
      },
      {
        name: 'Hazardous Waste Directed to Disposal',
        code: 'gri_306_5_hazardous_waste',
        standardCode: 'GRI 306-5',
        categoryCode: 'environmental',
        unit: 'Metric Tons',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total weight of regulated hazardous waste directed to incineration or landfill disposal.'
      }
    ]
  },
  {
    id: 'gri_403',
    framework: 'GRI',
    code: 'GRI 403',
    name: 'Occupational Health & Safety',
    pillars: ['Social'],
    description:
      'Evaluates workplace safety performance, injury frequency rates, and health & safety management system coverage.',
    kpis: [
      {
        name: 'Lost Time Injury Frequency Rate (LTIFR)',
        code: 'gri_403_9_ltifr',
        standardCode: 'GRI 403-9',
        categoryCode: 'social',
        unit: 'Rate/1M hrs',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Number of lost-time work-related injuries per 1,000,000 hours worked.'
      },
      {
        name: 'Recordable Work-Related Injuries',
        code: 'gri_403_9_recordable_injuries',
        standardCode: 'GRI 403-9',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of recordable work-related injuries across employees and contractors.'
      },
      {
        name: 'Workers Covered by OHS System',
        code: 'gri_403_8_ohs_coverage',
        standardCode: 'GRI 403-8',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of employees and supervised workers covered by an audited OHS management system.'
      }
    ]
  },
  {
    id: 'gri_404',
    framework: 'GRI',
    code: 'GRI 404',
    name: 'Training & Education',
    pillars: ['Social'],
    description:
      'Monitors employee skill development, average annual training hours, and career performance reviews.',
    kpis: [
      {
        name: 'Average Training Hours per Employee',
        code: 'gri_404_1_training_hours',
        standardCode: 'GRI 404-1',
        categoryCode: 'social',
        unit: 'Hours',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Average hours of professional and compliance training completed per employee per year.'
      },
      {
        name: 'Employees Receiving Performance Reviews',
        code: 'gri_404_3_performance_reviews',
        standardCode: 'GRI 404-3',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of total workforce receiving regular performance and career development reviews.'
      }
    ]
  },
  {
    id: 'gri_405',
    framework: 'GRI',
    code: 'GRI 405',
    name: 'Diversity & Equal Opportunity',
    pillars: ['Social', 'Governance'],
    description:
      'Covers gender diversity across governance bodies and workforce, leadership representation, and equal pay ratio.',
    kpis: [
      {
        name: 'Workforce Gender Diversity',
        code: 'gri_405_1_workforce_diversity',
        standardCode: 'GRI 405-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of women represented across the total active corporate workforce.'
      },
      {
        name: 'Women in Management Roles',
        code: 'gri_405_1_women_management',
        standardCode: 'GRI 405-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of management and executive leadership positions held by women.'
      },
      {
        name: 'Gender Pay Ratio (Female to Male)',
        code: 'gri_405_2_pay_ratio',
        standardCode: 'GRI 405-2',
        categoryCode: 'social',
        unit: 'Ratio',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Ratio of basic salary and remuneration of women to men across equivalent employee categories.'
      },
      {
        name: 'Board Gender Diversity',
        code: 'gri_405_1_board_diversity',
        standardCode: 'GRI 405-1',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of corporate board of directors seats held by women.'
      }
    ]
  },
  {
    id: 'gri_205',
    framework: 'GRI',
    code: 'GRI 205',
    name: 'Anti-Corruption & Ethics',
    pillars: ['Governance'],
    description:
      'Disclosures on anti-corruption training, confirmed bribery incidents, and independent board governance.',
    kpis: [
      {
        name: 'Ethics & Anti-Corruption Training Completion',
        code: 'gri_205_2_ethics_training',
        standardCode: 'GRI 205-2',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of employees and board members trained on anti-corruption policies and procedures.'
      },
      {
        name: 'Confirmed Incidents of Corruption',
        code: 'gri_205_3_corruption_incidents',
        standardCode: 'GRI 205-3',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of confirmed incidents of corruption or bribery during the reporting period.'
      },
      {
        name: 'Independent Board Directors',
        code: 'gri_2_9_independent_board',
        standardCode: 'GRI 2-9',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of non-executive, independent directors serving on the corporate board.'
      }
    ]
  },

  // ==========================================
  // SASB STANDARDS (Sustainability Accounting Standards Board)
  // ==========================================
  {
    id: 'sasb_industrial',
    framework: 'SASB',
    code: 'SASB RT-IG',
    name: 'Industrial Machinery & Manufacturing',
    pillars: ['Environmental', 'Social'],
    description:
      'Financially material sustainability disclosures for manufacturing and industrial operations covering energy, waste, and safety.',
    kpis: [
      {
        name: 'Grid Electricity Consumed',
        code: 'sasb_rt_ig_130a_1_grid',
        standardCode: 'RT-IG-130a.1',
        categoryCode: 'environmental',
        unit: 'MWh',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total grid electricity consumed in industrial manufacturing facilities.'
      },
      {
        name: 'Hazardous Waste Recycled Share',
        code: 'sasb_rt_ig_150a_1_haz_recycled',
        standardCode: 'RT-IG-150a.1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of industrial hazardous waste recovered and recycled.'
      },
      {
        name: 'Total Recordable Incident Rate (TRIR)',
        code: 'sasb_rt_ig_320a_1_trir',
        standardCode: 'RT-IG-320a.1',
        categoryCode: 'social',
        unit: 'Rate',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'OSHA-aligned total recordable incident rate for manufacturing employees.'
      }
    ]
  },
  {
    id: 'sasb_tech',
    framework: 'SASB',
    code: 'SASB TC-SI',
    name: 'Software & IT Services',
    pillars: ['Environmental', 'Social', 'Governance'],
    description:
      'Material ESG indicators for technology enterprises covering data center energy, cybersecurity, and technical workforce diversity.',
    kpis: [
      {
        name: 'Data Center & Cloud Energy Consumption',
        code: 'sasb_tc_si_130a_1_dc_energy',
        standardCode: 'TC-SI-130a.1',
        categoryCode: 'environmental',
        unit: 'MWh',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total energy consumed by data centers and compute infrastructure.'
      },
      {
        name: 'Data Breaches & Security Incidents',
        code: 'sasb_tc_si_230a_1_breaches',
        standardCode: 'TC-SI-230a.1',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Number of reportable data breaches involving personally identifiable information (PII).'
      },
      {
        name: 'Employee Engagement Score',
        code: 'sasb_tc_si_330a_2_engagement',
        standardCode: 'TC-SI-330a.2',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of employees reporting positive engagement in annual workforce surveys.'
      },
      {
        name: 'Technical Staff Diversity Representation',
        code: 'sasb_tc_si_330a_3_tech_diversity',
        standardCode: 'TC-SI-330a.3',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of underrepresented gender and racial/ethnic groups in technical roles.'
      }
    ]
  },
  {
    id: 'sasb_financials',
    framework: 'SASB',
    code: 'SASB FN-CB',
    name: 'Financials & Corporate Governance',
    pillars: ['Governance', 'Environmental'],
    description:
      'Disclosures for financial services and corporate governance focusing on privacy, whistleblower resolution, and ESG portfolio coverage.',
    kpis: [
      {
        name: 'Customer Privacy Complaints Substantiated',
        code: 'sasb_fn_cb_230a_1_privacy',
        standardCode: 'FN-CB-230a.1',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of substantiated complaints regarding breaches of customer data privacy.'
      },
      {
        name: 'Whistleblower & Ethics Cases Resolved',
        code: 'sasb_fn_cb_510a_2_whistleblower',
        standardCode: 'FN-CB-510a.2',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of whistleblower and ethics hotline cases investigated and closed within SLA.'
      },
      {
        name: 'Financed Emissions Disclosure Coverage',
        code: 'sasb_fn_cb_410a_2_financed_ghg',
        standardCode: 'FN-CB-410a.2',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of corporate lending or investment portfolio assessed for financed GHG emissions.'
      }
    ]
  },
  {
    id: 'sasb_consumer',
    framework: 'SASB',
    code: 'SASB CG-EC',
    name: 'Consumer Goods & Supply Chain',
    pillars: ['Environmental', 'Social'],
    description:
      'Addresses sustainable packaging, logistics emissions, and supplier ESG compliance audits across retail and consumer operations.',
    kpis: [
      {
        name: 'Recyclable or Reusable Packaging Share',
        code: 'sasb_cg_ec_410a_1_packaging',
        standardCode: 'CG-EC-410a.1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of product packaging weight that is recyclable, reusable, or compostable.'
      },
      {
        name: 'Logistics & Fleet GHG Emissions',
        code: 'sasb_cg_ec_410a_2_logistics_ghg',
        standardCode: 'CG-EC-410a.2',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Greenhouse gas emissions generated from product transportation and delivery fleets.'
      },
      {
        name: 'Suppliers Audited for ESG Compliance',
        code: 'sasb_cg_aa_430a_1_supplier_audits',
        standardCode: 'CG-AA-430a.1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of Tier 1 suppliers audited for labor, environmental, and ethics compliance.'
      }
    ]
  }
];

module.exports = { ESG_STANDARDS_CATALOG };
