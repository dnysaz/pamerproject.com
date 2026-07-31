import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { cacheHeaders } from "@/lib/cache";

interface OgData {
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  url: string;
}

function parseOgMeta(html: string, url: string): OgData {
  const getMeta = (prop: string): string | null => {
    const patterns = [
      new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${prop}["']`, 'i'),
      new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+name=["']${prop}["']`, 'i'),
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) return match[1];
    }
    return null;
  };

  const title =
    getMeta("og:title") ||
    getMeta("twitter:title") ||
    html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ||
    null;

  const description =
    getMeta("og:description") ||
    getMeta("twitter:description") ||
    getMeta("description") ||
    null;

  const image =
    getMeta("og:image") ||
    getMeta("twitter:image") ||
    null;

  const siteName =
    getMeta("og:site_name") ||
    null;

  return {
    title: title?.trim() || null,
    description: description?.trim() || null,
    image: image?.trim() || null,
    siteName: siteName?.trim() || null,
    url,
  };
}

export async function GET(req: NextRequest) {
  try {
    const rl = await checkRateLimit(getRateLimitKey(req, "link-preview"), { max: 30, windowMs: 60_000 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan" },
        { status: 429 }
      );
    }

    const url = req.nextUrl.searchParams.get("url");
    if (!url) {
      return NextResponse.json({ error: "Parameter url wajib diisi" }, { status: 400 });
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(url);
      if (!["http:", "https:"].includes(targetUrl.protocol)) {
        return NextResponse.json({ error: "URL harus menggunakan http atau https" }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "URL tidak valid" }, { status: 400 });
    }

    const res = await fetch(targetUrl.toString(), {
      signal: AbortSignal.timeout(5000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PamerProjectBot/1.0; +https://pamerproject.com)",
        "Accept": "text/html,application/xhtml+xml",
      },
    });

    if (!res.ok) {
      return NextResponse.json({ og: null }, { headers: cacheHeaders(60) });
    }

    const html = await res.text();
    const og = parseOgMeta(html, targetUrl.toString());

    return NextResponse.json({ og }, { headers: cacheHeaders(300) });
  } catch {
    return NextResponse.json({ og: null });
  }
}
