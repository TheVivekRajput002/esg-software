// Official GRI Standards Catalog (Universal, Sector, and Topic Series) + SASB Standards
// Selecting any standard automatically pre-adds its corresponding KPIs to the organization's Metrics Directory.

const ESG_STANDARDS_CATALOG = [
  // =========================================================================
  // GRI UNIVERSAL STANDARDS (Apply to all organizations)
  // =========================================================================
  {
    id: 'gri_1',
    framework: 'GRI',
    series: 'Universal',
    code: 'GRI 1',
    name: 'Foundation 2021',
    pubDate: '05 Oct 2021',
    pillars: ['Governance'],
    description:
      'Sets out the purpose, key concepts, reporting principles, and requirements for reporting in accordance with the GRI Standards.',
    kpis: [
      {
        name: 'GRI Reporting Principles Compliance Rate',
        code: 'gri_1_principles_compliance',
        standardCode: 'GRI 1',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of mandatory GRI 1 reporting requirements and principles fulfilled.'
      },
      {
        name: 'Omissions with Documented Reasons',
        code: 'gri_1_omissions_count',
        standardCode: 'GRI 1-Req6',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Number of permitted disclosure omissions documented with formal justification.'
      }
    ]
  },
  {
    id: 'gri_2',
    framework: 'GRI',
    series: 'Universal',
    code: 'GRI 2',
    name: 'General Disclosures 2021',
    pubDate: '05 Oct 2021',
    pillars: ['Governance', 'Social'],
    description:
      'Organizational details, reporting practices, activities, workers, governance structure, remuneration, strategy, and stakeholder engagement.',
    kpis: [
      {
        name: 'Total Employees (Headcount)',
        code: 'gri_2_7_total_employees',
        standardCode: 'GRI 2-7',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Total number of permanent and temporary employees across all operations.'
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
        description: 'Percentage of non-executive, independent members on the highest governance body.'
      },
      {
        name: 'CEO-to-Median Worker Pay Ratio',
        code: 'gri_2_21_pay_ratio',
        standardCode: 'GRI 2-21',
        categoryCode: 'governance',
        unit: 'Ratio',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Ratio of annual total compensation for the highest-paid individual to the median employee.'
      },
      {
        name: 'Significant Non-Compliance Fines & Sanctions',
        code: 'gri_2_27_non_compliance',
        standardCode: 'GRI 2-27',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of significant instances of non-compliance with laws and regulations.'
      },
      {
        name: 'Employees Covered by Collective Bargaining',
        code: 'gri_2_30_collective_bargaining',
        standardCode: 'GRI 2-30',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of total employees covered by collective bargaining agreements.'
      }
    ]
  },
  {
    id: 'gri_3',
    framework: 'GRI',
    series: 'Universal',
    code: 'GRI 3',
    name: 'Material Topics 2021',
    pubDate: '05 Oct 2021',
    pillars: ['Governance'],
    description:
      'Step-by-step guidance on identifying, assessing, and managing the organization’s most significant material ESG topics.',
    kpis: [
      {
        name: 'Material Topics Identified & Managed',
        code: 'gri_3_2_material_topics',
        standardCode: 'GRI 3-2',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Number of formally assessed material ESG topics with active management approaches.'
      },
      {
        name: 'Material Topics with Action Targets',
        code: 'gri_3_3_material_targets_coverage',
        standardCode: 'GRI 3-3',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of material topics backed by measurable time-bound corporate targets.'
      }
    ]
  },

  // =========================================================================
  // GRI SECTOR STANDARDS (Applicable to specific sectors)
  // =========================================================================
  {
    id: 'gri_11',
    framework: 'GRI',
    series: 'Sector',
    code: 'GRI 11',
    name: 'Oil and Gas Sector 2021 V1.1',
    pubDate: '01 Jan 2026',
    pillars: ['Environmental', 'Social', 'Governance'],
    description:
      'Sector-specific disclosures for oil and gas exploration, extraction, refining, and distribution covering flaring, spills, and transition.',
    kpis: [
      {
        name: 'Hydrocarbon Flaring & Venting Volume',
        code: 'gri_11_1_flaring_volume',
        standardCode: 'GRI 11.1',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'GHG emissions resulting from routine and non-routine flaring and venting.'
      },
      {
        name: 'Significant Oil & Hydrocarbon Spills',
        code: 'gri_11_8_hydrocarbon_spills',
        standardCode: 'GRI 11.8',
        categoryCode: 'environmental',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of significant operational hydrocarbon spill events.'
      },
      {
        name: 'Low-Carbon Energy CapEx Share',
        code: 'gri_11_2_low_carbon_capex',
        standardCode: 'GRI 11.2',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Share of capital expenditure allocated to renewable and low-carbon transition projects.'
      }
    ]
  },
  {
    id: 'gri_12',
    framework: 'GRI',
    series: 'Sector',
    code: 'GRI 12',
    name: 'Coal Sector 2022 V1.1',
    pubDate: '15 Mar 2022',
    pillars: ['Environmental', 'Social'],
    description:
      'Sector disclosures for coal mining and processing covering methane emissions, land rehabilitation, and worker health.',
    kpis: [
      {
        name: 'Coal Mine Methane Emissions',
        code: 'gri_12_1_methane_emissions',
        standardCode: 'GRI 12.1',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Fugitive methane emissions released during active and closed coal mining operations.'
      },
      {
        name: 'Mined Land Rehabilitated Share',
        code: 'gri_12_5_land_rehabilitated',
        standardCode: 'GRI 12.5',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of disturbed mining land restored and rehabilitated.'
      }
    ]
  },
  {
    id: 'gri_13',
    framework: 'GRI',
    series: 'Sector',
    code: 'GRI 13',
    name: 'Agriculture, Aquaculture and Fishing Sectors 2022 V1.1',
    pubDate: '01 Jan 2026',
    pillars: ['Environmental', 'Social'],
    description:
      'Covers soil health, deforestation-free sourcing, pesticide usage, animal welfare, and food safety across agri-food chains.',
    kpis: [
      {
        name: 'Deforestation-Free Sourced Commodities',
        code: 'gri_13_3_deforestation_free',
        standardCode: 'GRI 13.3',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of agricultural raw materials verified as deforestation- and conversion-free.'
      },
      {
        name: 'Hazardous Pesticide Intensity',
        code: 'gri_13_6_pesticide_use',
        standardCode: 'GRI 13.6',
        categoryCode: 'environmental',
        unit: 'kg/ha',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Volume of regulated chemical pesticides applied per hectare of cultivated land.'
      },
      {
        name: 'Food Safety Recalls & Incidents',
        code: 'gri_13_10_food_safety',
        standardCode: 'GRI 13.10',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of product recalls due to food safety non-compliance.'
      }
    ]
  },
  {
    id: 'gri_14',
    framework: 'GRI',
    series: 'Sector',
    code: 'GRI 14',
    name: 'Mining Sector 2024 V1.1',
    pubDate: '01 Jan 2026',
    pillars: ['Environmental', 'Social', 'Governance'],
    description:
      'Sector standard for mining organizations covering tailings management, artisanal mining, closure planning, and conflict minerals.',
    kpis: [
      {
        name: 'Tailings Waste Generated',
        code: 'gri_14_6_tailings_waste',
        standardCode: 'GRI 14.6',
        categoryCode: 'environmental',
        unit: 'Metric Tons',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total volume of mineral processing tailings managed across storage facilities.'
      },
      {
        name: 'Sites with Active Closure & Reclamation Plans',
        code: 'gri_14_8_closure_plans',
        standardCode: 'GRI 14.8',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of active mining sites with financially provisioned closure plans.'
      }
    ]
  },

  // =========================================================================
  // GRI TOPIC STANDARDS — 100 SERIES (Updated 2024–2025 Environmental Topics)
  // =========================================================================
  {
    id: 'gri_101',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 101',
    name: 'Biodiversity 2024',
    pubDate: '24 Jan 2024',
    pillars: ['Environmental'],
    description:
      'Updated biodiversity standard tracking direct drivers of biodiversity loss, ecosystem restoration, and sites near protected areas.',
    kpis: [
      {
        name: 'Sites in or Adjacent to Protected Biodiversity Areas',
        code: 'gri_101_5_protected_sites',
        standardCode: 'GRI 101-5',
        categoryCode: 'environmental',
        unit: 'Count',
        calculationMethod: 'latest',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Number of operational sites located in or adjacent to areas of high biodiversity value.'
      },
      {
        name: 'Habitat Area Restored or Protected',
        code: 'gri_101_2_habitat_restored',
        standardCode: 'GRI 101-2',
        categoryCode: 'environmental',
        unit: 'Hectares',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Total land and aquatic ecosystem area restored or placed under conservation.'
      }
    ]
  },
  {
    id: 'gri_102',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 102',
    name: 'Climate Change 2025',
    pubDate: '26 Jun 2025',
    pillars: ['Environmental', 'Governance'],
    description:
      'Comprehensive climate transition planning, GHG reduction targets, carbon credits, just transition, and climate adaptation disclosures.',
    kpis: [
      {
        name: 'GHG Reduction Target Achievement',
        code: 'gri_102_1_climate_transition',
        standardCode: 'GRI 102-1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Progress toward science-aligned climate transition plan GHG reduction milestones.'
      },
      {
        name: 'Carbon Credits Retired for Offsetting',
        code: 'gri_102_10_carbon_credits',
        standardCode: 'GRI 102-10',
        categoryCode: 'environmental',
        unit: 'MT CO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Total verified carbon credits retired outside the value chain.'
      },
      {
        name: 'Climate Adaptation Investment',
        code: 'gri_102_2_adaptation_spend',
        standardCode: 'GRI 102-2',
        categoryCode: 'governance',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Annual capital allocated to physical climate risk mitigation and resilience.'
      }
    ]
  },
  {
    id: 'gri_103',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 103',
    name: 'Energy 2025',
    pubDate: '26 Jun 2025',
    pillars: ['Environmental'],
    description:
      'Updated 2025 energy standard covering renewable vs. non-renewable fuel/electricity consumption, energy intensity, and conservation.',
    kpis: [
      {
        name: 'Total Energy Consumption (2025 Standard)',
        code: 'gri_103_1_total_energy',
        standardCode: 'GRI 103-1',
        categoryCode: 'environmental',
        unit: 'MWh',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total fuel, electricity, heating, cooling, and steam consumed within the organization.'
      },
      {
        name: 'Renewable Energy Share (2025)',
        code: 'gri_103_1_renewable_pct',
        standardCode: 'GRI 103-1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Share of total energy consumption sourced from verified renewable energy.'
      },
      {
        name: 'Energy Intensity per Unit Revenue',
        code: 'gri_103_3_energy_intensity',
        standardCode: 'GRI 103-3',
        categoryCode: 'environmental',
        unit: 'MWh/$M',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total organizational energy consumption normalized by annual revenue.'
      }
    ]
  },

  // =========================================================================
  // GRI TOPIC STANDARDS — 200 SERIES (Economic & Governance)
  // =========================================================================
  {
    id: 'gri_201',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 201',
    name: 'Economic Performance 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Direct economic value generated and distributed, financial implications of climate change, and defined benefit plan obligations.',
    kpis: [
      {
        name: 'Direct Economic Value Generated',
        code: 'gri_201_1_evg',
        standardCode: 'GRI 201-1',
        categoryCode: 'governance',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Total corporate revenues and economic value generated during the reporting cycle.'
      },
      {
        name: 'Community Investments & Donations',
        code: 'gri_201_1_community_invest',
        standardCode: 'GRI 201-1',
        categoryCode: 'governance',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Voluntary donations and financial investments in community development.'
      }
    ]
  },
  {
    id: 'gri_202',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 202',
    name: 'Market Presence 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social', 'Governance'],
    description:
      'Entry-level wage ratios compared to local minimum wage and proportion of senior management hired from local communities.',
    kpis: [
      {
        name: 'Entry-Level Wage to Local Minimum Wage Ratio',
        code: 'gri_202_1_wage_ratio',
        standardCode: 'GRI 202-1',
        categoryCode: 'social',
        unit: 'Ratio',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Ratio of standard entry-level wage compared to statutory local minimum wage.'
      },
      {
        name: 'Senior Management Hired Locally',
        code: 'gri_202_2_local_mgmt',
        standardCode: 'GRI 202-2',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of senior management at significant operational locations hired locally.'
      }
    ]
  },
  {
    id: 'gri_203',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 203',
    name: 'Indirect Economic Impacts 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social', 'Governance'],
    description:
      'Infrastructure investments, services supported, and broader economic impacts on communities and local economies.',
    kpis: [
      {
        name: 'Infrastructure & Public Services Investment',
        code: 'gri_203_1_infra_invest',
        standardCode: 'GRI 203-1',
        categoryCode: 'social',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Total investment in public infrastructure and pro-bono community services.'
      }
    ]
  },
  {
    id: 'gri_204',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 204',
    name: 'Procurement Practices 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Proportion of corporate procurement budget spent on local suppliers at significant locations of operation.',
    kpis: [
      {
        name: 'Spending on Local Suppliers',
        code: 'gri_204_1_local_procurement',
        standardCode: 'GRI 204-1',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of total procurement budget spent on suppliers local to operational sites.'
      }
    ]
  },
  {
    id: 'gri_205',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 205',
    name: 'Anti-corruption 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Operations assessed for corruption risks, anti-corruption training completion, and confirmed incidents of corruption.',
    kpis: [
      {
        name: 'Operations Assessed for Corruption Risks',
        code: 'gri_205_1_corruption_assessed',
        standardCode: 'GRI 205-1',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of operational sites formally assessed for bribery and corruption risks.'
      },
      {
        name: 'Ethics & Anti-Corruption Training Completion',
        code: 'gri_205_2_ethics_training',
        standardCode: 'GRI 205-2',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of employees and board members trained on anti-corruption policies.'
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
        description: 'Total number of confirmed incidents of corruption or bribery.'
      }
    ]
  },
  {
    id: 'gri_206',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 206',
    name: 'Anti-competitive Behavior 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Legal actions pending or completed regarding anti-competitive behavior, anti-trust, and monopoly practices.',
    kpis: [
      {
        name: 'Anti-Competitive & Anti-Trust Legal Actions',
        code: 'gri_206_1_antitrust_actions',
        standardCode: 'GRI 206-1',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of legal actions for anti-competitive behavior, anti-trust, or monopoly violations.'
      }
    ]
  },
  {
    id: 'gri_207',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 207',
    name: 'Tax 2019',
    pubDate: '05 Dec 2019',
    pillars: ['Governance'],
    description:
      'Tax governance, risk management, stakeholder engagement, and country-by-country corporate tax reporting.',
    kpis: [
      {
        name: 'Effective Corporate Tax Rate',
        code: 'gri_207_4_effective_tax_rate',
        standardCode: 'GRI 207-4',
        categoryCode: 'governance',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Effective corporate income tax rate paid across all operating tax jurisdictions.'
      },
      {
        name: 'Total Corporate Tax Paid',
        code: 'gri_207_4_tax_paid',
        standardCode: 'GRI 207-4',
        categoryCode: 'governance',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Total corporate income tax remitted to tax authorities across jurisdictions.'
      }
    ]
  },

  // =========================================================================
  // GRI TOPIC STANDARDS — 300 SERIES (Environmental)
  // =========================================================================
  {
    id: 'gri_301',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 301',
    name: 'Materials 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Environmental'],
    description:
      'Total materials used by weight or volume, recycled input materials, and reclaimed products/packaging.',
    kpis: [
      {
        name: 'Total Materials Used',
        code: 'gri_301_1_materials_used',
        standardCode: 'GRI 301-1',
        categoryCode: 'environmental',
        unit: 'Metric Tons',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total weight of renewable and non-renewable raw materials used in production.'
      },
      {
        name: 'Recycled Input Materials Share',
        code: 'gri_301_2_recycled_inputs',
        standardCode: 'GRI 301-2',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of recycled input materials used to manufacture primary products and services.'
      },
      {
        name: 'Reclaimed Products & Packaging Share',
        code: 'gri_301_3_reclaimed_packaging',
        standardCode: 'GRI 301-3',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of sold products and packaging materials reclaimed at end-of-life.'
      }
    ]
  },
  {
    id: 'gri_302',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 302',
    name: 'Energy 2016',
    pubDate: '10 Oct 2016',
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
    series: 'Topic',
    code: 'GRI 303',
    name: 'Water and Effluents 2018',
    pubDate: '28 Jun 2018',
    pillars: ['Environmental'],
    description:
      'Tracks water withdrawal, water discharge, and total water consumption across operations and water-stressed regions.',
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
    series: 'Topic',
    code: 'GRI 305',
    name: 'Emissions 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Environmental'],
    description:
      'Core greenhouse gas accounting covering Scope 1 direct, Scope 2 indirect, Scope 3 value chain, GHG intensity, and air pollutants.',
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
    id: 'gri_306_2016',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 306 (2016)',
    name: 'Effluents and Waste 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Environmental'],
    description:
      'Legacy disclosure covering significant chemical/oil spills and transport of hazardous waste.',
    kpis: [
      {
        name: 'Significant Environmental Spills',
        code: 'gri_306_3_2016_spills',
        standardCode: 'GRI 306-3 (2016)',
        categoryCode: 'environmental',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of recorded significant spills of chemicals, oil, or hazardous substances.'
      }
    ]
  },
  {
    id: 'gri_306',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 306',
    name: 'Waste 2020',
    pubDate: '19 May 2020',
    pillars: ['Environmental'],
    description:
      'Measures waste generation, diversion from disposal through recycling/reuse, and hazardous waste directed to disposal.',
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
    id: 'gri_308',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 308',
    name: 'Supplier Environmental Assessment 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Environmental', 'Governance'],
    description:
      'Tracks new suppliers screened using environmental criteria and negative environmental impacts in the supply chain.',
    kpis: [
      {
        name: 'New Suppliers Screened for Environmental Criteria',
        code: 'gri_308_1_supplier_env_screened',
        standardCode: 'GRI 308-1',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of new suppliers evaluated against environmental sustainability criteria.'
      }
    ]
  },

  // =========================================================================
  // GRI TOPIC STANDARDS — 400 SERIES (Social)
  // =========================================================================
  {
    id: 'gri_401',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 401',
    name: 'Employment 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'New employee hires, employee turnover rates, full-time employee benefits, and parental leave retention.',
    kpis: [
      {
        name: 'Employee Turnover Rate',
        code: 'gri_401_1_turnover_rate',
        standardCode: 'GRI 401-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Annual voluntary and involuntary employee turnover rate across the workforce.'
      },
      {
        name: 'New Employee Hires',
        code: 'gri_401_1_new_hires',
        standardCode: 'GRI 401-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Total number of new employees hired during the reporting period.'
      },
      {
        name: 'Parental Leave Return-to-Work Rate',
        code: 'gri_401_3_parental_return',
        standardCode: 'GRI 401-3',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of employees returning to work after parental leave ended.'
      }
    ]
  },
  {
    id: 'gri_402',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 402',
    name: 'Labor/Management Relations 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Minimum notice periods regarding significant operational changes affecting employees and labor representatives.',
    kpis: [
      {
        name: 'Minimum Operational Change Notice Period',
        code: 'gri_402_1_notice_weeks',
        standardCode: 'GRI 402-1',
        categoryCode: 'social',
        unit: 'Weeks',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Minimum number of weeks notice provided to employees prior to significant operational changes.'
      }
    ]
  },
  {
    id: 'gri_403',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 403',
    name: 'Occupational Health and Safety 2018',
    pubDate: '28 Jun 2018',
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
    series: 'Topic',
    code: 'GRI 404',
    name: 'Training and Education 2016',
    pubDate: '10 Oct 2016',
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
    series: 'Topic',
    code: 'GRI 405',
    name: 'Diversity and Equal Opportunity 2016',
    pubDate: '10 Oct 2016',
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
    id: 'gri_406',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 406',
    name: 'Non-discrimination 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Total number of incidents of workplace discrimination and corrective actions taken.',
    kpis: [
      {
        name: 'Incidents of Discrimination Reported',
        code: 'gri_406_1_discrimination_incidents',
        standardCode: 'GRI 406-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of confirmed workplace discrimination incidents during the reporting period.'
      }
    ]
  },
  {
    id: 'gri_407',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 407',
    name: 'Freedom of Association and Collective Bargaining 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Operations and suppliers where workers’ right to freedom of association and collective bargaining may be at risk.',
    kpis: [
      {
        name: 'Sites at Risk for Freedom of Association',
        code: 'gri_407_1_foa_risk_sites',
        standardCode: 'GRI 407-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'latest',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Number of operations or key suppliers identified as having significant risk to freedom of association.'
      }
    ]
  },
  {
    id: 'gri_408',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 408',
    name: 'Child Labor 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Operations and suppliers assessed for significant risk of incidents of child labor and remediation measures.',
    kpis: [
      {
        name: 'Child Labor Incidents Identified',
        code: 'gri_408_1_child_labor_incidents',
        standardCode: 'GRI 408-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Number of confirmed incidents of child labor in operations or audited supply chain.'
      }
    ]
  },
  {
    id: 'gri_409',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 409',
    name: 'Forced or Compulsory Labor 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Operations and suppliers assessed for risk of forced or compulsory labor and modern slavery elimination efforts.',
    kpis: [
      {
        name: 'Forced or Compulsory Labor Incidents',
        code: 'gri_409_1_forced_labor_incidents',
        standardCode: 'GRI 409-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Number of confirmed incidents of forced or compulsory labor across operations and suppliers.'
      }
    ]
  },
  {
    id: 'gri_410',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 410',
    name: 'Security Practices 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social', 'Governance'],
    description:
      'Percentage of security personnel trained in the organization’s human rights policies and procedures.',
    kpis: [
      {
        name: 'Security Personnel Trained in Human Rights',
        code: 'gri_410_1_security_hr_training',
        standardCode: 'GRI 410-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Percentage of internal and contracted security personnel formally trained in human rights.'
      }
    ]
  },
  {
    id: 'gri_411',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 411',
    name: 'Rights of Indigenous Peoples 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Total number of identified incidents of violations involving the rights of indigenous peoples.',
    kpis: [
      {
        name: 'Indigenous Rights Violation Incidents',
        code: 'gri_411_1_indigenous_incidents',
        standardCode: 'GRI 411-1',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total number of confirmed incidents of violations involving the rights of indigenous peoples.'
      }
    ]
  },
  {
    id: 'gri_413',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 413',
    name: 'Local Communities 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Operations with implemented local community engagement, impact assessments, and development programs.',
    kpis: [
      {
        name: 'Operations with Community Engagement Programs',
        code: 'gri_413_1_community_engagement',
        standardCode: 'GRI 413-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of operational sites with active local community engagement and impact assessments.'
      }
    ]
  },
  {
    id: 'gri_414',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 414',
    name: 'Supplier Social Assessment 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social', 'Governance'],
    description:
      'New suppliers screened using social criteria and management of negative social impacts in the supply chain.',
    kpis: [
      {
        name: 'New Suppliers Screened for Social Criteria',
        code: 'gri_414_1_supplier_soc_screened',
        standardCode: 'GRI 414-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of new suppliers evaluated using labor, human rights, and social criteria.'
      }
    ]
  },
  {
    id: 'gri_415',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 415',
    name: 'Public Policy 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Total monetary value of financial and in-kind political contributions made directly and indirectly by the organization.',
    kpis: [
      {
        name: 'Total Political Contributions',
        code: 'gri_415_1_political_contributions',
        standardCode: 'GRI 415-1',
        categoryCode: 'governance',
        unit: 'USD',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Total financial and in-kind contributions to political parties, candidates, or lobbying groups.'
      }
    ]
  },
  {
    id: 'gri_416',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 416',
    name: 'Customer Health and Safety 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Social'],
    description:
      'Assessment of health and safety impacts of product and service categories and non-compliance incidents.',
    kpis: [
      {
        name: 'Products Assessed for Health & Safety Impacts',
        code: 'gri_416_1_product_safety_assessed',
        standardCode: 'GRI 416-1',
        categoryCode: 'social',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'Percentage of significant product and service categories assessed for customer health and safety.'
      },
      {
        name: 'Product Health & Safety Non-Compliance Incidents',
        code: 'gri_416_2_safety_non_compliance',
        standardCode: 'GRI 416-2',
        categoryCode: 'social',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total incidents of non-compliance with regulations concerning product health and safety.'
      }
    ]
  },
  {
    id: 'gri_417',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 417',
    name: 'Marketing and Labeling 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance', 'Social'],
    description:
      'Compliance with product and service information, sustainability labeling, and responsible marketing standards.',
    kpis: [
      {
        name: 'Product Labeling Non-Compliance Incidents',
        code: 'gri_417_2_labeling_incidents',
        standardCode: 'GRI 417-2',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Incidents of non-compliance concerning product and service information and labeling.'
      },
      {
        name: 'Marketing Communications Non-Compliance',
        code: 'gri_417_3_marketing_incidents',
        standardCode: 'GRI 417-3',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Incidents of non-compliance concerning marketing, advertising, and sustainability claims.'
      }
    ]
  },
  {
    id: 'gri_418',
    framework: 'GRI',
    series: 'Topic',
    code: 'GRI 418',
    name: 'Customer Privacy 2016',
    pubDate: '10 Oct 2016',
    pillars: ['Governance'],
    description:
      'Substantiated complaints concerning breaches of customer privacy and identified leaks, thefts, or losses of customer data.',
    kpis: [
      {
        name: 'Substantiated Customer Privacy Complaints',
        code: 'gri_418_1_privacy_complaints',
        standardCode: 'GRI 418-1',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total substantiated complaints regarding breaches of customer data privacy.'
      },
      {
        name: 'Customer Data Leaks, Thefts & Breaches',
        code: 'gri_418_1_data_breaches',
        standardCode: 'GRI 418-1',
        categoryCode: 'governance',
        unit: 'Count',
        calculationMethod: 'count',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Total identified leaks, thefts, or losses of customer personal data.'
      }
    ]
  },

  // =========================================================================
  // SASB STANDARDS (Sustainability Accounting Standards Board)
  // =========================================================================
  {
    id: 'sasb_industrial',
    framework: 'SASB',
    series: 'Industry',
    code: 'SASB RT-IG',
    name: 'Industrial Machinery & Manufacturing',
    pubDate: 'SASB 2023',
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
    series: 'Industry',
    code: 'SASB TC-SI',
    name: 'Software & IT Services',
    pubDate: 'SASB 2023',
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
    series: 'Industry',
    code: 'SASB FN-CB',
    name: 'Financials & Corporate Governance',
    pubDate: 'SASB 2023',
    pillars: ['Governance', 'Environmental'],
    description:
      'Disclosures for financial services and corporate governance focusing on privacy, whistleblower resolution, and ESG portfolio coverage.',
    kpis: [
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
    series: 'Industry',
    code: 'SASB CG-EC',
    name: 'Consumer Goods & Supply Chain',
    pubDate: 'SASB 2023',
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
  },

  // =========================================================================
  // UK DEFRA STANDARDS (SECR 2019 Guidelines, ERG 2019 & 2006 KPI Guidelines)
  // =========================================================================
  {
    id: 'ukdefra_secr_2019',
    framework: 'UK DEFRA',
    series: 'SECR / 2019',
    code: 'UK DEFRA SECR',
    name: 'Streamlined Energy & Carbon Reporting (SECR-01 to SECR-09)',
    pubDate: '2019 Guidelines',
    pillars: ['Environmental', 'Governance'],
    description:
      'Mandatory UK SECR disclosures covering global/UK energy use, Scope 1, Scope 2, Scope 3 business travel, intensity ratios, UK share, prior-year comparatives, efficiency actions, and methodology.',
    kpis: [
      {
        name: 'Energy use',
        code: 'secr_01_energy_use',
        standardCode: 'SECR-01',
        categoryCode: 'environmental',
        unit: 'kWh',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory. Quoted: global energy use. Large unquoted and LLPs: UK gas, electricity and transport fuel.'
      },
      {
        name: 'Scope 1 emissions',
        code: 'secr_02_scope1_emissions',
        standardCode: 'SECR-02',
        categoryCode: 'environmental',
        unit: 'tCO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory (Scope 1). Fuel combustion and facility operation. Quoted: global. Unquoted: UK.'
      },
      {
        name: 'Scope 2 emissions',
        code: 'secr_03_scope2_emissions',
        standardCode: 'SECR-03',
        categoryCode: 'environmental',
        unit: 'tCO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory (Scope 2). Purchased electricity, heat, steam and cooling (quoted). Purchased electricity (unquoted).'
      },
      {
        name: 'Business travel in rental or employee-owned cars',
        code: 'secr_04_business_travel',
        standardCode: 'SECR-04',
        categoryCode: 'environmental',
        unit: 'tCO2e',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory for unquoted and LLPs; voluntary for quoted (Scope 3). Where the organisation buys the fuel.'
      },
      {
        name: 'Emissions intensity ratio',
        code: 'secr_05_intensity_ratio',
        standardCode: 'SECR-05',
        categoryCode: 'environmental',
        unit: 'tCO2e per activity unit',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory (at least one). For example per £m turnover, per FTE, per m2 or per unit produced.'
      },
      {
        name: 'UK and offshore share',
        code: 'secr_06_uk_offshore_share',
        standardCode: 'SECR-06',
        categoryCode: 'environmental',
        unit: '%',
        calculationMethod: 'average',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory for quoted. UK and offshore proportion of global energy and emissions.'
      },
      {
        name: 'Prior-year figures',
        code: 'secr_07_prior_year_figures',
        standardCode: 'SECR-07',
        categoryCode: 'governance',
        unit: 'Same as metric',
        calculationMethod: 'latest',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'SECR mandatory after first year. Comparative value for each reported figure.'
      },
      {
        name: 'Energy efficiency actions',
        code: 'secr_08_efficiency_actions',
        standardCode: 'SECR-08',
        categoryCode: 'governance',
        unit: 'Text',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'SECR mandatory. Narrative disclosure of energy efficiency actions taken in the reporting year.'
      },
      {
        name: 'Methodology',
        code: 'secr_09_methodology',
        standardCode: 'SECR-09',
        categoryCode: 'governance',
        unit: 'Text',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: true,
        description: 'SECR mandatory. Calculation method, emission factor set and year, and any estimates used.'
      }
    ]
  },
  {
    id: 'ukdefra_erg_2019',
    framework: 'UK DEFRA',
    series: 'ERG / 2019',
    code: 'UK DEFRA ERG',
    name: 'Environmental Reporting Guidelines (ERG-W01 to ERG-B01)',
    pubDate: '2019 Guidelines',
    pillars: ['Environmental'],
    description:
      'Voluntary 2019 UK DEFRA Environmental Reporting Guidelines covering water supply/abstraction/return, waste & destinations, key materials, pollutants, and biodiversity.',
    kpis: [
      {
        name: 'Mains water supplied',
        code: 'erg_w01_mains_water',
        standardCode: 'ERG-W01',
        categoryCode: 'environmental',
        unit: 'm3',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Voluntary (2019 guidelines). Annual volume of mains water supplied.'
      },
      {
        name: 'Water directly abstracted',
        code: 'erg_w02_water_abstracted',
        standardCode: 'ERG-W02',
        categoryCode: 'environmental',
        unit: 'm3',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Voluntary (2019 guidelines). Volume of water actually taken, not the licensed volume.'
      },
      {
        name: 'Water returned to source',
        code: 'erg_w03_water_returned',
        standardCode: 'ERG-W03',
        categoryCode: 'environmental',
        unit: 'm3',
        calculationMethod: 'sum',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Voluntary (2019 guidelines). Water returned to source; compare with volume supplied and abstracted.'
      },
      {
        name: 'Total waste',
        code: 'erg_s01_total_waste',
        standardCode: 'ERG-S01',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Voluntary (2019 guidelines). Total waste broken down by material, including hazardous and WEEE.'
      },
      {
        name: 'Waste by destination',
        code: 'erg_s02_waste_destination',
        standardCode: 'ERG-S02',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Voluntary (2019 guidelines). Waste split by reuse, recycling, energy recovery, and landfill.'
      },
      {
        name: 'Key materials consumed',
        code: 'erg_m01_key_materials',
        standardCode: 'ERG-M01',
        categoryCode: 'environmental',
        unit: 'tonnes (timber in m3)',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: 'Voluntary (2019 guidelines). Changes in consumption of key raw materials.'
      },
      {
        name: 'Emissions to air, land and water',
        code: 'erg_e01_emissions_air_land_water',
        standardCode: 'ERG-E01',
        categoryCode: 'environmental',
        unit: 'tonnes or kg',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: 'Voluntary (2019 guidelines). By pollutant and medium; spills (number and volume); permit performance.'
      },
      {
        name: 'Biodiversity priority indicator',
        code: 'erg_b01_biodiversity_priority',
        standardCode: 'ERG-B01',
        categoryCode: 'environmental',
        unit: 'Organisation-defined',
        calculationMethod: 'latest',
        preferredDirection: 'higher',
        isKPI: false,
        description: 'Voluntary (2019 guidelines). One or two priority biodiversity indicators tracked over time.'
      }
    ]
  },
  {
    id: 'ukdefra_kpi_2006_emissions',
    framework: 'UK DEFRA',
    series: '2006 KPI',
    code: 'UK DEFRA KPI 01–13',
    name: '2006 Guidelines: Emissions to Air, Water & Land',
    pubDate: '2006 Guidelines',
    pillars: ['Environmental'],
    description:
      'UK DEFRA 2006 voluntary environmental KPIs covering emissions to air (GHGs, acid rain, particles, ODS, VOCs, metals), water (nutrients, metals), and land (pesticides, metals, acids, waste, radioactive waste).',
    kpis: [
      {
        name: 'Greenhouse gases',
        code: 'defra_kpi_01_ghg',
        standardCode: 'KPI-01',
        categoryCode: 'environmental',
        unit: 'tonnes per gas (also tCO2e)',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (use SECR rows). CO2, CH4, N2O, HFCs, PFCs, SF6. Activity data x conversion factor, or monitoring.'
      },
      {
        name: 'Acid rain, eutrophication and smog precursors',
        code: 'defra_kpi_02_acid_rain',
        standardCode: 'KPI-02',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Emissions to air). SO2, NOx, NH3, CO.'
      },
      {
        name: 'Dust and particles',
        code: 'defra_kpi_03_dust_particles',
        standardCode: 'KPI-03',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to air). Primary particulate matter, by particle size.'
      },
      {
        name: 'Ozone depleting substances',
        code: 'defra_kpi_04_ods',
        standardCode: 'KPI-04',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Emissions to air). By substance type, including leaks.'
      },
      {
        name: 'Volatile organic compounds',
        code: 'defra_kpi_05_vocs',
        standardCode: 'KPI-05',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to air). Total VOCs; name any large single compound.'
      },
      {
        name: 'Metal emissions to air',
        code: 'defra_kpi_06_metals_air',
        standardCode: 'KPI-06',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to air). By metal, particle size and point or dispersed source.'
      },
      {
        name: 'Nutrients and organic pollutants',
        code: 'defra_kpi_07_nutrients_water',
        standardCode: 'KPI-07',
        categoryCode: 'environmental',
        unit: 'm3 effluent; kg pollutant per m3',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Emissions to water). Effluent volume and content, BOD, COD, TOC, suspended solids, spills.'
      },
      {
        name: 'Metal emissions to water',
        code: 'defra_kpi_08_metals_water',
        standardCode: 'KPI-08',
        categoryCode: 'environmental',
        unit: 'kg',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to water). By metal, with sampling method.'
      },
      {
        name: 'Pesticides and fertilisers',
        code: 'defra_kpi_09_pesticides',
        standardCode: 'KPI-09',
        categoryCode: 'environmental',
        unit: 'kg applied',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to land). Total weight applied; optionally hectares treated.'
      },
      {
        name: 'Metal emissions to land',
        code: 'defra_kpi_10_metals_land',
        standardCode: 'KPI-10',
        categoryCode: 'environmental',
        unit: 'tonnes or kg',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to land). Metal emissions to land by metal.'
      },
      {
        name: 'Acids and organic pollutants to land',
        code: 'defra_kpi_11_acids_land',
        standardCode: 'KPI-11',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Emissions to land). By chemical; number of spills and significant volumes.'
      },
      {
        name: 'Waste (DEFRA KPI-12)',
        code: 'defra_kpi_12_waste',
        standardCode: 'KPI-12',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Emissions to land). By material and route: landfill, incinerated, recycled, reused.'
      },
      {
        name: 'Radioactive waste',
        code: 'defra_kpi_13_radioactive_waste',
        standardCode: 'KPI-13',
        categoryCode: 'environmental',
        unit: 'kg or tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Emissions to land). High, intermediate and low level radioactive waste.'
      }
    ]
  },
  {
    id: 'ukdefra_kpi_2006_resources',
    framework: 'UK DEFRA',
    series: '2006 KPI',
    code: 'UK DEFRA KPI 14–22',
    name: '2006 Guidelines: Resource Use & Extraction',
    pubDate: '2006 Guidelines',
    pillars: ['Environmental'],
    description:
      'UK DEFRA 2006 voluntary resource-use KPIs covering water abstraction, oil & natural gas extraction, metals, coal, minerals, aggregates, forestry, and agricultural produce.',
    kpis: [
      {
        name: 'Water use and abstraction',
        code: 'defra_kpi_14_water_abstraction',
        standardCode: 'KPI-14',
        categoryCode: 'environmental',
        unit: 'm3',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: true,
        description: '2006 voluntary (Resource use). Direct abstraction; supplied water is a supply chain impact.'
      },
      {
        name: 'Natural gas (extraction)',
        code: 'defra_kpi_15_natural_gas_extraction',
        standardCode: 'KPI-15',
        categoryCode: 'environmental',
        unit: 'm3 or barrels of oil equivalent',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Gas extracted, not gas burned.'
      },
      {
        name: 'Oil (extraction)',
        code: 'defra_kpi_16_oil_extraction',
        standardCode: 'KPI-16',
        categoryCode: 'environmental',
        unit: 'm3 or barrels of oil equivalent',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Crude oil extracted, not oil burned.'
      },
      {
        name: 'Metals (extraction)',
        code: 'defra_kpi_17_metals_extraction',
        standardCode: 'KPI-17',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). By metal; mined only.'
      },
      {
        name: 'Coal (extraction)',
        code: 'defra_kpi_18_coal_extraction',
        standardCode: 'KPI-18',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). By coal type and deep or open cast.'
      },
      {
        name: 'Minerals (extraction)',
        code: 'defra_kpi_19_minerals_extraction',
        standardCode: 'KPI-19',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Mineral (not ore), by type.'
      },
      {
        name: 'Aggregates (extraction)',
        code: 'defra_kpi_20_aggregates_extraction',
        standardCode: 'KPI-20',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Primary aggregates, by type.'
      },
      {
        name: 'Forestry',
        code: 'defra_kpi_21_forestry',
        standardCode: 'KPI-21',
        categoryCode: 'environmental',
        unit: 'm3',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Timber harvested by wood type, source area, legality and sustainability.'
      },
      {
        name: 'Agricultural produce',
        code: 'defra_kpi_22_agricultural_produce',
        standardCode: 'KPI-22',
        categoryCode: 'environmental',
        unit: 'tonnes',
        calculationMethod: 'sum',
        preferredDirection: 'lower',
        isKPI: false,
        description: '2006 voluntary (Resource use). Wet weight, by type or species.'
      }
    ]
  }
];

module.exports = { ESG_STANDARDS_CATALOG };
