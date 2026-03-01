import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";

const rootDir = process.cwd();
const publicDir = resolve(rootDir, "public");
const sitemapPath = resolve(publicDir, "sitemap.xml");
const robotsPath = resolve(publicDir, "robots.txt");
const siteLinksPath = resolve(rootDir, "src/assets/siteLinks.json");

const mode = process.env.MODE || "production";
const env = loadEnv(mode, rootDir, "");

const normalizeSiteUrl = (rawUrl) => {
  const candidate = (rawUrl || "").trim();
  if (!candidate) {
    throw new Error("Missing VITE_SITE_URL in environment.");
  }

  const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  const parsed = new URL(withProtocol);
  if (!/^https?:$/i.test(parsed.protocol)) {
    throw new Error(`Invalid VITE_SITE_URL protocol: ${parsed.protocol}`);
  }
  return parsed;
};

const normalizeHttpUrl = (rawUrl) => {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (!/^https?:$/i.test(parsed.protocol)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const toHomepage = (url) => `${url.origin}${url.pathname.replace(/\/+$/, "") || ""}/`;

const getSubdomainUrlsFromSiteLinks = (siteUrl) => {
  if (!existsSync(siteLinksPath)) return [];
  try {
    const raw = readFileSync(siteLinksPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const rootHost = siteUrl.hostname.toLowerCase();
    const candidateHosts = new Set();

    for (const item of parsed) {
      const target = normalizeHttpUrl(item?.link);
      if (!target) continue;
      const host = target.hostname.toLowerCase();
      if (host === rootHost) continue;
      if (!host.endsWith(`.${rootHost}`)) continue;
      candidateHosts.add(host);
    }

    return Array.from(candidateHosts)
      .sort()
      .map((host) => new URL(`${siteUrl.protocol}//${host}/`));
  } catch (error) {
    console.warn("[seo] failed to parse siteLinks.json:", error);
    return [];
  }
};

const buildSitemapXml = (homeUrl, subdomainUrls = []) => {
  const basePath = homeUrl.pathname.replace(/\/+$/, "");
  const homepage = `${homeUrl.origin}${basePath || ""}/`;
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = [new URL(homepage), ...subdomainUrls];
  const urlNodes = urls
    .map((url, index) => {
      const priority = index === 0 ? "1.0" : "0.8";
      return `  <url>
    <loc>${toHomepage(url)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
};

const buildRobotsTxt = (sitemapUrl, currentContent) => {
  const currentLines = (currentContent || "").split(/\r?\n/);
  const withoutOldSitemap = currentLines.filter((line) => !/^\s*Sitemap:/i.test(line));
  const hasRule = withoutOldSitemap.some((line) => /^\s*User-agent:/i.test(line));
  const lines = hasRule
    ? withoutOldSitemap
    : ["User-agent: *", "Allow: /", ...withoutOldSitemap.filter((line) => line.trim())];

  const normalized = lines.filter((line, idx, arr) => {
    if (!line.trim()) {
      return idx > 0 && arr[idx - 1].trim() !== "";
    }
    return true;
  });

  if (normalized.length > 0 && normalized[normalized.length - 1].trim() !== "") {
    normalized.push("");
  }
  normalized.push(`Sitemap: ${sitemapUrl}`);
  return `${normalized.join("\n")}\n`;
};

const siteUrl = normalizeSiteUrl(env.VITE_SITE_URL);
const sitemapUrl = `${siteUrl.origin}${siteUrl.pathname.replace(/\/+$/, "")}/sitemap.xml`;
const subdomainUrls = getSubdomainUrlsFromSiteLinks(siteUrl);
const sitemapXml = buildSitemapXml(siteUrl, subdomainUrls);

writeFileSync(sitemapPath, sitemapXml, "utf8");

const currentRobots = existsSync(robotsPath) ? readFileSync(robotsPath, "utf8") : "";
const nextRobots = buildRobotsTxt(sitemapUrl, currentRobots);
writeFileSync(robotsPath, nextRobots, "utf8");

console.info(`[seo] sitemap generated: ${sitemapPath}`);
console.info(`[seo] robots updated: ${robotsPath}`);
if (subdomainUrls.length > 0) {
  console.info(`[seo] subdomains included: ${subdomainUrls.map((u) => u.hostname).join(", ")}`);
}
