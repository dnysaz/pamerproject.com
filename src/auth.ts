import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import GitHubProvider from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID || "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string },
        });

        if (!user || !user.password) return null;

        const isValid = await bcrypt.compare(
          credentials.password as string,
          user.password
        );

        if (!isValid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          image: user.avatar,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      // Google/GitHub login — pastikan user tersimpan di database
      if (account?.provider === "google" || account?.provider === "github") {
        if (!user.email) return false;

        const existing = await prisma.user.findUnique({ where: { email: user.email } });

        if (!existing) {
          // Generate username dari nama (sama logika dengan register)
          let base = (user.name || "user")
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s]/g, "")
            .replace(/\s+/g, "")
            .slice(0, 15);
          if (!base) base = "user";

          // Cari username unik
          let username = base;
          for (let suffix = 10; suffix < 999999; suffix++) {
            const test = `${base}${suffix}`;
            const exists = await prisma.user.findUnique({ where: { username: test } });
            if (!exists) { username = test; break; }
          }

          // Simpan user baru dengan avatar dari provider!
          await prisma.user.create({
            data: {
              name: user.name || "User",
              username,
              email: user.email,
              avatar: user.image || null,
              password: null, // Tidak punya password (social login)
            },
          });
        } else if (!existing.avatar && user.image) {
          // User sudah ada tapi belum punya avatar — update dari social
          await prisma.user.update({
            where: { id: existing.id },
            data: { avatar: user.image },
          });
        }

        return true;
      }

      return true;
    },
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.username = (user as any).username;
        token.picture = user.image;
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { role: true, username: true, avatar: true, name: true },
        });
        if (dbUser) {
          token.role = dbUser.role;
          token.username = dbUser.username;
          token.picture = dbUser.avatar;
          token.name = dbUser.name;
        }
      }
      // Update token saat session di-update — baca data terbaru dari DB
      if (trigger === "update") {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { avatar: true, username: true, name: true, role: true },
        });
        if (dbUser) {
          token.picture = dbUser.avatar;
          token.username = dbUser.username;
          token.name = dbUser.name;
          token.role = dbUser.role;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).username = token.username;
        (session.user as any).image = token.picture;
        (session.user as any).role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
};

// Helper untuk server-side session — kompatibel dengan semua API routes yang pakai auth()
export async function auth() {
  return getServerSession(authOptions);
}
