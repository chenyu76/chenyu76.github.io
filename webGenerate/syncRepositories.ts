import { execFile } from "node:child_process";
import { lstatSync, promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { GitRepository, ReleaseRepository } from "./webConfig.js";

const run = promisify(execFile);

export async function download(url: string, file?: string) {
  const args = ["-fsSL", "--globoff", "--retry", "2", "--max-time", "300"];
  if (file) args.push("-o", file);
  const { stdout } = await run("curl", [...args, "--", url], {
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

// 同步、清理和 Markdown 排除列表使用相同的站点相对路径。
export function repositoryPath({ dest }: GitRepository) {
  const parts = dest.split(/[/\\]/).filter((part) => part && part !== ".");
  if (
    path.win32.isAbsolute(dest) ||
    !parts.length ||
    parts.some((part) => part.startsWith("."))
  ) {
    throw new Error("无效的仓库目标目录: " + dest);
  }
  return path.join(...parts);
}

// 同步和清理都会替换整个目录，禁止通过符号链接越界。
function repositoryDirectory(rootPath: string, config: GitRepository) {
  let dir = rootPath;
  for (const part of repositoryPath(config).split(path.sep)) {
    dir = path.join(dir, part);
    const stats = lstatSync(dir, { throwIfNoEntry: false });
    if (stats && !stats.isDirectory()) {
      throw new Error("仓库路径不是普通目录: " + dir);
    }
  }
  return dir;
}

async function extractZip(archive: string, output: string) {
  await run("unzip", ["-qo", archive, "-d", output]);
  const entries = await fs.readdir(output, {
    recursive: true,
    withFileTypes: true,
  });
  if (entries.some((entry) => entry.isSymbolicLink())) {
    throw new Error("ZIP 中不能包含符号链接");
  }
  if (!entries.some((entry) => entry.isFile())) {
    throw new Error("ZIP 中没有文件");
  }
  const top = await fs.readdir(output, { withFileTypes: true });
  const only = top.length === 1 ? top[0] : undefined;
  return only?.isDirectory() ? path.join(output, only.name) : output;
}

async function renameReadme(dir: string) {
  const files = await fs.readdir(dir);
  if (files.some((name) => /^index\.(md|html)$/i.test(name))) return;
  const readme = files.find((name) => /^readme\.md$/i.test(name));
  if (readme)
    await fs.rename(path.join(dir, readme), path.join(dir, "index.md"));
}

export async function installRepository(
  rootPath: string,
  config: GitRepository | ReleaseRepository,
  url: string,
  name: string,
) {
  const target = repositoryDirectory(rootPath, config);
  const parent = path.dirname(target);
  await fs.mkdir(parent, { recursive: true });
  const temp = await fs.mkdtemp(path.join(parent, ".repo-"));
  try {
    const output = path.join(temp, "output");
    await fs.mkdir(output);
    const zip = /\.zip$/i.test(name);
    const file = zip ? path.join(temp, "asset.zip") : path.join(output, name);
    await download(url, file);
    const source = zip ? await extractZip(file, output) : output;

    if (!("asset" in config)) await renameReadme(source);

    await fs.rm(target, { recursive: true, force: true });
    await fs.rename(source, target);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}

export async function syncRepositories(
  rootPath: string,
  repos: GitRepository[],
) {
  await Promise.all(
    repos.map(async (config) => {
      const { repo, dest } = config;
      try {
        console.log(`[仓库] ${repo} / HEAD.zip -> ${dest}`);
        await installRepository(
          rootPath,
          config,
          `${repo}/archive/HEAD.zip`,
          "HEAD.zip",
        );
      } catch (error) {
        console.error(`[失败] 处理 ${repo} 失败:`, error);
      }
    }),
  );
}

export async function removeRepository(
  rootPath: string,
  config: GitRepository,
) {
  await fs.rm(repositoryDirectory(rootPath, config), {
    recursive: true,
    force: true,
  });
}

export async function deleteRepositories(
  rootPath: string,
  repos: GitRepository[],
) {
  await Promise.all(
    repos.map(async (config) => {
      try {
        await removeRepository(rootPath, config);
      } catch (error) {
        console.error(`[删除失败] 无法删除 ${config.dest}:`, error);
      }
    }),
  );
}
