# 网站编译流程

通过Github action, 每次push上去时会通过npm调用`webGenerate/main.ts`，将目录下的`.md`文件都转成`.html`,然后遍历文件夹，将这些html加入到网站目录中

## 同步 GitHub 仓库

在 `webConfig.ts` 中按项目选择同步方式。每次构建网站时获取最新内容。注意其他项目发布 Release 没法自动触发本站构建。

- `gitRepositories` 下载默认分支的 `HEAD.zip`，解压到配置目录下以仓库名命名的子目录。没有首页时，脚本会将 `README.md` 改名为 `index.md`。
- `releaseRepositories` 从最新正式 Release 中下载指定附件。

普通仓库仍按目录分组填写。`webConfig.ts` 在内部转换后导出 `{ repo, dest }` 数组，其中 `dest` 已包含仓库名。例如 `program` 下的 `hextris` 对应 `program/hextris`。Release 配置直接填写完整目标目录，并额外指定 `asset`。

```ts
export const releaseRepositories: ReleaseRepository[] = [
  {
    repo: toMyRepo("baguenaudier-animation"),
    asset: "index.html",
    dest: "program/baguenaudier-animation",
  },
  {
    repo: "https://github.com/example/project",
    asset: "web-*.zip",
    dest: "program/project",
  },
];
```

`asset` 区分大小写，匹配完整文件名。`*` 匹配任意数量的字符，`?` 匹配一个字符。每条配置必须匹配且仅匹配一个附件。匹配、下载或解压失败会中止构建，保留线上旧站。

## 主页推荐

- 配置在 `webConfig.ts` 中的 `recommend` 会显示在主页上。

## 特殊的markdown语法

网站处理markdown文件时具有以下附加特性：

- 第一行如果以`# `开头，这个标题会被作为文章大标题和标签页标题。
- 最后一行如果是日期，会被作为脚注使用小号的灰色字体附在文末。同时文末的分隔符（如果有）会被删除。
- 如果一个代码块里包含unicode线段（`┌ ┐ └ ┘ ─ │`），这个代码块会被显示为让线能连起来的紧凑格式、使用白色背景、不显示复制按钮
- 支持公式，但是似乎由于我的配置原因行间公式前面需要有两个或以上的`\n`；并且`$$`后面必须立即跟随`\n`，`$`开头的行内公式前面必须有一个空格。

## 手动使用

在 `webGenerate` 目录下运行。同步需要 `curl` 和 `unzip`。

```bash
npm start           # 同步仓库和 Release，生成网站
npm run start:test  # 跳过两类同步，使用本地已有文件生成网站
npm run clean       # 删除生成的文件和同步目录
```
