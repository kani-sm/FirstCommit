import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: {
    colors: {
      ink: "#0b1020", panel: "#111a2d", line: "#24314a",
      muted: "#91a0b8", accent: "#8b9cff", mint: "#70e1c1"
    },
    boxShadow: { glow: "0 0 0 1px rgba(139,156,255,.16), 0 16px 48px rgba(0,0,0,.22)" }
  }},
  plugins: []
};
export default config;
