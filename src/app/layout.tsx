import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./style.css";
import "./studio.css";
import "./playback.css";
import "./responsive.css";
export const metadata: Metadata = {
  title: "Forma · AI 应用工作台",
  description: "用自然语言生成、预览和修改你的网页应用。",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
