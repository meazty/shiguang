import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/noto-serif-sc";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: "拾光",
  description: "拾光 · 把散落的片刻收进一页纸",
  applicationName: "拾光",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "拾光", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#191919" },
  ],
};

const themeScript = `(function(){try{var raw=localStorage.getItem('lumen-settings');var s=raw?JSON.parse(raw):{};var t=s.theme||localStorage.getItem('lumen-theme');var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');var root=document.documentElement;root.dataset.accent=s.accent||'signature';root.dataset.accentFinish=s.accentFinish||'gradient';root.dataset.customBg=s.backgroundType&&s.backgroundType!=='none'?'1':'0';var p=s.paper;if(p==='sand'||p==='linen'||p==='butter')p='warm';root.dataset.paper=p||'rice';root.dataset.fontSize=s.fontSize||'medium';root.dataset.pageWidth=s.pageWidth||'standard';root.dataset.font=s.font||'serif';root.dataset.uiFont=s.uiFont||'system';root.dataset.radiusControl=s.radiusControl||s.radius||'medium';root.dataset.radiusCard=s.radiusCard||s.radius||'medium';root.dataset.radiusPopover=s.radiusPopover||s.radius||'medium';root.dataset.radiusModal=s.radiusModal||s.radius||'medium';root.dataset.radius=s.radiusCard||s.radius||'medium';root.dataset.pageIcons=s.pageIcons||'mono';root.dataset.codeHighlight=s.codeHighlight===false?'0':'1';root.dataset.contrast=s.contrast?'high':'normal';root.dataset.showStats=s.showStats===false?'0':'1';root.dataset.density=s.density||'comfortable';root.dataset.showBrand=s.showBrand===false?'0':'1';}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/fonts/wenkai/wenkai.css" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
