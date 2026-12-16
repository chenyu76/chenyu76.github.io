import {
  download,
  installRepository,
  removeRepository,
} from "./syncRepositories.js";
import type { ReleaseRepository } from "./webConfig.js";

type Release = {
  tag_name: string;
  assets: { name: string; browser_download_url: string }[];
};

async function fetchLatestRelease(repo: string): Promise<Release> {
  const url = new URL(repo);
  const slug = url.pathname.replace(/\/$/, "").replace(/\.git$/, "");
  if (url.origin !== "https://github.com" || !/^\/[^/]+\/[^/]+$/.test(slug)) {
    throw new Error("无效的 GitHub 仓库地址");
  }
  const json = await download(
    `https://api.github.com/repos${slug}/releases/latest`,
  );
  return JSON.parse(json);
}

function selectAsset(release: Release, pattern: string) {
  const source = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");
  const matcher = new RegExp("^" + source + "$", "u");
  const matches = release.assets.filter(({ name }) => matcher.test(name));
  if (matches.length !== 1) {
    throw new Error(
      `${release.tag_name} 中 "${pattern}" 匹配到 ${matches.length} 个附件，必须恰好匹配一个。` +
        "可用附件: " +
        release.assets.map(({ name }) => name).join(", "),
    );
  }
  const asset = matches[0]!;
  if (!asset.name || /[/\\]/.test(asset.name) || /^\.{1,2}$/.test(asset.name)) {
    throw new Error("无效的附件名");
  }
  return asset;
}

export async function syncRelease(
  rootPath: string,
  config: ReleaseRepository,
  latest = fetchLatestRelease,
) {
  const { repo, asset, dest } = config;
  const release = await latest(repo);
  const { name, browser_download_url } = selectAsset(release, asset);
  console.log(`[Release] ${repo} ${release.tag_name} / ${name} -> ${dest}`);

  await installRepository(rootPath, config, browser_download_url, name);
}

export async function deleteReleases(
  rootPath: string,
  repos: ReleaseRepository[],
) {
  for (const config of repos) {
    await removeRepository(rootPath, config);
  }
}
