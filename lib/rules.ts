// NCR rules that bear on a biomass thermic fluid heater at a food processing unit in Noida.
// Written from the regulators' own pages and news reports of their orders; wording is ours.
// Checked on 29 November 2026. These change often: confirm with UPPCB before ordering.

export const RULES_CHECKED = "29 November 2026";
export const PM_LIMIT_MG = 50; // CAQM Direction 98, in force for covered units from 1 October 2026

export type RuleStatus = "In force" | "Temporary" | "Being drafted" | "No specific rule" | "Set by your consent" | "Good practice";
export type Rule = {
  title: string;
  text: string;
  status: RuleStatus;
  sources: { label: string; url: string }[];
};
export type RuleGroup = { id: "fuel" | "emissions" | "ash"; title: string; rules: Rule[] };

const D98 = { label: "CAQM Direction 98", url: "https://caqm.nic.in/FileUploadDomain/WebsiteDocument/Home/News/Direction%20No-9866cc9162-5c19-49c5-a836-be302e9053af.pdf" };
const PIB_FUELS = { label: "PIB, approved fuel list", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1887103" };

export const RULE_GROUPS: RuleGroup[] = [
  {
    id: "fuel",
    title: "Using biomass as fuel",
    rules: [
      {
        title: "Biomass is an approved fuel in Noida",
        text: "Pellets and briquettes of biomass or farm residue are on CAQM's approved fuel list for industrial boilers in NCR outside Delhi (Direction 65, June 2022). The list names boilers, so ask UPPCB to confirm in writing that the thermic fluid heater is covered.",
        status: "In force",
        sources: [PIB_FUELS],
      },
      {
        title: "Revise the consent to operate first",
        text: "A unit moving to biomass has to apply for and receive a revised consent to operate from the state board, recording the permission to burn biomass and the emission limit (Direction 62, March 2022).",
        status: "In force",
        sources: [{ label: "PTI report of Direction 62", url: "https://theprint.in/india/industries-in-ncr-areas-not-having-png-should-switch-to-biomass-fuels-by-year-end-air-quality-panel/881801/" }],
      },
      {
        title: "Only listed fuels: no coal, no loose waste",
        text: "Coal has been banned for NCR industry since 1 January 2023. Burning a fuel that is not on the list brings immediate closure and environmental compensation, so buy only pellets or briquettes and keep the fuel invoices.",
        status: "In force",
        sources: [PIB_FUELS],
      },
      {
        title: "The gas-shortage relaxation is separate",
        text: "Since 13 March 2026 CAQM has let NCR units burn biomass, diesel or RDF pellets in place of gas, a month or two at a time. The last extension we could confirm ran to 13 September 2026. A Noida unit does not depend on it to use biomass.",
        status: "Temporary",
        sources: [{ label: "Summary of CAQM order, 13 Aug 2026", url: "https://www.corpseed.com/law-update/caqm-extends-fuel-relaxation-in-ncr-till-13-september-2026" }],
      },
    ],
  },
  {
    id: "emissions",
    title: "Stack emissions and monitoring",
    rules: [
      {
        title: `Dust limit is ${PM_LIMIT_MG} mg/Nm³, down from 80`,
        text: "Direction 98 (20 February 2026, amended 30 July 2026) caps particulate matter at 50 mg/Nm³ for food processing units with boilers or thermic fluid heaters anywhere in Delhi-NCR. It has applied since 1 October 2026 and replaces the 80 mg/Nm³ limit of 2022.",
        status: "In force",
        sources: [D98],
      },
      {
        title: "Bag filter, with the work order on record",
        text: "Covered units register on apcd.cpcb.gov.in and must show a work order for a pollution control device, or an adequacy report. On 30 October 2026 CPCB told the state boards to issue closure notices to units that cannot. Direction 98's background favours fabric (bag) filters for boilers.",
        status: "In force",
        sources: [{ label: "Report of CPCB direction, 30 Oct 2026", url: "https://www.nationalheraldindia.com/environment/central-pollution-control-board-orders-closure-of-delhi-ncr-industries-without-pollution-control-devices" }, D98],
      },
      {
        title: "Online dust monitor and camera on the stack",
        text: "CPCB has directed NCR boards to make food processing units fit an online continuous monitor for particulate matter on the boiler stack, with a PTZ camera on the stack and the monitor port. Only CSIR-NPL certified monitors are accepted.",
        status: "In force",
        sources: [
          { label: "Report of CPCB directions", url: "https://www.tribuneindia.com/news/haryana/poor-aqi-set-up-monitoring-systems-ncr-industries-told/amp" },
          { label: "Summary of CPCB direction", url: "https://lexplosion.in/installation-of-ocems-operating-in-air-polluting-industries-operating-in-ncr-delhi/" },
          { label: "Note on certified monitors", url: "https://teamleaseregtech.com/updates/article/49815/cpcb-brief-on-directions-regarding-ocems-installation/" },
          { label: "Report of camera order, Oct 2026", url: "https://www.newkerala.com/news/a/caqm-mandates-installation-ptz-cameras-industries-check-air-687.htm" },
        ],
      },
    ],
  },
  {
    id: "ash",
    title: "Handling the ash",
    rules: [
      {
        title: "No ash rule written for biomass yet",
        text: "The Ash Utilisation Notification of 2021, with its full-use targets and penalties, binds coal and lignite power plants. It does not cover a biomass heater.",
        status: "No specific rule",
        sources: [{ label: "PIB, fly ash management", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2147745&reg=48&lang=2" }],
      },
      {
        title: "CPCB guidelines are on the way",
        text: "The National Green Tribunal (OA 152/2022) told CPCB to write separate guidelines for storing, moving and using ash from biomass, wood, RDF and farm-waste fuels. CPCB invited proposals for them in 2026. We found no final version.",
        status: "Being drafted",
        sources: [{ label: "Note on the CPCB request for proposals", url: "https://www.corpseed.com/knowledge-centre/cpcb-guidelines-on-ash-generated-from-non-coal-based-industries" }],
      },
      {
        title: "Until then, the consent conditions decide",
        text: "One Uttar Pradesh consent for a boiler burning rice husk required fly ash to be stored separately, following CPCB guidelines, so that it causes no harm. Expect your revised consent to say how the ash is stored and where it goes.",
        status: "Set by your consent",
        sources: [{ label: "CPCB report to the NGT, OA 152/2022", url: "https://www.greentribunal.gov.in/sites/default/files/news_updates/Report%20by%20CPCB%20in%20OA%20No.%20152%20of%202022%20(Ghanshyam%20Singh%20Pasi%20Vs.%20State%20of%20U.P.%20&%20Ors).pdf" }],
      },
      {
        title: "What a careful plant does meanwhile",
        text: "Keep ash in a covered, walled bay away from the food line. Damp it before loading and move it in covered trucks. Log the tonnes that leave and who takes them, such as brick and block makers or composters, and do not dump it on open land.",
        status: "Good practice",
        sources: [],
      },
    ],
  },
];
