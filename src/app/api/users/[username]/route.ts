import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";

// Hilangkan password dari response user
const userSelect = {
  id: true,
  name: true,
  username: true,
  bio: true,
  avatar: true,
  avatarPosition: true,
  coverImage: true,
  coverPosition: true,
  website: true,
  github: true,
  linkedin: true,
  links: true,
  createdAt: true,
} as const;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await params;
    const session = await auth();
    const isOwner = session?.user?.id === (await prisma.user.findUnique({ where: { username }, select: { id: true } }))?.id;

    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        ...userSelect,
        _count: {
          select: {
            posts: {
              where: { type: "cerita" },
            },
            projects: {
              where: isOwner ? {} : { visibility: "PUBLIC" },
            },
            likes: true,
            jobs: true,
          },
        },
        posts: {
          orderBy: { createdAt: "desc" },
          take: 10,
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
        },
        projects: {
          where: { pinned: true, ...(isOwner ? {} : { visibility: "PUBLIC" }) },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            image: true,
            tags: true,
            liveUrl: true,
            repoUrl: true,
            _count: { select: { comments: true, likes: true } },
          },
        },
        jobs: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            title: true,
            company: true,
            slug: true,
            description: true,
            location: true,
            type: true,
            salary: true,
            salaryMin: true,
            salaryMax: true,
            currency: true,
            tags: true,
            image: true,
            contactEmail: true,
            url: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    const enrichedPosts = await Promise.all((user.posts || []).map(async (post) => {
      let comments = post._count.comments;
      let likes = post._count.likes;
      if (post.projectId) {
        const [pc, pl] = await Promise.all([
          prisma.comment.count({ where: { projectId: post.projectId } }),
          prisma.like.count({ where: { projectId: post.projectId } }),
        ]);
        comments += pc;
        likes = pl;
      }
      return { ...post, _count: { comments, likes } };
    }));

    return NextResponse.json({ user: { ...user, posts: enrichedPosts } });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan";
    return NextResponse.json({ message }, { status: 500 });
  }
}
