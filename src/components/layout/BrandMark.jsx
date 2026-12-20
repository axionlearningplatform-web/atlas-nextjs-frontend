import { cn } from "@/lib/utils"

// The logo mark: the deep brand blue, with an ivory serif A. The only place the deep blue is used.
export default function BrandMark({ className, size = "md" }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[9px] bg-[#304B9C] text-[#F2EFE8] shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
        size === "md" && "size-9 text-[21px]",
        size === "lg" && "size-11 text-[25px]",
        className
      )}
      aria-hidden
    >
      <span className="-mt-px pr-[1px]">A</span>
    </span>
  )
}
