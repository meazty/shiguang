import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/noto-serif-sc";
import "@fontsource-variable/jetbrains-mono";
import "@excalidraw/excalidraw/index.css";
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

const themeScript = `(function(){try{
var account=localStorage.getItem('shiguang:account-id');var raw=localStorage.getItem(account?'lumen-settings:'+account:'lumen-settings');var s=raw?JSON.parse(raw):{};
var t=s.theme||localStorage.getItem('lumen-theme');
var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);
if(d)document.documentElement.classList.add('dark');
var root=document.documentElement;
root.dataset.accent=s.accentCustom?'custom':(s.accent||'signature');
var fill=s.accentFill||(s.accentFinish==='solid'?'solid':'gradient');var material=s.accentMaterial||(s.accentFinish==='glass'?'glass':'flat');root.dataset.accentFill=fill;root.dataset.accentMaterial=material;
root.dataset.customBg=s.backgroundType&&s.backgroundType!=='none'?'1':'0';
var p=s.paper;if(p==='sand'||p==='linen'||p==='butter')p='warm';
root.dataset.paper=p||'rice';
root.dataset.fontSize=s.fontSize||'none';
root.dataset.pageWidth=s.pageWidth||'standard';
root.dataset.font=s.font||'serif';
root.dataset.uiFont=s.uiFont||'system';
root.dataset.radiusControl=s.radiusControl||s.radius||'none';
root.dataset.radiusCard=s.radiusCard||s.radius||'none';
root.dataset.radiusPopover=s.radiusPopover||s.radius||'none';
root.dataset.radiusModal=s.radiusModal||s.radius||'none';
root.dataset.radius=s.radiusCard||s.radius||'none';
root.dataset.pageIcons=s.pageIcons||'emoji';
root.dataset.codeHighlight=s.codeHighlight===false?'0':'1';
root.dataset.contrast=s.contrast?'high':'normal';
root.dataset.showStats=s.showStats===false?'0':'1';
root.dataset.density=s.density||'comfortable';
root.dataset.showBrand=s.showBrand===false?'0':'1';
root.style.setProperty('--lm-accent-angle',(s.accentAngle||135)+'deg');
if(s.accentCustom){
  var from=s.accentFrom||'#2f6f63';var to=s.accentTo||'#78b3a4';
  var opacity=Math.max(0,Math.min(100,Number(s.accentOpacity)||100))/100;
  var rgba=function(hex){var m=/^#([0-9a-f]{6})$/i.exec(hex);if(!m)return hex;var v=m[1];return 'rgba('+parseInt(v.slice(0,2),16)+','+parseInt(v.slice(2,4),16)+','+parseInt(v.slice(4,6),16)+','+opacity+')';};
  var channel=function(hex,i){return parseInt(hex.slice(i,i+2),16)/255;};
  var lum=function(hex){var m=/^#([0-9a-f]{6})$/i.exec(hex);if(!m)return .5;var v=m[1];return .2126*channel(v,0)+.7152*channel(v,2)+.0722*channel(v,4);};
  root.style.setProperty('--lm-accent',from);
  root.style.setProperty('--lm-accent-2',to);
  root.style.setProperty('--lm-accent-soft','color-mix(in srgb, '+from+' 14%, transparent)');
  root.style.setProperty('--lm-accent-fill',rgba(from));
  root.style.setProperty('--lm-accent-fill-2',rgba(to));
  root.style.setProperty('--lm-accent-contrast',(lum(from)+lum(to))/2>.62?'#1f1f1f':'#ffffff');
}
}catch(e){}})();`;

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
