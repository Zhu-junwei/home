#!/usr/bin/env node
/**
 * 把历史留言里内嵌的 base64 图片搬到 R2。
 *
 * 背景：早期图片是以 `![](data:image/png;base64,...)` 直接写进评论正文的，
 * 一条 160KB 的图在 D1 里就是 200KB 以上的纯文本，一页留言能拖到几 MB。
 * 现在这些字节应该躺在 R2，评论正文里只留 `https://<server>/img/<sha256>.<ext>`。
 *
 * 用法（在 waline/ 下执行）：
 *   node scripts/migrate-images.mjs              # 只预览，不改数据
 *   node scripts/migrate-images.mjs --apply      # 真上传 + 真改库
 *   node scripts/migrate-images.mjs --server=http://127.0.0.1:8787 --apply   # 打到本地 worker
 *
 * 特性：
 * - 走线上 /img 上传口，等于顺带把上传链路完整验证一遍；
 * - key 由内容 sha256 决定，重复执行不会产生重复文件，也不会重复改库；
 * - 改库前把原始正文完整备份到 backups/，出问题可以照着回滚。
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER_BIN = join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");
const DB_BINDING = "DB";
// 上传口校验 Origin/Referer，脚本不是浏览器，自己带上本站来源
const PAGE_ORIGIN = "https://900198.xyz";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const server = (
  args.find((arg) => arg.startsWith("--server="))?.slice("--server=".length) ||
  "https://waline.900198.xyz"
).replace(/\/+$/, "");

const DATA_URL_RE = /data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g;
const EXT_ALIAS = { jpeg: "jpg", "x-png": "png", "svg+xml": "" };
const ALLOWED = new Set(["jpg", "png", "webp", "gif"]);

const log = (...parts) => console.log(...parts);

const runWrangler = (wranglerArgs) => {
  const result = spawnSync(process.execPath, [WRANGLER_BIN, ...wranglerArgs], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`wrangler ${wranglerArgs.join(" ")} 执行失败：\n${result.stderr || result.stdout}`);
  }

  return result.stdout;
};

// wrangler --json 的 stdout 前面可能混着告警/横幅，从第一个 [ 或 { 开始截
const parseWranglerJson = (stdout) => {
  const start = stdout.search(/[[{]/);
  if (start < 0) throw new Error(`wrangler 没有输出 JSON：\n${stdout.slice(0, 400)}`);

  const payload = JSON.parse(stdout.slice(start));
  const block = Array.isArray(payload) ? payload[0] : payload;

  return block?.results ?? [];
};

const query = (sql) =>
  parseWranglerJson(runWrangler([`d1`, `execute`, DB_BINDING, `--remote`, `--json`, `--command`, sql]));

const mimeOf = (ext) => `image/${ext === "jpg" ? "jpeg" : ext}`;

const uploadOne = async (bytes, ext) => {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mimeOf(ext) }), `migrate.${ext}`);

  const response = await fetch(`${server}/img`, {
    method: "POST",
    body: form,
    headers: { origin: PAGE_ORIGIN, referer: `${PAGE_ORIGIN}/guestbook` },
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // 网关错误时响应体不是 JSON
  }

  if (!response.ok || !payload?.url) {
    throw new Error(`上传失败 HTTP ${response.status}：${payload?.errmsg || "无返回内容"}`);
  }

  return payload.url;
};

const main = async () => {
  log(`目标服务端：${server}`);
  log(`模式：${apply ? "真实执行（上传 + 改库）" : "预览（不改任何数据）"}`);
  log("");

  const rows = query(
    "SELECT id, comment FROM wl_Comment WHERE comment LIKE '%data:image/%' ORDER BY id",
  );

  if (!rows.length) {
    log("没有发现内嵌 base64 图片的留言，无需迁移。");
    return;
  }

  log(`发现 ${rows.length} 条含图留言，开始处理：`);

  const updates = [];
  const backup = [];

  for (const row of rows) {
    const original = String(row.comment ?? "");
    const matches = [...original.matchAll(DATA_URL_RE)];

    if (!matches.length) continue;

    log(`\n# ${row.id}  ${original.length} 字符，${matches.length} 张图`);

    let next = original;
    let migrated = 0;
    let skipped = 0;

    for (const [raw, rawExt, base64] of matches) {
      const ext = EXT_ALIAS[rawExt.toLowerCase()] ?? rawExt.toLowerCase();

      if (!ALLOWED.has(ext)) {
        log(`  - 跳过：不支持的格式 image/${rawExt}`);
        skipped += 1;
        continue;
      }

      const bytes = Buffer.from(base64, "base64");
      log(`  - image/${rawExt} → ${(bytes.length / 1024).toFixed(1)}KB`);

      if (!apply) {
        migrated += 1;
        continue;
      }

      const url = await uploadOne(bytes, ext);
      next = next.split(raw).join(url);
      log(`    → ${url}`);
      migrated += 1;
    }

    if (!migrated) {
      log("  - 这一条没有可迁移的图片，保持原样");
      continue;
    }

    backup.push({ id: row.id, comment: original });

    if (apply) {
      const escaped = next.replaceAll("'", "''");
      updates.push(`UPDATE wl_Comment SET comment = '${escaped}' WHERE id = ${row.id};`);
    }
  }

  if (!apply) {
    log(`\n预览完成：共 ${backup.length} 条留言待改写。加 --apply 真正执行。`);
    return;
  }

  if (!updates.length) {
    log("\n没有需要写回的改动。");
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const backupDir = join(ROOT, "backups");
  mkdirSync(backupDir, { recursive: true });

  const backupFile = join(backupDir, `images-before-${stamp}.json`);
  writeFileSync(backupFile, JSON.stringify(backup, null, 2), "utf8");
  log(`\n原始正文已备份：${backupFile}`);

  const sqlFile = join(backupDir, `images-migration-${stamp}.sql`);
  writeFileSync(sqlFile, `${updates.join("\n")}\n`, "utf8");

  log(`写回 ${updates.length} 条留言…`);
  runWrangler([`d1`, `execute`, DB_BINDING, `--remote`, `--file`, sqlFile]);

  const [{ left = 0 } = {}] = query(
    "SELECT COUNT(*) AS left FROM wl_Comment WHERE comment LIKE '%data:image/%'",
  );

  log(left === 0 ? "\n完成：库里已经没有内嵌 base64 图片了。" : `\n仍有 ${left} 条留言含 base64 图片，请检查。`);
  log(`回滚用的 SQL 与备份都在 ${backupDir}`);
};

main().catch((error) => {
  console.error(`\n迁移失败：${error.message}`);
  process.exitCode = 1;
});
