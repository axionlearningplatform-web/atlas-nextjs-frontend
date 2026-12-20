import { cookies } from "next/headers"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"

const TOKEN_AGE = 3600
const REFRESH_TOKEN_AGE = 60 * 60 * 24 * 7
const TOKEN_NAME = "auth-token"
const TOKEN_REFRESH_NAME = "auth-refresh-token"

// True when the access token is missing, unreadable, or has under a minute left.
function expiresSoon(token) {
    try {
        const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
        const { exp } = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "=")))
        return !exp || exp * 1000 < Date.now() + 60_000
    } catch {
        return true
    }
}

// The access token lasts an hour. When it has run out (or nearly), the refresh token (a week) gets a
// new one, so a page left open for a long scrape or lesson keeps working instead of failing with 401.
async function renewedToken(refresh) {
    try {
        const response = await fetch(`${DJANGO_API_ENDPOINT}/token/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ refresh }),
            cache: "no-store",
        })
        if (!response.ok) return null
        const data = await response.json()
        return typeof data?.access === "string" ? data.access : null
    } catch {
        return null
    }
}

export async function getToken(){
    //api requests
    const cookie = await cookies()
    const current = cookie.get(TOKEN_NAME)?.value
    if (current && !expiresSoon(current)) return current
    const refresh = cookie.get(TOKEN_REFRESH_NAME)?.value
    if (!refresh) return current
    const fresh = await renewedToken(refresh)
    if (!fresh) return current
    try {
        await setToken(fresh)
    } catch {
        // Server Components cannot set cookies; the new token still serves this request.
    }
    return fresh
}

export async function getRefershToken(){
    //api requests
    const cookie = await cookies()
    const myAuthToken = cookie.get(TOKEN_REFRESH_NAME)
    return myAuthToken?.value
}

export async function setToken(authToken){
    //login
    const cookie = await cookies()
    return cookie.set({
        name: TOKEN_NAME,
        value: authToken,
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV !== 'development',
        maxAge: TOKEN_AGE,
    })
}

export async function setRefreshToken(authRefreshToken){
    //login
    const cookie = await cookies()
    return cookie.set({
        name: TOKEN_REFRESH_NAME,
        value: authRefreshToken,
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV !== 'development',
        maxAge: REFRESH_TOKEN_AGE,
    })
}

export async function deleteToken(){
    //logout
    const cookie = await cookies()
    cookie.delete(TOKEN_REFRESH_NAME)
    return cookie.delete(TOKEN_NAME)
}
