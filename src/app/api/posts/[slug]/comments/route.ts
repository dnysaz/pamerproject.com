import { NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { createNotification } from "@/lib/notif";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { cacheHeaders } from "@/lib/cache";
import { censorFields } from "@/lib/censor";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const url = new URL(req.url);
    const skip = parseInt(url.searchParams.get("skip") || "0", 10);
    const take = parseInt(url.searchParams.get("take") || "10", 10);

    const post = await prisma.post.findUnique({ where: { slug }, select: { id: true } });
    if (!post) {
      return NextResponse.json({ message: "Postingan tidak ditemukan" }, { status: 404 });
    }

    const session = await auth();
    const userId = session?.user?.id;

    const totalComments = await prisma.comment.count({
      where: { postId: post.id, parentId: null },
    });

    const comments = await prisma.comment.findMany({
      where: { postId: post.id, parentId: null },
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      skip,
      take: take || 10,
      include: {
        user: {
          select: { id: true, name: true, username: true, avatar: true },
        },
        replies: {
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: { id: true, name: true, username: true, avatar: true },
            },
            _count: { select: { likes: true } },
            likes: userId
              ? { where: { userId }, select: { id: true } }
              : false,
          },
        },
        _count: { select: { likes: true } },
        likes: userId
          ? { where: { userId }, select: { id: true } }
          : false,
      },
    });

    // Format response: tambah isLiked
    const formatted = comments.map((c) => ({
      ...c,
      isLiked: Array.isArray(c.likes) ? c.likes.length > 0 : false,
      likes: undefined, // hapus raw likes
      replies: c.replies.map((r: any) => ({
        ...r,
        isLiked: Array.isArray(r.likes) ? r.likes.length > 0 : false,
        likes: undefined,
      })),
    }));

    return NextResponse.json({ comments: formatted, total: totalComments }, { headers: cacheHeaders(10) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memuat komentar";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Harus login terlebih dahulu" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(getRateLimitKey(req, "comment"), { max: 20, windowMs: 60_000 });
    if (!allowed) {
      return NextResponse.json({ message: "Terlalu banyak request, coba lagi nanti" }, { status: 429 });
    }

    const { slug } = await params;
    const post = await prisma.post.findUnique({ where: { slug }, select: { id: true, userId: true } });
    if (!post) {
      return NextResponse.json({ message: "Postingan tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json();
    const { content, parentId, ogTitle, ogDescription, ogImage, ogSiteName } = censorFields(body, ['content', 'ogTitle', 'ogDescription', 'ogSiteName']);

    if (!content?.trim()) {
      return NextResponse.json({ message: "Komentar tidak boleh kosong" }, { status: 400 });
    }

    let parentUserId: string | null = null;
    if (parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parentId },
        select: { id: true, postId: true, parentId: true, userId: true },
      });
      if (!parentComment || parentComment.postId !== post.id) {
        return NextResponse.json({ message: "Komentar induk tidak ditemukan" }, { status: 400 });
      }
      if (parentComment.parentId !== null) {
        return NextResponse.json(
          { message: "Tidak bisa membalas komentar yang sudah merupakan balasan" },
          { status: 400 }
        );
      }
      parentUserId = parentComment.userId;
    }

    // Sanitasi OG metadata — trim & batasi panjang
    const sanitizeStr = (v: string | undefined, maxLen = 500): string | null =>
      v ? String(v).trim().slice(0, maxLen) : null;

    const comment = await prisma.comment.create({
      data: {
        content: content.trim(),
        userId: session.user.id,
        postId: post.id,
        parentId: parentId || null,
        ogTitle: sanitizeStr(ogTitle, 300),
        ogDescription: sanitizeStr(ogDescription, 500),
        ogImage: sanitizeStr(ogImage, 1000),
        ogSiteName: sanitizeStr(ogSiteName, 200),
      },
      include: {
        user: {
          select: { id: true, name: true, username: true, avatar: true },
        },
        _count: { select: { likes: true } },
      },
    });

    await createNotification({
      type: "COMMENT", recipientId: post.userId, actorId: session.user.id, postId: post.id,
    });

    if (parentUserId && parentUserId !== session.user.id) {
      await createNotification({
        type: "REPLY", recipientId: parentUserId, actorId: session.user.id, postId: post.id,
      });
    }

    return NextResponse.json({
      comment: {
        ...comment,
        isLiked: false,
        replies: [],
      },
    }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal membuat komentar";
    return NextResponse.json({ message }, { status: 500 });
  }
}
