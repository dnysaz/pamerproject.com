import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";

export async function POST() {
  const adminName = process.env.ADMIN_NAME || "Pamer Project";
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    return NextResponse.json({ message: "ADMIN_EMAIL and ADMIN_PASSWORD env vars required" }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existing) {
    return NextResponse.json({ message: "Admin already exists", user: { email: existing.email, role: existing.role } });
  }

  const hashed = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.create({
    data: {
      name: adminName,
      username: `pamerproject`,
      email: adminEmail,
      password: hashed,
      role: "ADMIN",
    },
  });

  return NextResponse.json({ message: "Admin created", user: { email: admin.email, role: admin.role } });
}
