import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import Navbar from "@/components/Navbar";
import { LangProvider } from "@/lib/lang";
import dynamic from "next/dynamic";

const MobileNav = dynamic(() => import("@/components/MobileNav"));
const Sidebar = dynamic(() => import("@/components/Sidebar"));
const RightSidebar = dynamic(() => import("@/components/RightSidebar"));

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: "PamerProject.com | Pamerkan Projectmu, Bangun Relasi dan Temukan Peluang!",
  description:
    "PamerProject adalah platform sosial untuk memamerkan project, membangun portofolio, dan terhubung dengan sesama kreator dari seluruh Indonesia. Punya project? Jangan disimpan sendiri — pamerkan, dapatkan feedback, bangun relasi, dan temukan peluang baru di sini!",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PamerProject",
  },
  icons: {
    apple: "/icon-192.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full" suppressHydrationWarning>
        <AuthProvider>
          <LangProvider>
            <Navbar />
            <div className="layout-bottom-pad pb-20 pt-14 md:pb-0">
              <div className="mx-auto max-w-7xl px-4 py-6">
                <div className="flex justify-center gap-8">
                  <Sidebar />
                  <main className="w-full max-w-[640px]">{children}</main>
                  <RightSidebar />
                </div>
              </div>
            </div>
            <MobileNav />
          </LangProvider>
        </AuthProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('theme') === 'dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                  document.documentElement.classList.add('dark');
                  localStorage.setItem('theme', 'dark');
                }
              } catch(e) {}
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              document.addEventListener('gesturestart', function(e) { e.preventDefault(); });
            `,
          }}
        />
      </body>
    </html>
  );
}
