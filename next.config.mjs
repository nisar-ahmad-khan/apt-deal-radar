/** @type {import("next").NextConfig} */
export default {
  reactStrictMode: true,
  // Screens taken out of the simplified flow (Leads, Analyze, My deals) send old links to Leads.
  async redirects() {
    return ["grok", "comps", "market", "construction"].map((p) => ({ source: `/app/${p}`, destination: "/app/distressed", permanent: false }));
  },
};
