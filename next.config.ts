import type { NextConfig } from "next";

const backendUrl = process.env.OPENFANG_BACKEND_URL || "http://127.0.0.1:50051";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
