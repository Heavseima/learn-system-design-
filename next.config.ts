import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  // Lessons that moved between tracks keep their old addresses working.
  async redirects() {
    return [
      { source: "/learn/cicd/gitops-with-argo-cd", destination: "/learn/kubernetes/gitops-with-argo-cd", permanent: true },
      { source: "/learn/kubernetes/running-production-clusters", destination: "/learn/platform/running-production-clusters", permanent: true },
    ];
  },
};

// Plugins are named as strings so Turbopack can load them.
const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: ["rehype-slug", "rehype-highlight"],
  },
});

export default withMDX(nextConfig);
