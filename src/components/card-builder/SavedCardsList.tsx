"use client";

import React, { useState, useEffect } from "react";
import { DigitalCard } from "@/types/card";
import {
  CreditCard,
  Edit3,
  ExternalLink,
  Copy,
  Check,
  User,
  Trash2,
  Loader2,
  AlertTriangle,
  Search,
  X,
  CloudUpload,
  Zap,
} from "lucide-react";

interface SavedCardsListProps {
  onSelectCard: (card: DigitalCard) => void;
  onDeleteCard?: (slug: string) => void;
  currentSlug?: string | null;
  refreshTrigger?: number;
}

export function SavedCardsList({
  onSelectCard,
  onDeleteCard,
  currentSlug,
  refreshTrigger = 0,
}: SavedCardsListProps) {
  const [cards, setCards] = useState<DigitalCard[]>([]);
  const [hasDatabase, setHasDatabase] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmingSlug, setConfirmingSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [isWarmingAll, setIsWarmingAll] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [showOnlyUnreachable, setShowOnlyUnreachable] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadCards() {
      try {
        setLoading(true);

        // 0. Load locally recorded deleted slugs
        let deletedSlugs: string[] = [];
        if (typeof window !== "undefined") {
          try {
            const rawDel = localStorage.getItem("inacard_deleted_slugs");
            if (rawDel) {
              const parsed: string[] = JSON.parse(rawDel).map((s: string) => s.toLowerCase());
              // Unblock restored real cards so they always show
              deletedSlugs = parsed.filter(
                (s) => !["jaisalil", "lipson", "vrushal"].some((r) => s.includes(r))
              );
              localStorage.setItem("inacard_deleted_slugs", JSON.stringify(deletedSlugs));
            }
          } catch (e) {
            console.error("Failed to parse deleted slugs", e);
          }
        }

        // 1. Load from API
        const res = await fetch("/api/cards");
        let serverCards: DigitalCard[] = [];
        if (res.ok) {
          const data = await res.json();
          if (typeof data.hasDatabase === "boolean") {
            setHasDatabase(data.hasDatabase);
          }
          if (Array.isArray(data.cards)) {
            serverCards = data.cards;
          }
        }

        // 2. Load from localStorage, purging any old demo cards
        let localCards: DigitalCard[] = [];
        if (typeof window !== "undefined") {
          try {
            const raw = localStorage.getItem("inacard_saved_cards");
            if (raw) {
              const parsed: DigitalCard[] = JSON.parse(raw);
              localCards = parsed.filter(
                (c) =>
                  !c.name?.toLowerCase().includes("jane doe") &&
                  !c.name?.toLowerCase().includes("morgan smith") &&
                  !c.name?.toLowerCase().includes("alex jordan")
              );
              localStorage.setItem("inacard_saved_cards", JSON.stringify(localCards));
            }
          } catch (e) {
            console.error("Failed to parse local cards", e);
          }
        }

        // 3. Merge unique by slug, prioritizing whichever source has the newer updatedAt
        const map = new Map<string, DigitalCard>();
        for (const c of serverCards) {
          if (c.slug && !deletedSlugs.includes(c.slug.toLowerCase())) {
            map.set(c.slug.toLowerCase(), c);
          }
        }
        for (const c of localCards) {
          if (c.slug && !deletedSlugs.includes(c.slug.toLowerCase())) {
            const slugKey = c.slug.toLowerCase();
            const existing = map.get(slugKey);
            if (!existing) {
              map.set(slugKey, c);
            } else {
              const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
              const localTime = new Date(c.updatedAt || c.createdAt || 0).getTime();
              if (localTime >= existingTime) {
                map.set(slugKey, { ...existing, ...c });
              }
            }
          }
        }

        const merged = Array.from(map.values()).sort((a, b) => {
          const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
          const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
          return timeB - timeA;
        });

        if (isMounted) {
          setCards(merged);
        }
      } catch (err) {
        console.error("Failed to load saved cards", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCards();

    return () => {
      isMounted = false;
    };
  }, [refreshTrigger]);

  const handleCopyLink = async (slug: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");
    const targetCard = cards.find((c) => c.slug.toLowerCase() === slug.toLowerCase());
    const token = (targetCard as any)?.token;
    const query = !hasDatabase && token ? `?d=${token}` : "";
    const url = `${origin}/card/${slug}${query}`;
    // Pre-warm Edge OpenGraph metadata & photo CDN while user switches to WhatsApp
    fetch(`/api/meta/${slug}${query}`, { method: "GET" }).catch(() => {});
    if (targetCard?.photoUrl && targetCard.photoUrl.startsWith("http")) {
      fetch(targetCard.photoUrl, { mode: "no-cors" }).catch(() => {});
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch (err) {
      console.error("Copy failed", err);
    }
  };

  const handleDeleteCard = async (slug: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const normalizedSlug = slug.toLowerCase();
    try {
      setDeletingSlug(slug);

      // 1. Immediately record in deleted slugs in localStorage
      if (typeof window !== "undefined") {
        try {
          const rawDel = localStorage.getItem("inacard_deleted_slugs");
          const deletedList: string[] = rawDel ? JSON.parse(rawDel) : [];
          if (!deletedList.includes(normalizedSlug)) {
            deletedList.push(normalizedSlug);
            localStorage.setItem("inacard_deleted_slugs", JSON.stringify(deletedList));
          }

          // 2. Remove from saved cards cache
          const raw = localStorage.getItem("inacard_saved_cards");
          if (raw) {
            const list: DigitalCard[] = JSON.parse(raw);
            const filtered = list.filter(
              (item) => item.slug.toLowerCase() !== normalizedSlug
            );
            localStorage.setItem("inacard_saved_cards", JSON.stringify(filtered));
          }
        } catch (err) {
          console.error("Failed to update localStorage on delete", err);
        }
      }

      // 3. Immediately remove from local state and close confirmation
      setCards((prev) =>
        prev.filter((item) => item.slug.toLowerCase() !== normalizedSlug)
      );
      setConfirmingSlug(null);

      // 4. Notify parent to clear form if editing this card
      if (onDeleteCard) {
        onDeleteCard(slug);
      }

      // 5. Send server-side deletion request
      await fetch(`/api/cards?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Delete request error:", err);
    } finally {
      setDeletingSlug(null);
    }
  };

  if (loading && cards.length === 0) {
    return null;
  }

  if (cards.length === 0) {
    return null;
  }

  const hasLegacyImgbbCards = cards.some(
    (c) =>
      (c.photoUrl && c.photoUrl.includes("ibb.co")) ||
      (c.bgUrl && c.bgUrl.includes("ibb.co"))
  );

  const handleMigrateToBlob = async () => {
    try {
      setIsMigrating(true);
      setMigrationNotice("Starting migration to Vercel Blob...");

      let totalMigratedImages = 0;
      let totalUpdatedCards = 0;
      let remaining = 1;
      const skippedUrls: string[] = [];
      let safetyLoops = 0;

      while (remaining > 0 && safetyLoops < 30) {
        safetyLoops++;
        const res = await fetch("/api/migrate-blobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchSize: 4, skippedUrls }),
        });

        let data: any = null;
        const text = await res.text();
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Server returned status ${res.status}. Please try again.`);
        }

        if (!res.ok) {
          setMigrationNotice(data?.error || `Migration failed (${res.status}).`);
          return;
        }

        totalMigratedImages += data.migratedImages || 0;
        totalUpdatedCards += data.updatedCards || 0;
        remaining = data.remainingCards || 0;
        if (Array.isArray(data.failedUrls)) {
          skippedUrls.push(...data.failedUrls);
        }

        if (remaining > 0) {
          setMigrationNotice(
            `Migrating... ${totalUpdatedCards} card${totalUpdatedCards === 1 ? "" : "s"} updated (${remaining} remaining)...`
          );
        }
      }

      // Refresh card list from server and merge safely with localStorage cache
      let latestCards = cards;
      const cardsRes = await fetch("/api/cards");
      if (cardsRes.ok) {
        const cardsData = await cardsRes.json();
        if (Array.isArray(cardsData.cards)) {
          const map = new Map<string, DigitalCard>();
          if (typeof window !== "undefined") {
            try {
              const rawLocal = localStorage.getItem("inacard_saved_cards");
              if (rawLocal) {
                const parsedLocal: DigitalCard[] = JSON.parse(rawLocal);
                for (const lc of parsedLocal) {
                  if (lc.slug) map.set(lc.slug.toLowerCase(), lc);
                }
              }
            } catch {}
          }
          for (const sc of cardsData.cards as DigitalCard[]) {
            if (!sc.slug) continue;
            const key = sc.slug.toLowerCase();
            const prev = map.get(key);
            map.set(key, {
              ...prev,
              ...sc,
              photoUrl: sc.photoUrl || prev?.photoUrl || "",
              bgUrl: sc.bgUrl || prev?.bgUrl || "",
            });
          }
          const merged = Array.from(map.values()).sort((a, b) => {
            const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
            const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
            return timeB - timeA;
          });
          latestCards = merged;
          setCards(merged);
          if (typeof window !== "undefined") {
            localStorage.setItem("inacard_saved_cards", JSON.stringify(merged));
          }
        }
      }

      const remainingList = latestCards.filter(
        (c) =>
          (c.photoUrl && c.photoUrl.includes("ibb.co")) ||
          (c.bgUrl && c.bgUrl.includes("ibb.co"))
      );
      const skippedMsg =
        skippedUrls.length > 0
          ? ` (${skippedUrls.length} unreachable image(s) skipped${remainingList.length > 0 ? `: ${remainingList.map((c) => c.name).join(", ")}` : ""})`
          : "";
      setMigrationNotice(
        `Done! Migrated ${totalMigratedImages} image${totalMigratedImages === 1 ? "" : "s"} across ${totalUpdatedCards} card${totalUpdatedCards === 1 ? "" : "s"} to Vercel Blob.${skippedMsg}`
      );
    } catch (err) {
      console.error("Blob migration error:", err);
      setMigrationNotice(
        (err as Error)?.message || "Network error while migrating images."
      );
    } finally {
      setIsMigrating(false);
    }
  };

  const handleWarmAllCards = async () => {
    if (cards.length === 0) return;
    try {
      setIsWarmingAll(true);
      setMigrationNotice(`Warming link previews for ${cards.length} cards...`);
      const batchSize = 6;
      let warmed = 0;

      for (let i = 0; i < cards.length; i += batchSize) {
        const batch = cards.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (c) => {
            const query = !hasDatabase && (c as any).token ? `?d=${(c as any).token}` : "";
            await fetch(`/api/meta/${c.slug}${query}`, { method: "GET" }).catch(() => {});
            if (c.photoUrl && c.photoUrl.startsWith("http")) {
              fetch(c.photoUrl, { mode: "no-cors" }).catch(() => {});
            }
          })
        );
        warmed += batch.length;
        if (warmed < cards.length) {
          setMigrationNotice(`Warming link previews... ${warmed}/${cards.length} cards`);
        }
      }

      setMigrationNotice(
        `All ${cards.length} cards' OpenGraph previews and photos are warmed on Edge CDN!`
      );
    } catch {
      setMigrationNotice("Failed to warm some card previews.");
    } finally {
      setIsWarmingAll(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const baseCards = showOnlyUnreachable
    ? cards.filter(
        (c) =>
          (c.photoUrl && c.photoUrl.includes("ibb.co")) ||
          (c.bgUrl && c.bgUrl.includes("ibb.co"))
      )
    : cards;
  const filteredCards = normalizedQuery
    ? baseCards.filter((c) => {
        const fields = [
          c.name,
          c.designation,
          c.companyName,
          c.phoneNumber,
          c.email,
          c.slug,
        ];
        return fields.some((f) => f && f.toLowerCase().includes(normalizedQuery));
      })
    : baseCards;

  return (
    <div className="mt-10 sm:mt-12 bg-zinc-950/70 border border-zinc-800/80 rounded-3xl p-6 sm:p-8 backdrop-blur-md shadow-2xl">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 flex-shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Your Saved Digital Cards
            </h3>
            <p className="text-xs text-zinc-400">
              Select any card to edit its information or copy its shareable link.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, company, role..."
              aria-label="Search saved digital cards"
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-zinc-900/90 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/60 focus:ring-1 focus:ring-sky-500/30 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <span className="text-xs font-semibold px-2.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300 self-start sm:self-auto whitespace-nowrap">
            {normalizedQuery
              ? `${filteredCards.length} of ${cards.length} Cards`
              : `${cards.length} ${cards.length === 1 ? "Card" : "Cards"} Total`}
          </span>

          <button
            type="button"
            onClick={handleWarmAllCards}
            disabled={isWarmingAll || isMigrating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            title="Pre-warm Edge OpenGraph cache for all existing cards"
          >
            {isWarmingAll ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Warming...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5" />
                <span>Warm All Previews</span>
              </>
            )}
          </button>

          {hasLegacyImgbbCards && (
            <>
              <button
                type="button"
                onClick={() => setShowOnlyUnreachable((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showOnlyUnreachable
                    ? "bg-amber-500/25 border-amber-400 text-amber-200"
                    : "bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-300"
                }`}
                title="Filter cards whose ImgBB image is still unmigrated or unreachable"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {showOnlyUnreachable ? "Show All Cards" : "Show Unmigrated ImgBB"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleMigrateToBlob}
                disabled={isMigrating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                title="Move all existing ImgBB photos to fast Vercel Blob storage"
              >
                {isMigrating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Migrating...</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>Migrate Photos to Blob</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {migrationNotice && (
        <div className="mb-4 px-3.5 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-300 flex items-center justify-between gap-2">
          <span>{migrationNotice}</span>
          <button
            type="button"
            onClick={() => setMigrationNotice(null)}
            className="text-sky-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {filteredCards.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30">
          <p className="text-sm text-zinc-300 font-medium">
            No saved cards match &ldquo;{searchQuery.trim()}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-3 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sky-400 transition-colors cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        {filteredCards.map((c) => {
          const isCurrent = currentSlug && c.slug.toLowerCase() === currentSlug.toLowerCase();
          return (
            <div
              key={c.slug}
              onClick={() => onSelectCard(c)}
              className={`group relative p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 ${
                isCurrent
                  ? "bg-sky-950/20 border-sky-500/60 shadow-lg shadow-sky-500/10"
                  : "bg-zinc-900/50 hover:bg-zinc-900/90 border-zinc-800 hover:border-zinc-700"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Photo / Avatar */}
                <div className="w-12 h-12 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {c.photoUrl ? (
                    <img
                      src={c.photoUrl}
                      alt={c.name}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <User className="w-5 h-5 text-zinc-600" />
                  )}
                </div>

                {/* Identity Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-white truncate group-hover:text-sky-300 transition-colors">
                      {c.name || "Untitled Card"}
                    </h4>
                    {isCurrent && (
                      <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 border border-sky-500/30">
                        Editing
                      </span>
                    )}
                    {((c.photoUrl && c.photoUrl.includes("ibb.co")) ||
                      (c.bgUrl && c.bgUrl.includes("ibb.co"))) && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                        ImgBB Unmigrated
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {c.designation || "No Designation"}
                    {c.companyName ? ` • ${c.companyName}` : ""}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5 font-mono">
                    /card/{c.slug}
                  </p>
                </div>
              </div>

              {/* Action buttons or Delete confirmation bar */}
              {confirmingSlug === c.slug ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs animate-fade-in"
                >
                  <div className="flex items-center gap-1.5 text-rose-300 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                    <span>Delete this card permanently?</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingSlug === c.slug}
                      onClick={(e) => handleDeleteCard(c.slug, e)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors disabled:opacity-50 flex items-center gap-1"
                    >
                      {deletingSlug === c.slug ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Deleting...</span>
                        </>
                      ) : (
                        <span>Yes, Delete</span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={deletingSlug === c.slug}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmingSlug(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCard(c);
                    }}
                    className="inline-flex items-center gap-1.5 text-sky-400 hover:text-sky-300 font-medium transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isCurrent ? "Currently Editing" : "Edit Details"}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => handleCopyLink(c.slug, e)}
                      className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
                      title="Copy Card Link"
                    >
                      {copiedSlug === c.slug ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <a
                      href={`/card/${c.slug}${!hasDatabase && (c as any).token ? `?d=${(c as any).token}` : ""}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 p-1.5 px-2.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
                      title="Open Live Card"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3 text-zinc-400" />
                    </a>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmingSlug(c.slug);
                      }}
                      className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 transition-colors"
                      title="Delete Card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

