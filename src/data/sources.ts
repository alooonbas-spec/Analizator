import { SourceRank } from "../types/enums.js";

/**
 * Official primary sources outrank exchanges, which outrank central banks
 * for non-policy facts, and so on. Social media is last and may only feed
 * the sentiment engine — never a factual confirmation.
 */
export const SOURCE_HIERARCHY: readonly { rank: SourceRank; label: string }[] = [
  { rank: SourceRank.OFFICIAL_PRIMARY, label: "Official primary sources" },
  { rank: SourceRank.EXCHANGE, label: "Exchanges" },
  { rank: SourceRank.CENTRAL_BANK, label: "Central banks" },
  { rank: SourceRank.GOVERNMENT_STATISTICS, label: "Government statistics" },
  { rank: SourceRank.REGULATORY_FILING, label: "Regulatory filings" },
  { rank: SourceRank.COMPANY_REPORT, label: "Company reports" },
  { rank: SourceRank.HIGH_QUALITY_DATA_PROVIDER, label: "High-quality financial data providers" },
  { rank: SourceRank.REPUTABLE_FINANCIAL_MEDIA, label: "Reputable financial media" },
  { rank: SourceRank.SECONDARY, label: "Secondary sources" },
  { rank: SourceRank.SOCIAL_MEDIA, label: "Social media (sentiment only)" },
];

export function isFactEligible(rank: SourceRank): boolean {
  return rank !== SourceRank.SOCIAL_MEDIA;
}
