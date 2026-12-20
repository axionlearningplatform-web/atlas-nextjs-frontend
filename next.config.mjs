/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // Don't advertise the framework in every response.
  poweredByHeader: false,
  // Dev only: let other devices on the home Wi-Fi (e.g. the iPad) load Next's JS.
  allowedDevOrigins: ["192.168.*.*"],
  /**
   * Handwriting marking POSTs carry multi-page PNG data URLs — default limits can break JSON parsing.
   * @see https://nextjs.org/docs/app/api-reference/next-config-js/serverActions
   */
  experimental: {
    serverActions: {
      bodySizeLimit: "32mb",
    },
  },
  /**
   * Cross-origin isolation lets the free on-device Whisper speech recognition
   * (Voice tab) use several CPU threads instead of one (~3-4x faster).
   * "credentialless" still allows public cross-origin resources (e.g. TikZJax in
   * the question editor). Browsers without support simply stay single-threaded.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
          // Browsers must not guess file types (blocks a class of upload/XSS tricks).
          // No X-Frame-Options: Canvas shows the site inside an iframe.
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
