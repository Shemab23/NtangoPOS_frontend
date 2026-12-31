import {
  partnerResponseSchema,
  partnersResponseSchema,
  type PublicPartnerDetail,
  type PublicPartnerSummary,
} from "@/api/schemas";

const BACKEND_URL = (
  process.env.NEXT_PUBLIC_BACKEND_URL ??
  process.env.BACKEND_URL ??
  "http://localhost:4000"
).replace(/\/+$/, "");

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

export async function fetchServerPartners(): Promise<PublicPartnerSummary[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/public/partners`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    const parsed = partnersResponseSchema.safeParse(json);
    return parsed.success ? parsed.data.partners : [];
  } catch {
    return [];
  }
}

export async function fetchServerPartner(
  slug: string,
): Promise<PublicPartnerDetail | null> {
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/public/partners/${encodeURIComponent(slug)}`,
      { next: { revalidate: 3600 } },
    );
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const parsed = partnerResponseSchema.safeParse(json);
    return parsed.success ? parsed.data.partner : null;
  } catch {
    return null;
  }
}
