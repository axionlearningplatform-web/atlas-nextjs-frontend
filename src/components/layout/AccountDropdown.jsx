"use client"

import { Check, ChevronsUpDown, LogOut, Monitor, Moon, Sun } from "lucide-react"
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

const THEMES = [["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System", Monitor]]

// Bottom of the sidebar: your name and your role here, with the account menu and the theme.
export default function AccountDropdown({ collapsed = false, role }) {
    const auth = useAuth()
    const router = useRouter()
    const { theme, setTheme } = useTheme()
    const name = auth.username || "Account"

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none transition-colors hover:bg-ax-surface focus-visible:ring-2 focus-visible:ring-ax-peri/50",
                    collapsed && "justify-center px-0"
                )}
            >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ax-line bg-ax-raised text-[14px] font-medium text-ax-text">
                    {name.slice(0, 1).toUpperCase()}
                </span>
                {!collapsed && (
                    <>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14.5px] font-medium text-ax-text">{name}</span>
                            {role && <span className="block truncate text-[12.5px] text-ax-muted">{role}</span>}
                        </span>
                        <ChevronsUpDown className="size-4 shrink-0 text-ax-muted" strokeWidth={1.6} />
                    </>
                )}
                <span className="sr-only">Account menu</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="min-w-56 rounded-xl border border-ax-line bg-ax-surface text-ax-text ring-0">
                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-ax-text">
                        {name}
                        {auth.activeRole && (
                            <span className="block text-xs font-normal capitalize text-ax-muted">
                                {auth.activeRole.replaceAll("_", " ")}
                            </span>
                        )}
                    </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-ax-line" />
                <DropdownMenuGroup>
                    {THEMES.map(([value, label, Icon]) => (
                        <DropdownMenuItem key={value} onClick={() => setTheme(value)}>
                            <Icon className="mr-2 size-4" />
                            {label}
                            {theme === value && <Check className="ml-auto size-4 text-ax-peri-soft" strokeWidth={1.8} />}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-ax-line" />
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
