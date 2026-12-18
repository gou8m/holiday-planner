/** Static location metadata (names + ISO 3166-2 codes). This is not holiday data. */
export interface Region {
  code: string;
  name: string;
}

export const COUNTRIES: Record<string, string> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  AU: "Australia",
  CA: "Canada",
  SG: "Singapore",
  DE: "Germany",
  FR: "France",
  AE: "UAE",
};

export const WORK_COUNTRIES = ["IN", "US", "GB", "AU", "CA", "SG"];
export const CLIENT_COUNTRIES = ["GB", "US", "IN", "AU", "CA", "DE", "FR", "SG", "AE"];

const r = (code: string, name: string): Region => ({ code, name });

export const REGIONS: Record<string, Region[]> = {
  IN: [
    r("IN-TG", "Telangana"), r("IN-AP", "Andhra Pradesh"), r("IN-KA", "Karnataka"), r("IN-TN", "Tamil Nadu"),
    r("IN-MH", "Maharashtra"), r("IN-KL", "Kerala"), r("IN-DL", "Delhi"), r("IN-UP", "Uttar Pradesh"),
    r("IN-WB", "West Bengal"), r("IN-OTHER", "Other"),
  ],
  GB: [r("GB-ENG", "England"), r("GB-WLS", "Wales"), r("GB-SCT", "Scotland"), r("GB-NIR", "Northern Ireland")],
  US: [
    r("US-AL","Alabama"),r("US-AK","Alaska"),r("US-AZ","Arizona"),r("US-AR","Arkansas"),r("US-CA","California"),
    r("US-CO","Colorado"),r("US-CT","Connecticut"),r("US-DE","Delaware"),r("US-DC","District of Columbia"),
    r("US-FL","Florida"),r("US-GA","Georgia"),r("US-HI","Hawaii"),r("US-ID","Idaho"),r("US-IL","Illinois"),
    r("US-IN","Indiana"),r("US-IA","Iowa"),r("US-KS","Kansas"),r("US-KY","Kentucky"),r("US-LA","Louisiana"),
    r("US-ME","Maine"),r("US-MD","Maryland"),r("US-MA","Massachusetts"),r("US-MI","Michigan"),r("US-MN","Minnesota"),
    r("US-MS","Mississippi"),r("US-MO","Missouri"),r("US-MT","Montana"),r("US-NE","Nebraska"),r("US-NV","Nevada"),
    r("US-NH","New Hampshire"),r("US-NJ","New Jersey"),r("US-NM","New Mexico"),r("US-NY","New York"),
    r("US-NC","North Carolina"),r("US-ND","North Dakota"),r("US-OH","Ohio"),r("US-OK","Oklahoma"),r("US-OR","Oregon"),
    r("US-PA","Pennsylvania"),r("US-RI","Rhode Island"),r("US-SC","South Carolina"),r("US-SD","South Dakota"),
    r("US-TN","Tennessee"),r("US-TX","Texas"),r("US-UT","Utah"),r("US-VT","Vermont"),r("US-VA","Virginia"),
    r("US-WA","Washington"),r("US-WV","West Virginia"),r("US-WI","Wisconsin"),r("US-WY","Wyoming"),
  ],
  AU: [
    r("AU-NSW","New South Wales"),r("AU-VIC","Victoria"),r("AU-QLD","Queensland"),r("AU-WA","Western Australia"),
    r("AU-SA","South Australia"),r("AU-TAS","Tasmania"),r("AU-ACT","Australian Capital Territory"),r("AU-NT","Northern Territory"),
  ],
  CA: [
    r("CA-AB","Alberta"),r("CA-BC","British Columbia"),r("CA-MB","Manitoba"),r("CA-NB","New Brunswick"),
    r("CA-NL","Newfoundland and Labrador"),r("CA-NS","Nova Scotia"),r("CA-NT","Northwest Territories"),r("CA-NU","Nunavut"),
    r("CA-ON","Ontario"),r("CA-PE","Prince Edward Island"),r("CA-QC","Quebec"),r("CA-SK","Saskatchewan"),r("CA-YT","Yukon"),
  ],
  DE: [
    r("DE-BW","Baden-Württemberg"),r("DE-BY","Bavaria"),r("DE-BE","Berlin"),r("DE-BB","Brandenburg"),r("DE-HB","Bremen"),
    r("DE-HH","Hamburg"),r("DE-HE","Hesse"),r("DE-MV","Mecklenburg-Vorpommern"),r("DE-NI","Lower Saxony"),
    r("DE-NW","North Rhine-Westphalia"),r("DE-RP","Rhineland-Palatinate"),r("DE-SL","Saarland"),r("DE-SN","Saxony"),
    r("DE-ST","Saxony-Anhalt"),r("DE-SH","Schleswig-Holstein"),r("DE-TH","Thuringia"),
  ],
};

export function countryName(code: string) {
  return COUNTRIES[code] ?? code;
}
export function regionName(country: string, code?: string) {
  if (!code) return undefined;
  return REGIONS[country]?.find((x) => x.code === code)?.name ?? code;
}

/** Weekend defaults differ by country (e.g. UAE Sat–Sun since 2022; some countries Fri–Sat). */
export function defaultWorkingDays(country: string): boolean[] {
  void country;
  return [false, true, true, true, true, true, false];
}

export const TIMEZONES = [
  "Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles", "America/Chicago",
  "Australia/Sydney", "Asia/Singapore", "Asia/Dubai", "Europe/Berlin", "Europe/Paris", "America/Toronto", "UTC",
];
