"use client";

import { useState, useCallback } from "react";
import { useTranslation } from "@/lib/lang";
import { translateApiError } from "@/lib/helpers";
import ErrorAlert from "@/components/ui/ErrorAlert";

interface PinItem {
  id: string;
  title: string;
  type: "project" | "post";
  pinned: boolean;
}

export default function PinManager() {
  const { t, lang } = useTranslation();
  const [pinned, setPinned] = useState<PinItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pinType, setPinType] = useState<"project" | "post">("project");
  const [pinId, setPinId] = useState("");

  const handlePin = async () => {
    if (!pinId.trim()) {
      setError(t("settings.pinSelectPlaceholder"));
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/admin/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pinId.trim(), type: pinType }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(translateApiError(data.message, t) || t("settings.pinError"));
      }

      setPinned(data.item);
      setSuccess(t("settings.pinSuccess"));
      setPinId("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("settings.pinError");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleUnpin = async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/admin/pin", { method: "DELETE" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(translateApiError(data.message, t) || t("settings.pinError"));
      }

      setPinned(null);
      setSuccess(t("settings.unpinSuccess"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("settings.pinError");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 space-y-4">
      {error && <ErrorAlert message={error} />}
      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {pinned ? (
        <div className="rounded-lg border border-[var(--card-border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">
                {pinned.type === "project" ? "Project" : "Cerita"}: {pinned.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">{t("settings.currentPin")}</p>
            </div>
            <button
              onClick={handleUnpin}
              disabled={loading}
              className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              {loading ? "..." : t("settings.unpin")}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-[var(--muted)]">{t("settings.noPin")}</p>
          <div className="flex gap-3">
            <select
              value={pinType}
              onChange={(e) => setPinType(e.target.value as "project" | "post")}
              className="rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm outline-none transition-all focus:border-[var(--brand)] bg-[var(--background)] text-[var(--foreground)]"
            >
              <option value="project">{t("settings.pinProject")}</option>
              <option value="post">{t("settings.pinPost")}</option>
            </select>
            <input
              type="text"
              value={pinId}
              onChange={(e) => setPinId(e.target.value)}
              placeholder={t("settings.pinSelectPlaceholder")}
              className="flex-1 rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm outline-none transition-all placeholder:text-[var(--muted)] focus:border-[var(--brand)] bg-[var(--background)] text-[var(--foreground)]"
            />
            <button
              onClick={handlePin}
              disabled={loading || !pinId.trim()}
              className="rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white transition-all hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {loading ? "..." : t("settings.pinProject")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}