import fs from "fs";
import path from "path";

import {
  allMarkdown2Html,
  convertMarkdown,
  generateHtmlFile,
  readTemplateHTML,
} from "./convert2HTML.js";
import { repositoryPath, syncRepositories } from "./syncRepositories.js";
import { syncRelease } from "./syncReleases.js";
import { __dirname, tocGen } from "./toc.js";
import { generateRecommend } from "./generateRecommend.js";
import { gitRepositories, recommend, releaseRepositories } from "./webConfig.js";
import { detectLanguage, UI } from "./language.js";
import type { Lang } from "./language.js";
import { langJs } from "./language.js";

const html = String.raw;

function getMdContent(filePath: string): string {
  if (!fs.existsSync(filePath)) return "";
  try {
    return convertMarkdown(filePath).html;
  } catch {
    return "";
  }
}

function getMdSource(
  dirPath: string,
  baseName: string,
  lang: Lang,
): string | null {
  const zhPath = path.join(dirPath, `${baseName}-zh.md`);
  const enPath = path.join(dirPath, `${baseName}-en.md`);
  const unsuffixedPath = path.join(dirPath, `${baseName}.md`);

  if (lang === "zh") {
    if (fs.existsSync(zhPath)) return zhPath;
    if (!fs.existsSync(enPath) && fs.existsSync(unsuffixedPath)) {
      const content = fs.readFileSync(unsuffixedPath, "utf8");
      if (detectLanguage(content) === "zh") return unsuffixedPath;
    }
    if (fs.existsSync(enPath) && fs.existsSync(unsuffixedPath)) {
      const content = fs.readFileSync(unsuffixedPath, "utf8");
      if (detectLanguage(content) === "zh") return unsuffixedPath;
    }
    return null;
  }

  if (fs.existsSync(enPath)) return enPath;
  if (!fs.existsSync(zhPath) && fs.existsSync(unsuffixedPath)) {
    const content = fs.readFileSync(unsuffixedPath, "utf8");
    if (detectLanguage(content) === "en") return unsuffixedPath;
  }
  if (fs.existsSync(zhPath) && fs.existsSync(unsuffixedPath)) {
    const content = fs.readFileSync(unsuffixedPath, "utf8");
    if (detectLanguage(content) === "en") return unsuffixedPath;
  }
  return null;
}

const templateHTML = readTemplateHTML(path.join(__dirname, "template.html"));
const rootPath = path.dirname(__dirname);

if (!process.env.SKIP_SYNC) {
  await syncRepositories(rootPath, gitRepositories);
  for (const release of releaseRepositories) {
    await syncRelease(rootPath, release);
  }
}

// Release 中的 Markdown 和 HTML 都是成品，离线生成时也要跳过。
const articles = allMarkdown2Html(
  rootPath,
  templateHTML,
  rootPath,
  releaseRepositories.map(repositoryPath),
);

const cardStyle = html`
  <style>
    .card {
      box-shadow: 0 0 1px rgba(0, 0, 0, 0.15);
      display: flex;
      flex-direction: column;
      font-family: sans-serif;
      margin: 40px auto;
    }
    @media (max-width: 799px) {
      .card {
        max-width: var(--main-width);
      }
    }
    .card-top {
      flex: 1;
      background-color: #ffffff;
      padding: 40px;
      color: #333333;
    }
    .card-bottom {
      height: 50px;
      background-color: #f7f7f9;
      border-top: 1px solid #eaeaea;
      padding: 0 40px;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      color: #888888;
      font-size: 14px;
    }
    :root[data-theme="dark"] .card-top {
      background-color: #252535;
      color: #cdd6f4;
    }
    :root[data-theme="dark"] .card-bottom {
      background-color: #1a1a28;
      border-top-color: #313244;
      color: #6c7086;
    }
  </style>
`;

const tocStyle = "";

const treeHtml = tocGen(rootPath, articles);

const readmeZhSource = getMdSource(rootPath, "README", "zh");
const readmeEnSource = getMdSource(rootPath, "README", "en");
const readmeZh = readmeZhSource ? getMdContent(readmeZhSource) : "";
const readmeEn = readmeEnSource ? getMdContent(readmeEnSource) : "";

const toolsZhSource = getMdSource(
  path.join(rootPath, "program"),
  "readme",
  "zh",
);
const toolsEnSource = getMdSource(
  path.join(rootPath, "program"),
  "readme",
  "en",
);
const toolsZh = toolsZhSource ? getMdContent(toolsZhSource) : "";
const toolsEn = toolsEnSource ? getMdContent(toolsEnSource) : "";

const recommendAll = recommend
  .flatMap((item) => {
    const zh = generateRecommend(1, articles, "zh", [item]);
    const en = generateRecommend(1, articles, "en", [item]);
    return [zh, en].filter((s) => s.trim() !== "");
  })
  .join("");

const indexBody = html`
  <div data-lang="zh">
    ${readmeZh}
  </div>
  <div data-lang="en">
    ${readmeEn}
  </div>
</div></div>
${recommendAll}
<div class="content-wrapper"><div class="content">
  <div data-lang="zh">
    <h2>${UI.tools_heading.zh}</h2>
    ${toolsZh}
  </div>
  <div data-lang="en">
    <h2>${UI.tools_heading.en}</h2>
    ${toolsEn}
  </div>
`;

generateHtmlFile(
  path.join(rootPath, "index.html"),
  templateHTML,
  "chenyu",
  cardStyle,
  "",
  indexBody,
  "",
  langJs,
  "",
  "index",
);

const tocExtraJs = html`
  ${langJs}
  <script>
    document.addEventListener("click", (e) => {
      const folder = e.target.closest(".tree-folder");
      if (folder) {
        const branch = folder.closest(".tree-branch");
        if (branch) {
          branch.classList.toggle("tree-collapsed");
        }
      }
    });
  </script>
`;

const tocBody = html`
  <div data-lang="zh">
    <h1>${UI.toc_heading_main.zh}</h1>
  </div>
  <div data-lang="en">
    <h1>${UI.toc_heading_main.en}</h1>
  </div>
  ${treeHtml}
`;

generateHtmlFile(
  path.join(rootPath, "toc.html"),
  templateHTML,
  UI.toc_heading_main.zh,
  tocStyle,
  "",
  tocBody,
  "",
  tocExtraJs,
  "",
  "toc",
);

fs.writeFileSync(
  path.join(rootPath, "rss.xml"),
  generateRecommend(2, articles),
);
fs.writeFileSync(
  path.join(rootPath, "rss-zh.xml"),
  generateRecommend(2, articles, "zh"),
);
fs.writeFileSync(
  path.join(rootPath, "rss-en.xml"),
  generateRecommend(2, articles, "en"),
);
fs.writeFileSync(
  path.join(rootPath, "rss-zh-en.xml"),
  generateRecommend(2, articles, "zh-first"),
);
fs.writeFileSync(
  path.join(rootPath, "rss-en-zh.xml"),
  generateRecommend(2, articles, "en-first"),
);

generateHtmlFile(
  path.join(rootPath, "404.html"),
  templateHTML,
  "404 not found",
  "",
  "",
  html`
    <h1>404 Not Found</h1>
    <div>
      <p>${UI.page_not_found.en}</p>
      <br /><img src="/img/404.svg" />
    </div>
  `,
  "",
  "",
  "",
  "index",
);
