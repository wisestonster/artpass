import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { TopNav } from "@/components/ui/TopNav";
import { Footer } from "@/components/ui/Footer";

// 폰트는 next/font/google 대신 저장소에 넣은 파일(src/app/fonts/)로 self-host한다.
// dev 서버가 Google Fonts 응답에 의존하지 않게 하려는 것 — Google이 `&`가 섞인
// `fonts.gstatic.com/l/font?kit=…` 형식 URL을 돌려준 날 Turbopack이 이를 처리하지 못해
// 모든 페이지가 500이 된 적이 있다. 파일은 Google Fonts의 latin 서브셋 가변 폰트(OFL, 라이선스 동봉).
const ebGaramond = localFont({
  src: "./fonts/EBGaramond-latin-var.woff2",
  variable: "--font-eb-garamond",
  weight: "500 600",
  adjustFontFallback: "Times New Roman",
});

const inter = localFont({
  src: "./fonts/Inter-latin-var.woff2",
  variable: "--font-inter",
  weight: "400 500",
});

const jetbrainsMono = localFont({
  src: "./fonts/JetBrainsMono-latin-var.woff2",
  variable: "--font-jetbrains-mono",
  weight: "400 500",
});

export const metadata: Metadata = {
  title: "ARTPASS — 작품 등기·인증 서비스",
  description: "실물 미술품 등록, 진품확인서 발급, 소유권 이전 이력을 관리하는 작품 등기 서비스",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${ebGaramond.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="font-body min-h-full flex flex-col bg-canvas text-ink">
        <TopNav />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
