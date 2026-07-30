import { NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { createNotification } from "@/lib/notif";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { username } = await params;
    const target = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ message: "User tidak ditemukan" }, { status: 404 });
    }

    await createNotification({
      type: "VISIT",
      recipientId: target.id,
      actorId: session.user.id,
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ message: "Gagal" }, { status: 500 });
  }
}
