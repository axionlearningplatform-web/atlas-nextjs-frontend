import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { proxyImage } from "@/lib/binaryProxy"

// A picture from an essay's stimulus.
export async function GET(_request, context) {
  const { id, key } = await context.params
  return proxyImage(`${DJANGO_API_ENDPOINT}/questions/essays/${encodeURIComponent(id)}/images/${encodeURIComponent(key)}/`)
}
