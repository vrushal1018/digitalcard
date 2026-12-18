import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { getAllCards, saveAllCardsToStorage } from "@/lib/cards";

export const maxDuration = 60;

function isImgbbUrl(url?: string): boolean {
  return Boolean(url && url.includes("ibb.co"));
}

async function migrateImageToBlob(sourceUrl: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(sourceUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return null;

    let ext = "jpg";
    if (contentType.includes("png")) ext = "png";
    else if (contentType.includes("webp")) ext = "webp";

    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const blob = await put(`cards/migrated-${crypto.randomUUID()}.${ext}`, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: false,
    });

    return blob.url;
  } catch (err) {
    console.warn("Failed to migrate image to Vercel Blob:", sourceUrl, err);
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "BLOB_READ_WRITE_TOKEN is not configured on this environment." },
      { status: 400 }
    );
  }

  try {
    let batchSize = 4;
    let skippedUrls: string[] = [];
    try {
      const body = await request.json();
      if (typeof body?.batchSize === "number" && body.batchSize > 0 && body.batchSize <= 10) {
        batchSize = body.batchSize;
      }
      if (Array.isArray(body?.skippedUrls)) {
        skippedUrls = body.skippedUrls.filter((u: unknown) => typeof u === "string");
      }
    } catch {
      // default batchSize = 4
    }

    const skipSet = new Set(skippedUrls);
    const cards = await getAllCards();

    const pendingCards = cards.filter(
      (c) =>
        (isImgbbUrl(c.photoUrl) && !skipSet.has(c.photoUrl.trim())) ||
        (isImgbbUrl(c.bgUrl) && !skipSet.has(c.bgUrl!.trim()))
    );

    const batch = pendingCards.slice(0, batchSize);
    const urlCache = new Map<string, string>();
    const failedUrls: string[] = [];
    let migratedImages = 0;
    let updatedCardsCount = 0;
    const updatedSlugs: string[] = [];

    // Collect unique URLs in this small batch and upload them in parallel
    const uniqueUrls = new Set<string>();
    for (const card of batch) {
      if (isImgbbUrl(card.photoUrl) && !skipSet.has(card.photoUrl.trim())) {
        uniqueUrls.add(card.photoUrl.trim());
      }
      if (isImgbbUrl(card.bgUrl) && !skipSet.has(card.bgUrl!.trim())) {
        uniqueUrls.add(card.bgUrl!.trim());
      }
    }

    await Promise.all(
      Array.from(uniqueUrls).map(async (src) => {
        const blobUrl = await migrateImageToBlob(src);
        if (blobUrl) {
          urlCache.set(src, blobUrl);
          migratedImages++;
        } else {
          failedUrls.push(src);
        }
      })
    );

    // Apply migrated Blob URLs across ALL cards (so shared URLs update everywhere at once)
    for (const card of cards) {
      let changed = false;

      if (isImgbbUrl(card.photoUrl)) {
        const mapped = urlCache.get(card.photoUrl.trim());
        if (mapped) {
          card.photoUrl = mapped;
          changed = true;
        }
      }

      if (isImgbbUrl(card.bgUrl)) {
        const mapped = urlCache.get(card.bgUrl!.trim());
        if (mapped) {
          card.bgUrl = mapped;
          changed = true;
        }
      }

      if (changed) {
        card.updatedAt = new Date().toISOString();
        updatedCardsCount++;
        updatedSlugs.push(card.slug);
      }
    }

    if (updatedCardsCount > 0) {
      await saveAllCardsToStorage(cards);
      try {
        revalidatePath("/");
        for (const slug of updatedSlugs) {
          revalidatePath(`/card/${slug}`);
        }
      } catch {
        // ignore revalidation errors
      }
    }

    const remainingCards = cards.filter(
      (c) =>
        (isImgbbUrl(c.photoUrl) && !skipSet.has(c.photoUrl.trim()) && !failedUrls.includes(c.photoUrl.trim())) ||
        (isImgbbUrl(c.bgUrl) && !skipSet.has(c.bgUrl!.trim()) && !failedUrls.includes(c.bgUrl!.trim()))
    ).length;

    return NextResponse.json({
      success: true,
      totalCards: cards.length,
      migratedImages,
      updatedCards: updatedCardsCount,
      remainingCards,
      failedUrls,
    });
  } catch (err) {
    console.error("Blob migration failed:", err);
    return NextResponse.json(
      { error: "Failed to migrate images to Vercel Blob." },
      { status: 500 }
    );
  }
}
