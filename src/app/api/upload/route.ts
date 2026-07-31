import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { compressImage, isImageMimeType, validateImageSize } from "@/lib/image";
import { uploadToR2, generateImageKey, generateFileKey, isR2Configured } from "@/lib/r2";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    // Wajib login untuk upload
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Harus login terlebih dahulu" }, { status: 401 });
    }

    // Rate limit: max 10 uploads per user per minute
    const rlKey = getRateLimitKey(req, `upload:${session.user.id}`);
    const rl = await checkRateLimit(rlKey, { max: 10, windowMs: 60 * 1000 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak upload. Tunggu 1 menit." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
      );
    }

    if (!isR2Configured()) {
      return NextResponse.json(
        { error: "Penyimpanan (R2) belum dikonfigurasi. Hubungi admin." },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "File tidak ditemukan" }, { status: 400 });
    }

    const isImage = isImageMimeType(file.type);

    if (isImage) {
      // Validate image input size — compression will reduce to ~64KB
      const sizeError = validateImageSize(file.size, 512 * 1024);
      if (sizeError) {
        return NextResponse.json({ error: sizeError }, { status: 400 });
      }

      const bytes = await file.arrayBuffer();
      const input = Buffer.from(bytes);
      const result = await compressImage(input);
      const key = generateImageKey();
      const imageUrl = await uploadToR2(key, result.buffer, "image/webp");

      return NextResponse.json({
        success: true,
        type: "image",
        preview: imageUrl,
        file: {
          name: file.name.replace(/\.[^.]+$/, ".webp"),
          key,
          sizeKB: result.sizeKB,
          originalSizeKB: result.originalSizeKB,
          compressed: result.compressed,
          width: result.width,
          height: result.height,
          quality: result.quality,
        },
      });
    }

    // Document (PDF, DOC, etc.)
    const maxDocSize = 512 * 1024; // 512KB
    if (file.size > maxDocSize) {
      return NextResponse.json({ error: "Ukuran file maksimal 512KB" }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const ext = file.name.split(".").pop() || "bin";
    const key = generateFileKey(ext);
    const url = await uploadToR2(key, buffer, file.type);

    return NextResponse.json({
      success: true,
      type: "document",
      url,
      file: {
        name: file.name,
        key,
        sizeKB: Math.round(buffer.length / 1024),
        mime: file.type,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memproses file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
