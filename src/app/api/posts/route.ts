import { NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { censorFields, censorText } from "@/lib/censor";

// Helper: parse field image jadi data terstruktur
// Helper: generate slug dari title (untuk project)
async function generateUniqueProjectSlug(title: string): Promise<string> {
  let slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!slug.includes("-") && slug.length > 0) {
    slug += "-" + Math.floor(1000 + Math.random() * 9000);
  }

  let finalSlug = slug;
  let counter = 0;
  while (true) {
    const existing = await prisma.project.findUnique({ where: { slug: finalSlug } });
    if (!existing) break;
    counter++;
    finalSlug = `${slug}-${counter}`;
  }

  return finalSlug;
}

// Helper: generate slug dari content (untuk cerita)
async function generateUniquePostSlug(content: string): Promise<string> {
  // Ambil 50 karakter pertama dari content
  const preview = content.trim().slice(0, 50);
  let slug = preview
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  // Hapus trailing hyphens setelah truncate
  slug = slug.replace(/-+$/, "");

  if (!slug) slug = "post";

  // Selalu tambah random 4 digit untuk cerita
  slug += "-" + Math.floor(1000 + Math.random() * 9000);

  // Cek uniqueness
  let finalSlug = slug;
  let counter = 0;
  while (true) {
    const existing = await prisma.post.findUnique({ where: { slug: finalSlug } });
    if (!existing) break;
    counter++;
    finalSlug = `${slug}-${counter}`;
  }

  return finalSlug;
}

function parsePostImage(
  image: string | null
): { images: string[]; linkUrl: string | null; githubUrl: string | null } {
  if (!image) return { images: [], linkUrl: null, githubUrl: null };
  try {
    const parsed = JSON.parse(image);
    if (Array.isArray(parsed)) {
      return { images: parsed, linkUrl: null, githubUrl: null };
    }
    if (parsed && typeof parsed === "object") {
      // Handle both "imgs" key (new format) and link-only posts
      return {
        images: Array.isArray(parsed.imgs) ? parsed.imgs : [],
        linkUrl: parsed.lnk || null,
        githubUrl: parsed.gh || null,
      };
    }
  } catch {
    // Not JSON — plain URL string (backward compat)
  }
  return { images: [image], linkUrl: null, githubUrl: null };
}

// GET /api/posts — ambil feed postingan (cerita + project)
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const skip = parseInt(url.searchParams.get("skip") || "0", 10);
    const take = parseInt(url.searchParams.get("take") || "10", 10);
    const type = url.searchParams.get("type");

    const where: any = type === "cerita"
      ? { type: "cerita" }
      : type === "project"
        ? { project: { visibility: "PUBLIC" } }
        : { OR: [{ type: "cerita" }, { project: { visibility: "PUBLIC" } }] };

    const posts = await prisma.post.findMany({
      skip,
      take,
      orderBy: { createdAt: "desc" },
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true,
          },
        },
        project: {
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            tags: true,
            image: true,
            liveUrl: true,
            repoUrl: true,
          },
        },
        _count: {
          select: {
            comments: true,
            likes: true,
          },
        },
      },
    });

    // Parse image field dan gabung counts project untuk tipe project
    const projectIds = posts.filter(p => p.projectId).map(p => p.projectId!);

    const [projectCommentCounts, projectLikeCounts] = projectIds.length > 0 ? await Promise.all([
      prisma.comment.groupBy({ by: ["projectId"], where: { projectId: { in: projectIds } }, _count: true }),
      prisma.like.groupBy({ by: ["projectId"], where: { projectId: { in: projectIds } }, _count: true }),
    ]) : [[], []];

    const commentMap = new Map(projectCommentCounts.map(c => [c.projectId, c._count]));
    const likeMap = new Map(projectLikeCounts.map(l => [l.projectId, l._count]));

    const parsedPosts = posts.map((post) => {
      const parsed = parsePostImage(post.image);

      let comments = post._count.comments;
      let likes = post._count.likes;

      if (post.projectId) {
        comments += commentMap.get(post.projectId) || 0;
        likes = likeMap.get(post.projectId) || 0;
      }

      return {
        ...post,
        images: parsed.images,
        linkUrl: parsed.linkUrl,
        githubUrl: parsed.githubUrl,
        image: post.image,
        _count: { comments, likes },
      };
    });

    // Feed harus selalu fresh — tidak boleh di-cache agar postingan baru langsung muncul
    return NextResponse.json({ posts: parsedPosts });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memuat postingan";
    return NextResponse.json({ message }, { status: 500 });
  }
}

// POST /api/posts — buat postingan baru (cerita / project)
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Harus login terlebih dahulu" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(getRateLimitKey(req, "create-post"), { max: 10, windowMs: 60_000 });
    if (!allowed) {
      return NextResponse.json({ message: "Terlalu banyak request, coba lagi nanti" }, { status: 429 });
    }

    const body = await req.json();
    Object.assign(body, censorFields(body, ['content', 'title', 'description']));
    if (Array.isArray(body.tags)) {
      body.tags = body.tags.map((t: string) => censorText(t).text);
    }
    const { type, images, linkUrl, githubUrl, visibility } = body;
    const imgArr: string[] = images || [];
    const postType = type === "project" ? "project" : "cerita";

    if (postType === "cerita") {
      if (!body.content?.trim() && imgArr.length === 0 && !linkUrl && !githubUrl) {
        return NextResponse.json(
          { message: "Isi minimal teks, gambar, atau link" },
          { status: 400 }
        );
      }
    } else {
      if (!body.title?.trim()) {
        return NextResponse.json(
          { message: "Judul project harus diisi" },
          { status: 400 }
        );
      }
    }

    // Simpan gambar & metadata sebagai JSON di field image
    let imageValue: string | null = null;
    if (imgArr.length > 0 || linkUrl || githubUrl) {
      const data: { imgs?: string[]; lnk?: string; gh?: string } = {};
      if (imgArr.length > 0) data.imgs = imgArr;
      if (linkUrl) data.lnk = linkUrl;
      if (githubUrl) data.gh = githubUrl;
      imageValue = JSON.stringify(data);
    }

    // Buat slug untuk cerita
    let postSlug: string | undefined;
    if (postType === "cerita" && body.content?.trim()) {
      postSlug = await generateUniquePostSlug(body.content.trim());
    }

    // Buat Post record
    const postData: Record<string, unknown> = {
      type: postType,
      slug: postSlug || null,
      content: postType === "cerita" ? (body.content?.trim() || "") : "",
      image: imageValue,
      userId: session.user.id,
    };

    // Jika project, buat juga Project record
    if (postType === "project") {
      const slug = await generateUniqueProjectSlug(body.title.trim());
      const project = await prisma.project.create({
        data: {
          title: body.title.trim(),
          slug,
          description: body.description?.trim() || null,
          tags: body.tags || [],
          image: imgArr.length > 0 ? imgArr[0] : null,
          liveUrl: linkUrl || null,
          repoUrl: githubUrl || null,
          status: "PUBLISHED",
          visibility: visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC",
          userId: session.user.id,
        },
      });
      postData.projectId = project.id;
    }

    const post = await prisma.post.create({
      data: postData as any,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true,
          },
        },
        project: {
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            tags: true,
            image: true,
            liveUrl: true,
            repoUrl: true,
          },
        },
        _count: {
          select: {
            comments: true,
            likes: true,
          },
        },
      },
    });

    const parsed = parsePostImage(post.image);

    return NextResponse.json(
      {
        post: {
          ...post,
          images: parsed.images,
          linkUrl: parsed.linkUrl,
          githubUrl: parsed.githubUrl,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal membuat postingan";
    return NextResponse.json({ message }, { status: 500 });
  }
}
