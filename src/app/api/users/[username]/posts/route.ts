import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await params;
    const session = await auth();
    const url = new URL(req.url);
    const skip = parseInt(url.searchParams.get("skip") || "0", 10);
    const take = parseInt(url.searchParams.get("take") || "10", 10);

    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json(
        { message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    const isOwner = session?.user?.id === user.id;

    const posts = await prisma.post.findMany({
      where: {
        userId: user.id,
        ...(isOwner ? {} : {
          OR: [
            { type: "cerita" },
            { project: { visibility: "PUBLIC" } },
          ],
        }),
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: {
        id: true,
        slug: true,
        content: true,
        image: true,
        createdAt: true,
        type: true,
        projectId: true,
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
          select: { comments: true, likes: true },
        },
      },
    });

    return NextResponse.json({ posts });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan";
    return NextResponse.json({ message }, { status: 500 });
  }
}
