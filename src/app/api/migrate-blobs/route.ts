import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { getAllCards, saveAllCardsToStorage } from "@/lib/cards";

function isImgbbUrl(url?: string): boolean {
  return Boolean(url && url.includes("ibb.co"));
}

async function migrateImageToBlob(sourceUrl: string): Promise<string | null> {
  try {
    const res = await fetch(sourceUrl);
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

export async function POST() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "BLOB_READ_WRITE_TOKEN is not configured on this environment." },
      { status: 400 }
    );
  }

  try {
    const cards = await getAllCards();
    const urlCache = new Map<string, string>();
    let migratedImages = 0;
    let updatedCardsCount = 0;
    const updatedSlugs: string[] = [];

    for (const card of cards) {
      let changed = false;

      if (isImgbbUrl(card.photoUrl)) {
        const src = card.photoUrl.trim();
        let blobUrl: string | null | undefined = urlCache.get(src);
        if (!blobUrl) {
          blobUrl = await migrateImageToBlob(src);
          if (blobUrl) {
            urlCache.set(src, blobUrl);
            migratedImages++;
          }
        }
        if (blobUrl) {
          card.photoUrl = blobUrl;
          changed = true;
        }
      }

      if (isImgbbUrl(card.bgUrl)) {
        const src = card.bgUrl!.trim();
        let blobUrl: string | null | undefined = urlCache.get(src);
        if (!blobUrl) {
          blobUrl = await migrateImageToBlob(src);
          if (blobUrl) {
            urlCache.set(src, blobUrl);
            migratedImages++;
          }
        }
        if (blobUrl) {
          card.bgUrl = blobUrl;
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

    return NextResponse.json({
      success: true,
      totalCards: cards.length,
      migratedImages,
      updatedCards: updatedCardsCount,
    });
  } catch (err) {
    console.error("Blob migration failed:", err);
    return NextResponse.json(
      { error: "Failed to migrate images to Vercel Blob." },
      { status: 500 }
    );
  }
}
