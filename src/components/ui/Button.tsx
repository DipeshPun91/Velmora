import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "outline" | "ghost" | "quiet" | "white";
type Size = "sm" | "md" | "lg" | "studio";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** Cut top-left + bottom-right corners at an angle (Velmora motif). */
  cut?: boolean;
  children: ReactNode;
};

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-[inherit] font-medium tracking-wide transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 focus-visible:outline-none";

const variants: Record<Variant, string> = {
  primary:
    "bg-(--blue) text-white border border-transparent hover:bg-[#2f7ae8]",
  outline:
    "bg-transparent text-white border border-white/25 hover:border-white/60 hover:bg-white hover:text-[#05070d]",
  ghost:
    "bg-transparent text-white border border-transparent hover:bg-white/10",
  quiet:
    "bg-[#1b1d24] text-white border-2 border-transparent hover:bg-[#242733] aria-pressed:bg-white aria-pressed:text-black",
  white: "bg-white text-[#05070d] border border-white hover:bg-white/85",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-xs",
  md: "h-10 px-6 text-sm",
  lg: "h-11 px-7 text-[0.95rem]",
  studio: "px-3.5 py-2.5 text-[0.85rem]",
};

const cutCls =
  "[clip-path:polygon(12px_0,100%_0,100%_calc(100%-12px),calc(100%-12px)_100%,0_100%,0_12px)]";

export default function Button({
  variant = "primary",
  size = "md",
  cut = false,
  className = "",
  children,
  ...rest
}: Props) {
  return (
    <button
      {...rest}
      className={`${base} ${variants[variant]} ${sizes[size]} ${
        cut ? cutCls : ""
      } ${className}`.trim()}
    >
      {children}
    </button>
  );
}
