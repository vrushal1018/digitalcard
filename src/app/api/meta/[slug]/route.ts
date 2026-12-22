import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import seedCards from "../../../../../data/cards.json";
import { DigitalCard } from "@/types/card";

export const runtime = "edge";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeBase64UrlToken(token: string): DigitalCard | null {
  try {
    const base64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed.n || !parsed.s) return null;
    const timeStr = parsed.t ? new Date(parsed.t).toISOString() : new Date(0).toISOString();
    return {
      id: "edge-token",
      slug: parsed.s,
      name: parsed.n,
      designation: parsed.d || "",
      companyName: parsed.c || "",
      phoneNumber: parsed.p || "",
      officeLocation: parsed.l || "",
      photoUrl: parsed.u || "",
      bgUrl: parsed.b || "",
      bgFit: parsed.f || (parsed.b ? "contain" : undefined),
      linkedinUrl: parsed.li || "",
      instagramUrl: parsed.ig || "",
      facebookUrl: parsed.fb || "",
      email: parsed.em || "",
      websiteUrl: parsed.w || "",
      googleBusinessUrl: parsed.gb || "",
      createdAt: timeStr,
      updatedAt: timeStr,
    };
  } catch {
    return null;
  }
}

async function resolveCardFast(slug: string, token?: string | null): Promise<DigitalCard | null> {
  const normalizedSlug = slug.toLowerCase().trim();
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const authToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  let card: DigitalCard | null = null;

  if (url && authToken) {
    try {
      const redis = new Redis({ url, token: authToken });
      const [deletedSlugs, redisCards] = await Promise.all([
        redis.smembers("inacard:deleted").catch(() => [] as string[]),
        redis.get<DigitalCard[]>("inacard:cards").catch(() => null),
      ]);

      if (
        Array.isArray(deletedSlugs) &&
        deletedSlugs.some((s) => typeof s === "string" && s.toLowerCase() === normalizedSlug)
      ) {
        return null;
      }

      if (Array.isArray(redisCards)) {
        card = redisCards.find((c) => c.slug?.toLowerCase() === normalizedSlug) || null;
      }
    } catch {
      // fallback to seedCards
    }
  }

  if (!card) {
    card =
      (seedCards as DigitalCard[]).find(
        (c) => c.slug?.toLowerCase() === normalizedSlug
      ) || null;
  }

  if (token) {
    const decoded = decodeBase64UrlToken(token);
    if (decoded && decoded.slug.toLowerCase() === normalizedSlug) {
      if (!card) {
        card = decoded;
      } else {
        const cardTime = card.updatedAt ? new Date(card.updatedAt).getTime() : 0;
        const tokenTime = decoded.updatedAt ? new Date(decoded.updatedAt).getTime() : 0;
        if (tokenTime > cardTime) {
          card = decoded;
        }
      }
    }
  }

  return card;
}

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  const { searchParams, origin } = new URL(request.url);
  const token = searchParams.get("d");
  const card = await resolveCardFast(params.slug, token);

  if (!card) {
    return new NextResponse("<!DOCTYPE html><html><head><title>Card Not Found</title></head><body></body></html>", {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/+$/, "");
  const querySuffix = token ? `?d=${token}` : "";
  const cardUrl = `${appUrl}/card/${card.slug}${querySuffix}`;

  const rawPhoto = card.photoUrl?.trim();
  const fullPhotoUrl = rawPhoto
    ? rawPhoto.startsWith("http")
      ? rawPhoto
      : `${appUrl}${rawPhoto.startsWith("/") ? "" : "/"}${rawPhoto}`
    : null;

  let primaryImage = fullPhotoUrl;
  if (!primaryImage) {
    const ogParams = new URLSearchParams({
      name: card.name,
      designation: card.designation,
      company: card.companyName,
    });
    if (card.bgUrl) {
      const cleanBg = card.bgUrl.replace(/\.webp$/i, ".png");
      const fullBgUrl = cleanBg.startsWith("http")
        ? cleanBg
        : `${appUrl}${cleanBg.startsWith("/") ? "" : "/"}${cleanBg}`;
      ogParams.set("bg", fullBgUrl);
      if (card.bgFit) ogParams.set("fit", card.bgFit);
    }
    primaryImage = `${appUrl}/api/og?${ogParams.toString()}&format=banner`;
  }

  const imageType = primaryImage.toLowerCase().endsWith(".png")
    ? "image/png"
    : primaryImage.toLowerCase().endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";

  const pageTitle = `${card.name} — ${card.companyName}`;
  const pageDescription = `${card.name}, ${card.designation} at ${card.companyName}. Connect via Call, WhatsApp, Location, and Share.`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(pageTitle)} | Digital Business Card</title>
  <meta name="description" content="${escapeHtml(pageDescription)}" />
  <link rel="canonical" href="${escapeHtml(cardUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="InaCard Digital Business Card" />
  <meta property="og:url" content="${escapeHtml(cardUrl)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(pageDescription)}" />
  <meta property="og:image" content="${escapeHtml(primaryImage)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(primaryImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:type" content="${imageType}" />
  <meta property="og:image:alt" content="${escapeHtml(card.name)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(pageDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(primaryImage)}" />
</head>
<body></body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
      "CDN-Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "Vercel-CDN-Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}

