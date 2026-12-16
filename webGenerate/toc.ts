import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { type ArticlesMap } from "./generateRecommend.js";
import { tr } from "./language.js";

const html = String.raw;

export const __filename = fileURLToPath(import.meta.url);
export const __dirname = path.dirname(__filename);

const clickableExtension = [".html"];
const hashExtension = [".js"];
const folderBlackList = ["node_modules", "webGenerate"];
const jsFolderBlackList = ["webGenerate", "program", "img", "libs"];

function pathLabel(name: string, title?: string): string {
  // The Markdown converter also uses the file stem as a fallback title.
  if (title && title !== name) return title;
  return name.replace(/[_-]+/g, " ");
}

function folderTreeHtml(
  dir: string,
  articles: ArticlesMap,
): string {
  function visit(currentPath: string, relativePath: string): string {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentPath, { withFileTypes: true });
    } catch {
      return "";
    }

    const folderBlackListFull = folderBlackList.map((b) =>
      path.join(dir, b),
    );
    if (folderBlackListFull.some((b) => currentPath.startsWith(b))) return "";

    const subdirs: fs.Dirent[] = [];
    const files: { name: string; baseName: string }[] = [];

    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        subdirs.push(entry);
      } else if (
        entry.isFile() &&
        clickableExtension.some((ext) => entry.name.endsWith(ext))
      ) {
        if (
          entry.name.endsWith(".js") &&
          jsFolderBlackList.some((item) => currentPath.includes(item))
        )
          continue;
        const baseName = path.basename(entry.name, path.extname(entry.name));
        files.push({ name: entry.name, baseName });
      }
    }

    subdirs.sort((a, b) => a.name.localeCompare(b.name));
    files.sort((a, b) => a.baseName.localeCompare(b.baseName));

    if (subdirs.length === 0 && files.length === 0) return "";

    let result = "";

    for (const sub of subdirs) {
      const subPath = path.join(currentPath, sub.name);
      const subRel = path.posix.join(relativePath, sub.name);

      result += visit(subPath, subRel);
    }

    // Only group language variants and redirects belonging to the same article.
    const fileGroups = new Map<string, typeof files>();
    for (const f of files) {
      const base = f.baseName.replace(/-(zh|en)$/, "");
      const stem = articles[path.posix.join(relativePath, base)]
        ? base
        : f.baseName;
      let group = fileGroups.get(stem);
      if (!group) {
        group = [];
        fileGroups.set(stem, group);
      }
      group.push(f);
    }

    // Resource-only subdirectories contribute no entries to the tree.
    const singlePage = relativePath !== "" && !result && fileGroups.size === 1;
    const folder = path.posix.basename(relativePath);
    const folderZh = pathLabel(folder, tr(folder, "zh"));
    const folderEn = pathLabel(folder, tr(folder, "en"));

    for (const [stem, group] of fileGroups) {
      function linkTitle(folderName: string, title?: string): string {
        const label = pathLabel(stem, title);
        if (!singlePage) return label;
        if (stem === "index" || stem === "readme") return folderName;
        return `${folderName} / ${label}`;
      }

      const articleKey = path.posix.join(relativePath, stem);
      const article = articles[articleKey];

      if (article) {
        if (article.lang === "both" || article.lang === "zh") {
          const zhFile = group.find((g) => g.baseName === stem || g.baseName === `${stem}-zh`);
          const zhHref = article.url_zh || (zhFile ? path.posix.join("/", relativePath, zhFile.name) : "");
          const isFallback = article.lang === "zh" ? ' data-fallback="true"' : "";
          result += html`<li data-lang="zh"${isFallback}>
            <a href="${zhHref}">${linkTitle(folderZh, article.title_zh)}</a>
          </li>`;
        }
        if (article.lang === "both" || article.lang === "en") {
          const enFile = group.find((g) => g.baseName === stem || g.baseName === `${stem}-en`);
          const enHref = article.url_en || (enFile ? path.posix.join("/", relativePath, enFile.name) : "");
          const isFallback = article.lang === "en" ? ' data-fallback="true"' : "";
          result += html`<li data-lang="en"${isFallback}>
            <a href="${enHref}">${linkTitle(folderEn, article.title_en)}</a>
          </li>`;
        }
      } else {
        for (const f of group) {
          const hrefBase = path.posix.join("/", relativePath, f.name);
          const isJsHash = hashExtension.some((ext) => f.name.endsWith(ext));
          result += html`<li>
            ${isJsHash ? `<a href="#">` : `<a href="${hrefBase}">`}${linkTitle(folderZh)}</a>
          </li>`;
        }
      }
    }

    if (!relativePath || !result || singlePage) return result;

    return html`<li class="tree-branch tree-collapsed">
      <span class="tree-folder" data-lang="zh">${folderZh}</span>
      <span class="tree-folder" data-lang="en">${folderEn}</span>
      <ul>
        ${result}
      </ul>
    </li>`;
  }

  const tree = visit(dir, "");

  return html`<ul class="file-tree">
    <li class="tree-root">
      <span class="tree-folder" data-lang="zh">/root</span>
      <span class="tree-folder" data-lang="en">/root</span>
      <ul>
        ${tree}
      </ul>
    </li>
  </ul>`;
}

export function tocGen(dir: string, articles: ArticlesMap): string {
  const tree = folderTreeHtml(dir, articles);
  return tree;
}
