type JsonRecord = Record<string, unknown>;

const MAX_SECTION_LENGTH = 900;
const allowedRetailerDomains = ["nykaa.com", "amazon.in", "flipkart.com", "myntra.com"];
const ratings = ["Excellent", "Good", "Better", "Bad", "Worst"] as const;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown): JsonRecord {
  return isRecord(value) ? value : {};
}

function text(value: unknown, maxLength = 450): string {
  if (typeof value !== "string") return "Not available";
  const cleaned = value.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return cleaned.slice(0, maxLength) || "Not available";
}

function score(value: unknown): string {
  const scoreRecord = record(value);
  if (typeof scoreRecord.score !== "number" || !Number.isFinite(scoreRecord.score)) return "Not available";

  const numericScore = Math.max(1, Math.min(10, Math.round(scoreRecord.score)));
  const fallbackRating = numericScore >= 9 ? "Excellent" : numericScore >= 7 ? "Good" : numericScore >= 5 ? "Better" : numericScore >= 3 ? "Bad" : "Worst";
  const rating = typeof scoreRecord.rating === "string" && ratings.includes(scoreRecord.rating as typeof ratings[number])
    ? scoreRecord.rating
    : fallbackRating;

  return `${numericScore}/10 — ${rating}`;
}

function truncateSection(value: string): string {
  return value.length > MAX_SECTION_LENGTH ? `${value.slice(0, MAX_SECTION_LENGTH - 1)}…` : value;
}

function allowedRetailerLinks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value.slice(0, 4).flatMap((item) => {
    if (!isRecord(item) || typeof item.url !== "string") return [];
    try {
      const url = new URL(item.url);
      const isAllowed = allowedRetailerDomains.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`));
      if (!isAllowed || !["http:", "https:"].includes(url.protocol)) return [];
      return [`${text(item.name, 20)}: ${url.toString()}`];
    } catch {
      return [];
    }
  });
}

export function buildWhatsAppReportSections(analysis: JsonRecord): string[] {
  const shade = record(analysis.shadeCode);
  const depthScore = score(analysis.depthScore);
  const undertoneScore = score(analysis.undertoneScore);
  const textureScore = score(analysis.textureScore);
  const hydrationScore = score(analysis.hydrationScore);
  const wrinkleScore = score(analysis.wrinkleScore);
  const confidence = typeof analysis.undertoneConfidence === "number" && Number.isFinite(analysis.undertoneConfidence)
    ? `${Math.max(0, Math.min(100, Math.round(analysis.undertoneConfidence)))}%`
    : "Not available";

  const recommendationLines = Array.isArray(analysis.recommendations)
    ? analysis.recommendations.filter((item): item is string => typeof item === "string").slice(0, 10).map((item) => `• ${text(item, 180)}`)
    : [];

  const matches = Array.isArray(analysis.foundationMatches) ? analysis.foundationMatches.slice(0, 7) : [];
  const matchLines = matches.flatMap((item) => {
    if (!isRecord(item)) return [];
    const links = allowedRetailerLinks(item.retailers);
    const details = [
      `${text(item.shade, 80)} · ${text(item.undertone, 30)} · ${text(item.finish, 40)} · ${text(item.price, 40)}`,
      text(item.note, 180),
      links.length ? `Retailers:\n${links.map((link) => `• ${link}`).join("\n")}` : "Retailer links unavailable",
    ];
    return [`${text(item.brand, 60)} — ${text(item.product, 80)}\n${details.join("\n")}`];
  });

  return [
    `Overall score: ${score(analysis.overallScore)}`,
    [
      `Shade code: ${text(shade.code, 32)} — ${text(shade.shadeName, 80)}`,
      text(shade.label, 100),
      shade.closestProducts && shade.closestProducts !== "N/A" ? `Closest products: ${text(shade.closestProducts, 160)}` : "",
    ].filter(Boolean).join("\n"),
    [
      `Skin depth: ${text(analysis.depth, 40).replace(/-/g, " ")} — ${depthScore}`,
      `Visual description: ${text(analysis.depthLabel, 100)}`,
      `Common concerns: ${text(analysis.depthConcerns, 140)}`,
      `Foundation note: ${text(analysis.foundationNote, 140)}`,
    ].join("\n"),
    [
      `Undertone: ${text(analysis.undertone, 40)} (${text(analysis.undertoneCategory, 30)}; ${confidence} confidence) — ${undertoneScore}`,
      `Vein color: ${text(analysis.veinColor, 100)}`,
      `Jewellery preference: ${text(analysis.jewelryPreference, 100)}`,
      `Sun reaction: ${text(analysis.sunReaction, 100)}`,
      `Foundation base: ${text(analysis.foundationBase, 100)}`,
      `Colours to try: ${text(analysis.favourableColours, 120)}`,
      `Dominant hue: ${text(analysis.dominantHue, 60)}`,
    ].join("\n"),
    [
      `Skin texture: ${text(analysis.texture, 40)} — ${textureScore}`,
      `Hydration: ${text(analysis.hydration, 40)} — ${hydrationScore}`,
    ].join("\n"),
    [
      `Wrinkle detection: ${text(analysis.wrinkleLevel, 40)} — ${wrinkleScore}`,
      text(analysis.wrinkleDetails, 300),
    ].join("\n"),
    recommendationLines.length ? recommendationLines.join("\n") : "Personalized recommendations are available in your scan results.",
    matchLines.length ? matchLines.join("\n\n") : "No foundation matches were available for this scan.",
  ].map(truncateSection);
}

export function buildLegacyWhatsAppReportParameters(analysis: JsonRecord): string[] {
  const sections = buildWhatsAppReportSections(analysis);
  const allScores = [
    score(analysis.overallScore),
    score(analysis.depthScore),
    score(analysis.undertoneScore),
    score(analysis.textureScore),
    score(analysis.hydrationScore),
    score(analysis.wrinkleScore),
  ].map((value, index) => `${["Overall", "Depth", "Undertone", "Texture", "Hydration", "Fine lines"][index]}: ${value}`);

  return [
    sections[1],
    `${sections[2]}\n${sections[3]}`,
    [
      `Jewellery preference: ${text(analysis.jewelryPreference, 100)}`,
      `Flattering colours: ${text(analysis.favourableColours, 120)}`,
    ].join("\n"),
    `${sections[4]}\n${sections[5]}`,
    `${allScores.join("\n")}\nPersonalized recommendations:\n${sections[6]}`,
    sections[7],
  ].map(truncateSection);
}