"use client"

import { ChevronsUpDown, LogOut, Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useAuth } from "../authProvider"
import { useRouter } from "next/navigation"

// Bottom of the sidebar: your name and your role here, with the account menu.
export default function AccountDropdown({ collapsed = false, role }) {
    const auth = useAuth()
    const router = useRouter()
    const { setTheme } = useTheme()
    const name = auth.username || "Account"

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none transition-colors hover:bg-[#1F1D19] focus-visible:ring-2 focus-visible:ring-[#8D9AC4]/50",
                    collapsed && "justify-center px-0"
                )}
            >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#2E2C26] bg-[#24221E] text-[14px] font-medium text-[#ECE8DF]">
                    {name.slice(0, 1).toUpperCase()}
                </span>
                {!collapsed && (
                    <>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14.5px] font-medium text-[#ECE8DF]">{name}</span>
                            {role && <span className="block truncate text-[12.5px] text-[#8C877A]">{role}</span>}
                        </span>
                        <ChevronsUpDown className="size-4 shrink-0 text-[#8C877A]" strokeWidth={1.6} />
                    </>
                )}
                <span className="sr-only">Account menu</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="min-w-56 rounded-xl border border-[#2E2C26] bg-[#1F1D19] text-[#ECE8DF] ring-0">
                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-[#ECE8DF]">
                        {name}
                        {auth.activeRole && (
                            <span className="block text-xs font-normal capitalize text-[#8C877A]">
                                {auth.activeRole.replaceAll("_", " ")}
                            </span>
                        )}
                    </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-[#2E2C26]" />
                <DropdownMenuGroup>
                    <DropdownMenuItem disabled className="opacity-35">
                        <Sun className="mr-2 size-4" />
                        Light
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("dark")}>
                        <Moon className="mr-2 size-4" />
                        Dark
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("system")}>
                        <Monitor className="mr-2 size-4" />
                        System
                    </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-[#2E2C26]" />
                <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => router.push('/logout')}>
                        <LogOut className="mr-2 size-4" />
                        Log out
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
