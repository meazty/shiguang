import { newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type CustomTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  title: string;
  doc: string;
  workspaceId: string | null;
  createdBy: string | null;
  marketPackId: string | null;
  canDelete?: boolean;
  createdAt: string;
};

const COLUMNS =
  "id, name, description, icon, title, doc, workspace_id, created_by, market_pack_id, created_at";

type Row = {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  title: string;
  doc: string;
  workspace_id: string | null;
  created_by: string | null;
  market_pack_id: string | null;
  created_at: string;
};

function asTemplate(row: Row): CustomTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    title: row.title,
    doc: row.doc,
    workspaceId: row.workspace_id ?? null,
    createdBy: row.created_by ?? null,
    marketPackId: row.market_pack_id ?? null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function listCustomTemplates(
  workspaceId: string | null,
): Promise<CustomTemplate[]> {
  const rows = workspaceId
    ? await getAsyncDbAdapter().all<Row>(
        `SELECT ${COLUMNS} FROM page_templates
          WHERE workspace_id IS NULL OR workspace_id = ?
          ORDER BY created_at DESC`,
        [workspaceId],
      )
    : await getAsyncDbAdapter().all<Row>(
        `SELECT ${COLUMNS} FROM page_templates
          WHERE workspace_id IS NULL
          ORDER BY created_at DESC`,
      );
  return rows.map(asTemplate);
}

export async function getCustomTemplate(
  id: string,
): Promise<CustomTemplate | null> {
  const row = await getAsyncDbAdapter().get<Row>(
    `SELECT ${COLUMNS} FROM page_templates WHERE id = ?`,
    [id],
  );
  return row ? asTemplate(row) : null;
}

export async function createCustomTemplate(input: {
  name: string;
  description?: string;
  icon?: string | null;
  title?: string;
  doc: string;
  workspaceId?: string | null;
  createdBy?: string | null;
  marketPackId?: string | null;
}): Promise<CustomTemplate> {
  const name = input.name.trim().slice(0, 40);
  if (!name) throw new Error("模板名称不能为空");
  if (input.doc.length > 2_000_000) throw new Error("模板内容过大");
  const id = newId();
  const createdAt = nowIso();
  const template: CustomTemplate = {
    id,
    name,
    description: (input.description ?? "").trim().slice(0, 120),
    icon: input.icon ?? null,
    title: (input.title ?? "").slice(0, 200),
    doc: input.doc,
    workspaceId: input.workspaceId ?? null,
    createdBy: input.createdBy ?? null,
    marketPackId: input.marketPackId ?? null,
    createdAt,
  };
  await getAsyncDbAdapter().run(
    `INSERT INTO page_templates (id, name, description, icon, title, doc, workspace_id, created_by, market_pack_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      template.id,
      template.name,
      template.description,
      template.icon,
      template.title,
      template.doc,
      template.workspaceId,
      template.createdBy,
      template.marketPackId,
      template.createdAt,
    ],
  );
  return template;
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM page_templates WHERE id = ?", [id]);
}
