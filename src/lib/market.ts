import { getAsyncDbAdapter } from "@/lib/db/client";
import { nowIso } from "@/lib/db";
import { createCustomTemplate } from "@/lib/page-templates";
import {
  bullet,
  heading,
  numbered,
  paragraph,
  templateBlocks,
  todo,
  type PageTemplate,
} from "@/lib/templates";

export type MarketPack = {
  id: string;
  name: string;
  icon: string;
  version: string;
  description: string;
  tags: string[];
  pages: PageTemplate[];
};

export type MarketInstall = {
  packId: string;
  status: "enabled" | "disabled";
  version: string;
  templateIds: string[];
  installedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MarketInstallView = {
  status: MarketInstall["status"];
  version: string;
  templateCount: number;
  installedAt: string;
  updatedAt: string;
};

export type MarketInstallAction = "install" | "upgrade" | "repair";

export const MARKET_EXPORT_FORMAT = "shiguang-template-market";
export const MARKET_EXPORT_VERSION = 1;

export type MarketPackBundle = {
  format: typeof MARKET_EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  packs: MarketPack[];
};

export type MarketPackView = {
  id: string;
  name: string;
  icon: string;
  version: string;
  description: string;
  tags: string[];
  pages: Array<
    Pick<PageTemplate, "name" | "description" | "icon" | "title"> & {
      outline: string[];
    }
  >;
  custom: boolean;
  install: MarketInstallView | null;
};

export class MarketError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const QUOTE_BLOCK = {
  type: "quote",
  props: {},
  content: [],
  children: [],
};

const PACKS: MarketPack[] = [
  {
    id: "project-kickoff",
    name: "项目启动包",
    icon: "🚀",
    version: "1.0.0",
    description: "从章程、里程碑到风险登记，帮团队在开工会前后把方向说清楚。",
    tags: ["项目", "协作", "规划"],
    pages: [
      {
        id: "kickoff-charter",
        name: "项目章程",
        icon: "🚩",
        title: "项目章程",
        description: "目标、范围、角色与验收标准",
        blocks: [
          heading("项目目标"),
          paragraph(""),
          heading("范围"),
          bullet("包含："),
          bullet("不包含："),
          heading("角色分工"),
          bullet("负责人："),
          bullet("成员："),
          heading("验收标准"),
          todo(""),
          todo(""),
        ],
      },
      {
        id: "kickoff-milestones",
        name: "里程碑计划",
        icon: "🗺️",
        title: "里程碑计划",
        description: "关键节点、依赖与本周推进项",
        blocks: [
          heading("关键里程碑"),
          todo("M1 — 日期："),
          todo("M2 — 日期："),
          todo("M3 — 日期："),
          heading("依赖与风险"),
          bullet("依赖："),
          bullet("风险："),
          heading("本周推进"),
          todo(""),
        ],
      },
      {
        id: "kickoff-risks",
        name: "风险登记",
        icon: "⚠️",
        title: "风险登记",
        description: "记录风险影响、应对与升级机制",
        blocks: [
          heading("风险清单"),
          numbered("风险描述 / 影响 / 应对："),
          heading("观察项"),
          bullet(""),
          heading("升级机制"),
          paragraph(""),
        ],
      },
    ],
  },
  {
    id: "reading-loop",
    name: "阅读沉淀包",
    icon: "📚",
    version: "1.0.0",
    description: "书目卡片、摘录批注与读后行动，让读完的书真正留下东西。",
    tags: ["阅读", "学习"],
    pages: [
      {
        id: "reading-card",
        name: "书目卡片",
        icon: "📕",
        title: "书目卡片",
        description: "书籍信息与一句话推荐",
        blocks: [
          heading("书籍信息"),
          bullet("书名："),
          bullet("作者："),
          bullet("分类："),
          heading("一句话推荐"),
          paragraph(""),
          heading("适合谁读"),
          paragraph(""),
        ],
      },
      {
        id: "reading-excerpts",
        name: "摘录与批注",
        icon: "✍️",
        title: "摘录与批注",
        description: "原文摘录、批注与关联想法",
        blocks: [
          heading("摘录"),
          QUOTE_BLOCK,
          heading("批注"),
          paragraph(""),
          heading("关联想法"),
          bullet(""),
        ],
      },
      {
        id: "reading-actions",
        name: "读后行动",
        icon: "✅",
        title: "读后行动",
        description: "读完要做的一件事与后续复盘",
        blocks: [
          heading("要改变的一件事"),
          paragraph(""),
          heading("下一步行动"),
          todo(""),
          todo(""),
          heading("复盘日期"),
          bullet(""),
        ],
      },
    ],
  },
  {
    id: "retro-kit",
    name: "复盘包",
    icon: "🔁",
    version: "1.0.0",
    description: "每周、每月与关键决策的复盘模板，把经验变成下一次的起点。",
    tags: ["复盘", "成长"],
    pages: [
      {
        id: "retro-weekly",
        name: "每周复盘",
        icon: "🧭",
        title: "每周复盘",
        description: "完成情况、原因与下周安排",
        blocks: [
          heading("本周完成"),
          todo(""),
          todo(""),
          heading("没完成的事"),
          bullet("原因："),
          heading("学到什么"),
          paragraph(""),
          heading("下周三件事"),
          numbered(""),
          numbered(""),
          numbered(""),
        ],
      },
      {
        id: "retro-monthly",
        name: "月度复盘",
        icon: "📆",
        title: "月度复盘",
        description: "关键词、数据与下月主题",
        blocks: [
          heading("月度关键词"),
          paragraph(""),
          heading("数据与进展"),
          bullet(""),
          heading("高光与低谷"),
          paragraph(""),
          heading("下月主题"),
          paragraph(""),
        ],
      },
      {
        id: "retro-decision",
        name: "决策记录",
        icon: "⚖️",
        title: "决策记录",
        description: "背景、选项、决定与影响",
        blocks: [
          heading("背景"),
          paragraph(""),
          heading("可选项"),
          numbered(""),
          numbered(""),
          heading("最终决定"),
          paragraph(""),
          heading("影响与回滚"),
          paragraph(""),
        ],
      },
    ],
  },
];

export function marketPacks(): MarketPack[] {
  return PACKS;
}

export function findMarketPack(packId: string): MarketPack | null {
  return PACKS.find((pack) => pack.id === packId) ?? null;
}

type MarketPackRow = {
  id: string;
  name: string;
  icon: string;
  version: string;
  description: string;
  tags: unknown;
  pages: unknown;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

function stringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function asCustomPack(row: MarketPackRow): MarketPack | null {
  const pages = stringListPages(row.pages);
  if (!pages) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    icon: String(row.icon ?? ""),
    version: String(row.version),
    description: String(row.description ?? ""),
    tags: stringList(row.tags),
    pages,
  };
}

function stringListPages(value: unknown): PageTemplate[] | null {
  if (typeof value === "string") {
    try {
      return stringListPages(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value)) return null;
  const pages = value.filter(
    (item): item is PageTemplate =>
      Boolean(item) && typeof item === "object" && Array.isArray((item as PageTemplate).blocks),
  );
  return pages.length === value.length ? pages : null;
}

async function listCustomPacks(): Promise<MarketPack[]> {
  const rows = await getAsyncDbAdapter().all<MarketPackRow>(
    "SELECT * FROM market_packs ORDER BY created_at",
  );
  return rows
    .map(asCustomPack)
    .filter((pack): pack is MarketPack => pack !== null);
}

export async function allMarketPacks(): Promise<MarketPack[]> {
  const custom = (await listCustomPacks()).filter(
    (pack) => !findMarketPack(pack.id),
  );
  return [...PACKS, ...custom];
}

export async function findAnyMarketPack(
  packId: string,
): Promise<MarketPack | null> {
  const builtin = findMarketPack(packId);
  if (builtin) return builtin;
  const row = await getAsyncDbAdapter().get<MarketPackRow>(
    "SELECT * FROM market_packs WHERE id = ?",
    [packId],
  );
  return row ? asCustomPack(row) : null;
}

const PACK_ID = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const PACK_VERSION = /^[0-9A-Za-z][0-9A-Za-z._-]{0,19}$/;

function requiredString(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new MarketError(`${label}不能为空`, 400);
  }
  const text = value.trim();
  if (text.length > max) {
    throw new MarketError(`${label}不能超过 ${max} 个字符`, 400);
  }
  return text;
}

function optionalString(
  value: unknown,
  fallback: string,
  label: string,
  max: number,
): string {
  if (value === undefined || value === null || value === "") return fallback;
  return requiredString(value, label, max);
}

export function parseMarketPack(value: unknown): MarketPack {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MarketError("模板包必须是 JSON 对象", 400);
  }
  const input = value as Record<string, unknown>;
  const id = requiredString(input.id, "模板包 id", 64);
  if (!PACK_ID.test(id)) {
    throw new MarketError("id 只能使用小写字母、数字和连字符（2-64 位）", 400);
  }
  const name = requiredString(input.name, "模板包名称", 40);
  const version = optionalString(input.version, "1.0.0", "版本号", 20);
  if (!PACK_VERSION.test(version)) {
    throw new MarketError("版本号只能包含字母、数字、点和连字符", 400);
  }
  const icon = optionalString(input.icon, "📦", "图标", 8);
  const description = optionalString(input.description, "", "描述", 200);

  if (input.tags !== undefined && !Array.isArray(input.tags)) {
    throw new MarketError("tags 必须是数组", 400);
  }
  const tags = (Array.isArray(input.tags) ? input.tags : []).map((tag) =>
    requiredString(tag, "标签", 20),
  );
  if (tags.length > 6) throw new MarketError("标签最多 6 个", 400);

  if (!Array.isArray(input.pages) || input.pages.length === 0) {
    throw new MarketError("模板包至少包含一个页面", 400);
  }
  if (input.pages.length > 30) {
    throw new MarketError("模板包最多包含 30 个页面", 400);
  }
  const pages = input.pages.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new MarketError(`第 ${index + 1} 个页面格式不正确`, 400);
    }
    const page = item as Record<string, unknown>;
    const pageName = requiredString(page.name, `第 ${index + 1} 个页面名称`, 40);
    const blocks = page.blocks;
    if (!Array.isArray(blocks)) {
      throw new MarketError(`页面「${pageName}」的 blocks 必须是数组`, 400);
    }
    return {
      id: `page-${index + 1}`,
      name: pageName,
      title: optionalString(page.title, pageName, `页面「${pageName}」标题`, 40),
      icon: optionalString(page.icon, "📄", `页面「${pageName}」图标`, 8),
      description: optionalString(
        page.description,
        "",
        `页面「${pageName}」描述`,
        120,
      ),
      blocks,
    };
  });

  const pack: MarketPack = { id, name, icon, version, description, tags, pages };
  if (JSON.stringify(pack).length > 400_000) {
    throw new MarketError("模板包内容过大（上限约 400KB）", 400);
  }
  return pack;
}

export function parseMarketPackFile(value: unknown): MarketPack[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MarketError("模板文件必须是 JSON 对象", 400);
  }
  const input = value as Record<string, unknown>;
  if (typeof input.format === "string") {
    if (input.format !== MARKET_EXPORT_FORMAT) {
      throw new MarketError("不是拾光模板市场文件", 400);
    }
    if (input.version !== MARKET_EXPORT_VERSION) {
      throw new MarketError(
        `不支持的模板文件版本：${String(input.version)}`,
        400,
      );
    }
    if (!Array.isArray(input.packs) || input.packs.length === 0) {
      throw new MarketError("模板文件不包含模板包", 400);
    }
    return parsePackList(input.packs);
  }
  if (Array.isArray(input.packs)) {
    if (input.packs.length === 0) {
      throw new MarketError("模板文件不包含模板包", 400);
    }
    return parsePackList(input.packs);
  }
  if (input.pack !== undefined) {
    return [parseMarketPack(input.pack)];
  }
  return [parseMarketPack(input)];
}

function parsePackList(values: unknown[]): MarketPack[] {
  if (values.length > 50) {
    throw new MarketError("一次最多导入 50 个模板包", 400);
  }
  const packs = values.map(parseMarketPack);
  const ids = new Set<string>();
  for (const pack of packs) {
    if (ids.has(pack.id)) {
      throw new MarketError(`模板文件内 id 重复：${pack.id}`, 400);
    }
    ids.add(pack.id);
  }
  return packs;
}

async function upsertCustomMarketPack(
  pack: MarketPack,
  accountId: string | null,
): Promise<void> {
  const now = nowIso();
  await getAsyncDbAdapter().run(
    `INSERT INTO market_packs (id, name, icon, version, description, tags, pages, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       icon = excluded.icon,
       version = excluded.version,
       description = excluded.description,
       tags = excluded.tags,
       pages = excluded.pages,
       updated_at = excluded.updated_at`,
    [
      pack.id,
      pack.name,
      pack.icon,
      pack.version,
      pack.description,
      JSON.stringify(pack.tags),
      JSON.stringify(pack.pages),
      accountId,
      now,
      now,
    ],
  );
}

export async function importMarketPacks(
  value: unknown,
  accountId: string | null,
): Promise<{ packs: MarketPack[]; overwritten: string[] }> {
  const packs = parseMarketPackFile(value);
  for (const pack of packs) {
    if (findMarketPack(pack.id)) {
      throw new MarketError(
        `模板包「${pack.name}」的 id 与内置模板包冲突，请修改后重试`,
        409,
      );
    }
  }
  const ids = packs.map((pack) => pack.id);
  const rows = await getAsyncDbAdapter().all<{ id: string }>(
    `SELECT id FROM market_packs WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  const existing = new Set(rows.map((row) => row.id));
  const overwritten: string[] = [];
  for (const pack of packs) {
    await withPackLock(pack.id, () => upsertCustomMarketPack(pack, accountId));
    if (existing.has(pack.id)) overwritten.push(pack.id);
  }
  return { packs, overwritten };
}

export async function removeCustomMarketPack(packId: string): Promise<void> {
  return withPackLock(packId, async () => {
    if (findMarketPack(packId)) {
      throw new MarketError("内置模板包不可删除", 409);
    }
    const row = await getAsyncDbAdapter().get<{ id: string }>(
      "SELECT id FROM market_packs WHERE id = ?",
      [packId],
    );
    if (!row) throw new MarketError("模板包不存在", 404);
    if (await getInstall(packId)) {
      throw new MarketError("请先卸载该模板包", 409);
    }
    await getAsyncDbAdapter().run("DELETE FROM market_packs WHERE id = ?", [
      packId,
    ]);
  });
}

export async function exportMarketPacks(
  packId?: string | null,
): Promise<MarketPackBundle | null> {
  if (packId) {
    const pack = await findAnyMarketPack(packId);
    return pack ? marketPackBundle([pack]) : null;
  }
  return marketPackBundle(await allMarketPacks());
}

function marketPackBundle(packs: MarketPack[]): MarketPackBundle {
  return {
    format: MARKET_EXPORT_FORMAT,
    version: MARKET_EXPORT_VERSION,
    exportedAt: nowIso(),
    packs,
  };
}

function blockText(block: unknown): string {
  if (!block || typeof block !== "object") return "";
  const content = (block as { content?: unknown }).content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) =>
      part &&
      typeof part === "object" &&
      typeof (part as { text?: unknown }).text === "string"
        ? String((part as { text: string }).text)
        : "",
    )
    .join("")
    .trim();
}

export function pageOutline(blocks: unknown[], limit = 12): string[] {
  const headings: string[] = [];
  const texts: string[] = [];
  const walk = (items: unknown[]) => {
    for (const raw of items) {
      if (headings.length >= limit && texts.length >= 3) return;
      if (!raw || typeof raw !== "object") continue;
      const block = raw as {
        type?: string;
        children?: unknown[];
      };
      const text = blockText(raw);
      if (text && block.type === "heading" && headings.length < limit) {
        headings.push(text);
      } else if (text && texts.length < 3) {
        texts.push(text);
      }
      if (Array.isArray(block.children)) walk(block.children);
    }
  };
  walk(blocks);
  return headings.length > 0 ? headings : texts;
}

function parseIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function asInstall(row: {
  pack_id: string;
  status: string;
  version: string;
  template_ids: unknown;
  installed_by: string | null;
  created_at: string;
  updated_at: string;
}): MarketInstall {
  return {
    packId: String(row.pack_id),
    status: row.status === "disabled" ? "disabled" : "enabled",
    version: String(row.version ?? ""),
    templateIds: parseIds(row.template_ids),
    installedBy: row.installed_by ? String(row.installed_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toView(
  install: MarketInstall,
  existing?: Set<string>,
): MarketInstallView {
  return {
    status: install.status,
    version: install.version,
    templateCount: existing
      ? install.templateIds.filter((id) => existing.has(id)).length
      : install.templateIds.length,
    installedAt: install.createdAt,
    updatedAt: install.updatedAt,
  };
}

async function listInstalls(): Promise<Map<string, MarketInstall>> {
  const rows = await getAsyncDbAdapter().all<{
    pack_id: string;
    status: string;
    version: string;
    template_ids: unknown;
    installed_by: string | null;
    created_at: string;
    updated_at: string;
  }>("SELECT * FROM market_installs");
  return new Map(rows.map((row) => [String(row.pack_id), asInstall(row)]));
}

async function getInstall(packId: string): Promise<MarketInstall | null> {
  const row = await getAsyncDbAdapter().get<{
    pack_id: string;
    status: string;
    version: string;
    template_ids: unknown;
    installed_by: string | null;
    created_at: string;
    updated_at: string;
  }>("SELECT * FROM market_installs WHERE pack_id = ?", [packId]);
  return row ? asInstall(row) : null;
}

async function saveInstall(
  packId: string,
  status: MarketInstall["status"],
  templateIds: string[],
  accountId: string | null,
  version: string,
): Promise<MarketInstall> {
  const now = nowIso();
  await getAsyncDbAdapter().run(
    `INSERT INTO market_installs (pack_id, status, version, template_ids, installed_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(pack_id) DO UPDATE SET
       status = excluded.status,
       version = excluded.version,
       template_ids = excluded.template_ids,
       installed_by = excluded.installed_by,
       updated_at = excluded.updated_at`,
    [packId, status, version, JSON.stringify(templateIds), accountId, now, now],
  );
  return (await getInstall(packId))!;
}

async function deleteTemplates(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const placeholders = ids.map(() => "?").join(", ");
  await getAsyncDbAdapter().run(
    `DELETE FROM page_templates WHERE id IN (${placeholders})`,
    ids,
  );
}

async function createPackTemplates(
  pack: MarketPack,
  accountId: string | null,
): Promise<string[]> {
  const ids: string[] = [];
  try {
    for (const page of pack.pages) {
      const template = await createCustomTemplate({
        name: page.name,
        description: `${pack.name} · ${page.description}`,
        icon: page.icon,
        title: page.title,
        doc: JSON.stringify(templateBlocks(page)),
        workspaceId: null,
        createdBy: accountId,
        marketPackId: pack.id,
      });
      ids.push(template.id);
    }
  } catch (error) {
    await deleteTemplates(ids).catch(() => undefined);
    throw error;
  }
  return ids;
}

export async function marketCatalog(): Promise<MarketPackView[]> {
  const [packs, installs, templateRows] = await Promise.all([
    allMarketPacks(),
    listInstalls(),
    getAsyncDbAdapter().all<{ id: string }>("SELECT id FROM page_templates"),
  ]);
  const existing = new Set(templateRows.map((row) => String(row.id)));
  return packs.map((pack) => {
    const install = installs.get(pack.id) ?? null;
    return {
      id: pack.id,
      name: pack.name,
      icon: pack.icon,
      version: pack.version,
      description: pack.description,
      tags: pack.tags,
      custom: !findMarketPack(pack.id),
      pages: pack.pages.map((page) => ({
        name: page.name,
        description: page.description,
        icon: page.icon,
        title: page.title,
        outline: pageOutline(page.blocks),
      })),
      install: install ? toView(install, existing) : null,
    };
  });
}

const packLocks = new Map<string, Promise<unknown>>();

async function withPackLock<T>(
  packId: string,
  run: () => Promise<T>,
): Promise<T> {
  const previous = packLocks.get(packId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => current);
  packLocks.set(packId, tail);
  await previous.catch(() => undefined);
  try {
    return await run();
  } finally {
    release();
    if (packLocks.get(packId) === tail) packLocks.delete(packId);
  }
}

export async function installMarketPack(
  packId: string,
  accountId: string | null,
  action: MarketInstallAction = "install",
): Promise<MarketInstallView> {
  return withPackLock(packId, () =>
    installMarketPackUnlocked(packId, accountId, action),
  );
}

async function installMarketPackUnlocked(
  packId: string,
  accountId: string | null,
  action: MarketInstallAction,
): Promise<MarketInstallView> {
  const pack = await findAnyMarketPack(packId);
  if (!pack) throw new MarketError("模板包不存在", 404);
  const existing = await getInstall(packId);
  if (action === "install") {
    if (existing?.status === "enabled") {
      throw new MarketError(
        existing.version && existing.version !== pack.version
          ? "模板包有新版本，请升级"
          : "该模板包已安装",
        409,
      );
    }
    const ids = await createPackTemplates(pack, accountId);
    const install = await saveInstall(
      packId,
      "enabled",
      ids,
      accountId,
      pack.version,
    );
    return toView(install);
  }
  if (!existing || existing.status !== "enabled") {
    throw new MarketError("请先安装该模板包", 404);
  }
  if (action === "upgrade" && existing.version === pack.version) {
    throw new MarketError("已是最新版本", 409);
  }
  await deleteTemplates(existing.templateIds);
  const ids = await createPackTemplates(pack, accountId);
  return toView(
    await saveInstall(packId, "enabled", ids, accountId, pack.version),
  );
}

export async function setMarketPackEnabled(
  packId: string,
  enabled: boolean,
  accountId: string | null,
): Promise<MarketInstallView> {
  return withPackLock(packId, () =>
    setMarketPackEnabledUnlocked(packId, enabled, accountId),
  );
}

async function setMarketPackEnabledUnlocked(
  packId: string,
  enabled: boolean,
  accountId: string | null,
): Promise<MarketInstallView> {
  const pack = await findAnyMarketPack(packId);
  if (!pack) throw new MarketError("模板包不存在", 404);
  const existing = await getInstall(packId);
  if (!existing) throw new MarketError("该模板包尚未安装", 404);
  if (enabled === (existing.status === "enabled")) {
    return toView(existing);
  }
  if (enabled) {
    const ids = await createPackTemplates(pack, accountId);
    return toView(
      await saveInstall(packId, "enabled", ids, accountId, pack.version),
    );
  }
  await deleteTemplates(existing.templateIds);
  return toView(
    await saveInstall(packId, "disabled", [], accountId, existing.version),
  );
}

export async function uninstallMarketPack(packId: string): Promise<void> {
  return withPackLock(packId, () => uninstallMarketPackUnlocked(packId));
}

async function uninstallMarketPackUnlocked(packId: string): Promise<void> {
  const existing = await getInstall(packId);
  if (!existing) throw new MarketError("该模板包尚未安装", 404);
  await deleteTemplates(existing.templateIds);
  await getAsyncDbAdapter().run(
    "DELETE FROM market_installs WHERE pack_id = ?",
    [packId],
  );
}

export async function marketPackView(
  packId: string,
): Promise<MarketPackView | null> {
  const views = await marketCatalog();
  return views.find((view) => view.id === packId) ?? null;
}
