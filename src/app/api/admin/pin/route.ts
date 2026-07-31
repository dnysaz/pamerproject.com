import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Harus login" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (user?.role !== "ADMIN") {
      return NextResponse.json({ message: "Dilarang" }, { status: 403 });
    }

    const body = await req.json();
    const { id, type } = body as { id?: string; type?: string };

    if (!id || !type || !["project", "post"].includes(type)) {
      return NextResponse.json(
        { message: "Project atau Post id harus diisi dengan type project/post" },
        { status: 400 }
      );
    }

    if (type === "project") {
      const existingPinned = await prisma.project.findFirst({
        where: { pinned: true },
        select: { id: true },
      });
      if (existingPinned) {
        await prisma.project.update({
          where: { id: existingPinned.id },
          data: { pinned: false },
        });
      }
      const project = await prisma.project.findUnique({ where: { id } });
      if (!project) {
        return NextResponse.json({ message: "Project tidak ditemukan" }, { status: 404 });
      }
      const updated = await prisma.project.update({
        where: { id },
        data: { pinned: true },
        select: { id: true, title: true, slug: true, description: true, image: true, tags: true, liveUrl: true, repoUrl: true, pinned: true, status: true },
      });
      return NextResponse.json({ item: { ...updated, type: "project" } });
    }

    const existingPinnedPost = await prisma.post.findFirst({
      where: { pinned: true },
      select: { id: true },
    });
    if (existingPinnedPost) {
      await prisma.post.update({
        where: { id: existingPinnedPost.id },
        data: { pinned: false },
      });
    }

    const post = await prisma.post.findUnique({ where: { id } });
    if (!post) {
      return NextResponse.json({ message: "Postingan tidak ditemukan" }, { status: 404 });
    }
    const updated = await prisma.post.update({
      where: { id },
      data: { pinned: true },
      select: { id: true, content: true, image: true, pinned: true, type: true },
    });
    return NextResponse.json({ item: { ...updated, type: "post" } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Harus login" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (user?.role !== "ADMIN") {
      return NextResponse.json({ message: "Dilarang" }, { status: 403 });
    }

    const pinnedProject = await prisma.project.findFirst({
      where: { pinned: true },
      select: { id: true },
    });
    if (pinnedProject) {
      await prisma.project.update({
        where: { id: pinnedProject.id },
        data: { pinned: false },
      });
    }

    const pinnedPost = await prisma.post.findFirst({
      where: { pinned: true },
      select: { id: true },
    });
    if (pinnedPost) {
      await prisma.post.update({
        where: { id: pinnedPost.id },
        data: { pinned: false },
      });
    }

    return NextResponse.json({ success: true, message: "Pin dibersihkan" });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan";
    return NextResponse.json({ message }, { status: 500 });
  }
}
