// 用法：node .github/check.mjs [基准，默认 origin/main]。检查已提交的内容，有问题就列出来并以 1 退出。
import { execFileSync, spawnSync } from "node:child_process";
import { posix } from "node:path";

const base = process.argv[2] ?? "origin/main";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26 });
const show = (path) => git("show", `HEAD:${path}`);
const files = git("ls-tree", "-r", "-z", "--name-only", "HEAD").split("\0").filter(Boolean);
const mergeBase = git("merge-base", base, "HEAD").trim();
const errors = [];

const whitespace = spawnSync("git", ["diff", "--check", mergeBase, "HEAD"], { encoding: "utf8" });
if (whitespace.status !== 0) errors.push(`删掉行尾空格或冲突标记：\n${whitespace.stdout || whitespace.stderr}`);

// 相对链接和锚点。Source/ 是保留原样的外部笔记，不查。
const known = new Set(files.flatMap((f) => f.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))));
const prose = (path) => show(path).replace(/^( *)(```|~~~)[\s\S]*?^ *\2.*$/gm, "");
const anchors = (path) => {
    const seen = new Map();
    return new Set(
        [...prose(path).matchAll(/^#{1,6} +(.+?)\s*$/gm)].map(([, title]) => {
            const text = title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase();
            const slug = text.replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "").replaceAll(" ", "-");
            const n = seen.get(slug) ?? 0;
            seen.set(slug, n + 1);
            return n ? `${slug}-${n}` : slug;
        }),
    );
};
for (const file of files.filter((f) => f.endsWith(".md") && !f.startsWith("Source/"))) {
    for (const [, link] of prose(file).replace(/`[^`\n]*`/g, "").matchAll(/\]\(<?([^)\s>]+)/g)) {
        if (/^[a-z][a-z+.-]*:/i.test(link)) continue;
        const [path, anchor] = decodeURIComponent(link).split("#");
        const target = path ? posix.join(posix.dirname(file), path).replace(/\/$/, "") : file;
        if (target !== "." && !known.has(target)) errors.push(`${file}：链接 ${link} 指向的文件不存在`);
        else if (anchor && target.endsWith(".md") && !anchors(target).has(anchor.toLowerCase()))
            errors.push(`${file}：链接 ${link} 指向的标题不存在`);
    }
}

const entries = (text) => text.split(/^(?=- )/m).filter((entry) => entry.startsWith("- "));
const decisions = entries(show("docs/DECISIONS.md"));
for (const entry of decisions) {
    if (!/^- \*\*\d{4}-\d{2}-\d{2}\*\*/.test(entry) || !entry.includes("来源："))
        errors.push(`docs/DECISIONS.md：“${entry.slice(0, 40).trim()}”要以 - **YYYY-MM-DD** 开头，并写明“来源：”`);
}
if (decisions.length < entries(git("show", `${mergeBase}:docs/DECISIONS.md`)).length)
    errors.push("docs/DECISIONS.md：少了旧决策。被取代的决策在原条目里注明，不要删");

for (const line of git("diff", "--name-status", "--no-renames", mergeBase, "HEAD").split("\n")) {
    const [status, path = ""] = line.split("\t");
    if (/^[MD]$/.test(status) && (/^Source\/(?!README\.md$)/.test(path) || /(^|\/)(LICENSE|LICENCE|COPYING|NOTICE)[^/]*$/i.test(path)))
        errors.push(`${path}：来源笔记和许可文件要保持原样，请还原`);
}
if (!files.includes("Source/README.md") || !/DigoYu[\s\S]*c7a29ea7|c7a29ea7[\s\S]*DigoYu/.test(show("Source/README.md")))
    errors.push("Source/README.md：要保留作者 DigoYu 和原提交 c7a29ea7");

for (const error of errors) console.error(`✗ ${error}`);
if (errors.length) process.exit(1);
console.log("检查通过");
