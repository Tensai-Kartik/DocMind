/** @type {import('next').NextConfig} */
const isDesktopExport = process.env.BUILD_DESKTOP === '1'

const nextConfig = {
  reactStrictMode: true,
  ...(isDesktopExport
    ? {
        output: 'export',
        images: { unoptimized: true },
      }
    : {
        experimental: {
          serverComponentsExternalPackages: ['@xenova/transformers', 'onnxruntime-node'],
        },
      }),
}

module.exports = nextConfig
