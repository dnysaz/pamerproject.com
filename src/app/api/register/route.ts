import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { censorFields } from "@/lib/censor";

// Daftar username yang direserved — tidak boleh digunakan user
const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "superuser", "system",
  "api", "api-v1", "api-v2", "v1", "v2",
  "login", "register", "signup", "signin", "logout",
  "forgot-password", "reset-password",
  "settings", "setting", "config", "configuration",
  "profile", "account", "user", "users",
  "home", "beranda",
  "projects", "project",
  "freelance", "jobs", "job",
  "technews", "tech-news",
  "notifications", "notif",
  "trending", "trend",
  "about", "privacy", "terms", "contact",
  "help", "support", "faq",
  "search", "cari",
  "pamerproject", "pamer",
  "null", "undefined",
  "index", "main", "default",
]);

function generateUsername(name: string): string {
  // Ambil dari name, lowercase, buang karakter aneh
  let base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, "");

  if (!base) base = "user";
  if (base.length > 15) base = base.slice(0, 15);

  // Jika base ternyata reserved, tambah suffix "u"
  if (RESERVED_USERNAMES.has(base)) {
    base += "u";
  }

  return base;
}

async function getUniqueUsername(base: string): Promise<string> {
  // Mulai dari 2 digit (10), 3 digit (100), 4 digit (1000), dst
  // Langsung increment — yang penting digit minimal 2
  for (let suffix = 10; suffix < 999999; suffix++) {
    const username = `${base}${suffix}`;
    const existing = await prisma.user.findUnique({ where: { username } });
    if (!existing) return username;
  }
  // Fallback: base + timestamp (hampir tidak pernah kepake)
  return `${base}${Date.now()}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, email, password } = censorFields(body, ['name']);

    if (!name || !email || !password) {
      return NextResponse.json(
        { message: "Semua field harus diisi" },
        { status: 400 }
      );
    }

    // 🔒 Validasi format email
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { message: "Format email tidak valid" },
        { status: 400 }
      );
    }

    // 🔒 Validasi panjang password minimal
    if (password.length < 6) {
      return NextResponse.json(
        { message: "Password minimal 6 karakter" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        { message: "Email sudah terdaftar" },
        { status: 400 }
      );
    }

    // Generate username otomatis dari nama
    const base = generateUsername(name);
    const username = await getUniqueUsername(base);

    const hashedPassword = await bcrypt.hash(password, 12);

    await prisma.user.create({
      data: {
        name,
        username,
        email,
        password: hashedPassword,
      },
    });

    return NextResponse.json({ message: "Akun berhasil dibuat" });
  } catch (err: unknown) {
    console.error("[REGISTER ERROR]", err);
    return NextResponse.json(
      { message: "Terjadi kesalahan" },
      { status: 500 }
    );
  }
}
