"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTranslation } from "@/lib/lang";
import Link from "next/link";
import renderContent from "@/lib/renderContent";

interface PinnedProject {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  image: string | null;
  tags: string[];
  liveUrl: string | null;
  repoUrl: string | null;
}

interface ProfileLink {
  name: string;
  url: string;
}

interface ProfileUserData {
  id: string;
  name: string | null;
  username: string;
  bio: string | null;
  avatar: string | null;
  links: ProfileLink[];
  projects: PinnedProject[];
}

/** Extract username from /u/[username] path, or null if not on a profile page */
function useProfileUsername(): string | null {
  const pathname = usePathname();
  const match = pathname?.match(/^\/u\/([^/]+)$/);
  return match ? match[1] : null;
}

export default function RightSidebar() {
  const { t } = useTranslation();
  const profileUsername = useProfileUsername();
  const { data: session } = useSession();
  const currentUsername = (session?.user as { username?: string } | undefined)?.username;
  const [profileUser, setProfileUser] = useState<ProfileUserData | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [openMenuProjectId, setOpenMenuProjectId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close three-dot menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuProjectId(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleUnpinProject = async (project: PinnedProject) => {
    setOpenMenuProjectId(null);
    try {
      const pinUrl = `/api/projects/${project.slug || "_"}/pin${!project.slug ? `?projectId=${project.id}` : ""}`;
      const res = await fetch(pinUrl, { method: "POST" });
      if (!res.ok) {
        const data = await res.json();
        alert(data.message || "Gagal melepas sematan");
      }
      window.dispatchEvent(new CustomEvent("pinned-projects-updated"));
    } catch {
      alert("Terjadi kesalahan jaringan");
      window.dispatchEvent(new CustomEvent("pinned-projects-updated"));
    }
  };

  const isOwnProfile = !!currentUsername && currentUsername === profileUsername;

  // Refresh when pinned projects are updated
  useEffect(() => {
    const handler = () => setRefreshKey((k) => k + 1);
    window.addEventListener("pinned-projects-updated", handler);
    return () => window.removeEventListener("pinned-projects-updated", handler);
  }, []);

  // Fetch profile data when on a profile page
  useEffect(() => {
    if (!profileUsername) {
      setProfileUser(null);
      return;
    }

    let ignore = false;
    setLoading(true);

    fetch(`/api/users/${profileUsername}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore) {
          setProfileUser(data?.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!ignore) {
          setProfileUser(null);
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [profileUsername, refreshKey]);

  const isProfilePage = !!profileUsername;

  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [sidebarLoading, setSidebarLoading] = useState(true);

  useEffect(() => {
    fetch("/api/tags")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.tags) setTags(data.tags);
      })
      .catch(() => {})
      .finally(() => setSidebarLoading(false));
  }, []);

  return (
    <aside className="hidden w-[300px] shrink-0 lg:block">
      <div className="fixed top-20 flex h-[calc(100vh-80px)] w-[300px] flex-col gap-4 overflow-y-auto pb-8">
        {/* ── User Info + Bio (profil page only) ──────────── */}
        {isProfilePage && (
          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-4">
            {loading ? (
              /* Skeleton */
              <div className="animate-pulse space-y-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-200 dark:bg-gray-700" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-4 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
                    <div className="h-3 w-1/2 rounded bg-gray-100 dark:bg-gray-700" />
                  </div>
                </div>
                <div className="h-3 w-full rounded bg-gray-100 dark:bg-gray-700" />
                <div className="h-3 w-3/4 rounded bg-gray-100 dark:bg-gray-700" />
              </div>
            ) : profileUser ? (
              <>
                <div className="flex items-center gap-3">
                  {profileUser.avatar ? (
                    <img
                      src={profileUser.avatar}
                      alt={profileUser.name || profileUser.username}
                      className="h-10 w-10 rounded-full object-cover ring-2 ring-white"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand)] text-sm font-bold text-white">
                      {(profileUser.name || profileUser.username).charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/u/${profileUser.username}`}
                      className="block truncate text-sm font-bold hover:text-[var(--brand)]"
                    >
                      {profileUser.name || profileUser.username}
                    </Link>
                    <span className="text-xs text-[var(--brand)]">@{profileUser.username}</span>
                  </div>
                </div>

                {profileUser.bio ? (
                  <div className="mt-2 text-xs leading-relaxed text-[var(--muted)] whitespace-pre-wrap line-clamp-3">
                    {renderContent(profileUser.bio, false)}
                  </div>
                ) : (
                  <p className="mt-2 text-xs italic text-[var(--muted)]">{t("rightSidebar.bioEmpty")}</p>
                )}

                {/* Links */}
                {profileUser.links && profileUser.links.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-[var(--card-border)] pt-3">
                    {profileUser.links.map((link, i) => (
                      <a
                        key={i}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-[var(--muted)] transition-all hover:bg-[var(--brand-light)] hover:text-[var(--brand)]"
                      >
                        <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </svg>
                        <span className="truncate">{link.name}</span>
                      </a>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        {/* ── Pinned Projects (profil page only) ──────────── */}
        {isProfilePage && (
          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-4">              <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--foreground)]">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z" />
              </svg>
              {t("rightSidebar.pinnedProjects")}
            </h3>
            {loading ? (
              <div className="mt-3 animate-pulse space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-2 rounded-lg p-2">
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-gray-200 dark:bg-gray-700" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
                      <div className="h-2 w-1/2 rounded bg-gray-100 dark:bg-gray-700" />
                    </div>
                  </div>
                ))}
              </div>
            ) : profileUser && profileUser.projects.length > 0 ? (
              <div className="mt-3 space-y-2">
                {profileUser.projects.map((project) => (
                  <div key={project.id} className="group relative">
                    <Link
                      href={`/project/${project.slug || project.id}`}
                      className="flex items-center gap-2 rounded-lg p-2 transition-all hover:bg-[var(--brand-light)]"
                    >
                      {project.image ? (
                        <img src={project.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--brand)]/20 to-[var(--brand)]/5 text-xs font-bold text-[var(--brand)]">
                          {project.title.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-[var(--foreground)]">
                          {project.title}
                        </span>
                        {project.tags.length > 0 && (
                          <span className="block truncate text-[10px] text-[var(--muted)]">
                            {project.tags.slice(0, 3).join(", ")}
                          </span>
                        )}
                      </div>
                    </Link>
                    {isOwnProfile && (
                      <div className="absolute right-1 top-1 z-20">
                        <button
                          onClick={(e) => { e.stopPropagation(); setOpenMenuProjectId(openMenuProjectId === project.id ? null : project.id); }}
                          className="rounded-lg p-1 text-[var(--muted)] opacity-0 transition-all hover:bg-[var(--brand-light)] hover:text-[var(--brand)] group-hover:opacity-100"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                          </svg>
                        </button>
                        {openMenuProjectId === project.id && (
                          <div ref={menuRef} className="absolute right-0 top-full z-50 mt-1 w-36 overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card)] py-1 shadow-lg" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleUnpinProject(project); }}
                              className="flex w-full items-center gap-2 px-4 py-2 text-xs font-medium text-amber-600 transition-colors hover:bg-amber-50 dark:hover:bg-amber-950/30"
                            >
                              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              Unpin
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs italic text-[var(--muted)]">{t("rightSidebar.noPinned")}</p>
            )}
          </div>
        )}

        {/* ── Tags ─────────────────────────────────────────── */}
        <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-4">            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--foreground)]">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
            </svg>
            {t("rightSidebar.popularTags")}
          </h3>
          {sidebarLoading ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-7 w-20 animate-pulse rounded-full bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-800 dark:via-gray-700 dark:to-gray-800"
                />
              ))}
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tags.map((tagItem) => (
                <span
                  key={tagItem.tag}
                  className="cursor-pointer rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] hover:border-[var(--brand)] hover:bg-[var(--brand-light)] hover:text-[var(--brand)]"
                >
                  #{tagItem.tag}
                  <span className="ml-1 text-[10px] text-[var(--muted)] opacity-60">{tagItem.count}</span>
                </span>
              ))}
            </div>
          )}
        </div>



      </div>
    </aside>
  );
}
