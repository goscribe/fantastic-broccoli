import { api } from "./trpc-client";
import type { Folder, Material, MaterialType, Workspace } from "@/types";
import { isSubjectFamily } from "@/lib/subject-family";
import { rpc } from "./study-session";

/** Data layer for workspaces, folders, and materials (goscribe/server). */

interface TreeFolderRow {
  id: string;
  name: string;
  parentId: string | null;
  color: string | null;
}

interface MemberUserRow {
  id: string;
  name: string | null;
  email: string | null;
}

interface TreeWorkspaceRow {
  id: string;
  title: string;
  folderId: string | null;
  icon: string | null;
  color: string | null;
  coverUrl?: string | null;
  /** Not sent by a server older than the subject-family release. */
  subjectFamily?: string | null;
  /** The catalog course the subject follows (null: none). Not sent by an older server. */
  courseId?: string | null;
  updatedAt: Date | string;
  uploads: UploadRow[];
  owner?: MemberUserRow | null;
  members?: { user: MemberUserRow }[];
}

// Deterministic avatar colour so a given member always renders the same hue.
const MEMBER_COLORS = [
  "#6fd420",
  "#38bdf8",
  "#f59e0b",
  "#f472b6",
  "#a78bfa",
  "#f87171",
  "#2dd4bf",
  "#fb923c",
];

function memberColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return MEMBER_COLORS[Math.abs(hash) % MEMBER_COLORS.length];
}

function mapMembers(row: TreeWorkspaceRow): Workspace["members"] {
  const users: MemberUserRow[] = [];
  if (row.owner) users.push(row.owner);
  for (const m of row.members ?? []) {
    if (!users.some((u) => u.id === m.user.id)) users.push(m.user);
  }
  if (users.length === 0) return undefined;
  return users.map((u) => ({
    id: u.id,
    name: u.name ?? u.email ?? "Member",
    color: memberColor(u.id),
  }));
}

interface UploadRow {
  id: string;
  name: string;
  mimeType: string | null;
  createdAt: Date | string;
  analyzed?: boolean;
  analysisStatus?: Material["analysisStatus"];
  analysisError?: string | null;
}

function mimeToMaterialType(mimeType: string | null, name: string): MaterialType {
  const mt = mimeType ?? "";
  if (mt.includes("pdf") || name.toLowerCase().endsWith(".pdf")) return "pdf";
  if (mt.startsWith("audio/")) return "audio";
  if (mt.includes("presentation") || /\.(pptx?|key)$/i.test(name)) return "slides";
  return "note";
}

export function mapUploadToMaterial(
  upload: UploadRow,
  workspaceId: string,
): Material {
  return {
    id: upload.id,
    workspaceId,
    type: mimeToMaterialType(upload.mimeType, upload.name),
    title: upload.name,
    analyzed: upload.analyzed,
    analysisStatus: upload.analysisStatus,
    analysisError: upload.analysisError,
    updatedAt: new Date(upload.createdAt).toISOString(),
  };
}

function mapWorkspace(row: TreeWorkspaceRow): Workspace {
  return {
    id: row.id,
    title: row.title,
    icon: row.icon ?? "book",
    color: row.color ?? "green",
    coverUrl: row.coverUrl ?? undefined,
    subjectFamily: isSubjectFamily(row.subjectFamily) ? row.subjectFamily : undefined,
    courseId: row.courseId,
    folderId: row.folderId ?? undefined,
    sessions: [],
    materials: (row.uploads ?? []).map((u) => mapUploadToMaterial(u, row.id)),
    totalProgress: 0,
    createdAt: new Date(row.updatedAt).toISOString(),
    members: mapMembers(row),
  };
}

function buildFolderTree(
  folders: TreeFolderRow[],
  workspaces: Workspace[],
): { tree: Folder[]; rootWorkspaces: Workspace[] } {
  const byId = new Map<string, Folder>(
    folders.map((f) => [
      f.id,
      {
        id: f.id,
        name: f.name,
        color: f.color ?? "green",
        parentId: f.parentId ?? undefined,
        workspaces: [],
        folders: [],
      },
    ]),
  );

  const tree: Folder[] = [];
  for (const folder of byId.values()) {
    if (folder.parentId && byId.has(folder.parentId)) {
      byId.get(folder.parentId)!.folders!.push(folder);
    } else {
      tree.push(folder);
    }
  }

  const rootWorkspaces: Workspace[] = [];
  for (const ws of workspaces) {
    if (ws.folderId && byId.has(ws.folderId)) {
      byId.get(ws.folderId)!.workspaces.push(ws);
    } else {
      rootWorkspaces.push(ws);
    }
  }

  return { tree, rootWorkspaces };
}

export interface WorkspaceTree {
  folders: Folder[];
  rootWorkspaces: Workspace[];
}

export async function fetchWorkspaceTree(): Promise<WorkspaceTree> {
  const { folders, workspaces } = await api.workspace.getTree.query();
  const mapped = (workspaces as TreeWorkspaceRow[]).map(mapWorkspace);
  const { tree, rootWorkspaces } = buildFolderTree(
    folders as TreeFolderRow[],
    mapped,
  );
  return { folders: tree, rootWorkspaces };
}

export async function fetchSharedWorkspaces(): Promise<Workspace[]> {
  const { shared } = await api.workspace.getSharedWith.query({ id: "me" });
  return (shared as unknown as TreeWorkspaceRow[]).map((row) => ({
    ...mapWorkspace({ ...row, uploads: row.uploads ?? [] }),
    sharedBy: "Shared member",
  }));
}

/**
 * The language the subject's content is in (the server's resolveOutputLanguage:
 * its material, what was typed, the app setting). Null on a server without
 * `workspace.contentLanguage` or on any error: callers fall back to the UI locale.
 */
export async function fetchContentLanguage(workspaceId: string): Promise<string | null> {
  try {
    const r = await rpc<{ language: string; source: string } | null>("workspace.contentLanguage", "query", { workspaceId });
    return r?.language ?? null;
  } catch {
    return null;
  }
}

export async function fetchWorkspace(id: string): Promise<Workspace | undefined> {
  const row = await api.workspace.get.query({ id });
  if (!row) return undefined;
  return mapWorkspace(row as unknown as TreeWorkspaceRow);
}

export async function createFolder(
  name: string,
  parentId?: string,
  color?: string,
): Promise<void> {
  await api.workspace.createFolder.mutate({ name, parentId, color });
}

export async function createWorkspace(
  name: string,
  parentId?: string,
  options?: { description?: string; icon?: string },
): Promise<string | undefined> {
  // `icon` is newer than the published @goscribe/server input types.
  const ws = await api.workspace.create.mutate({
    name,
    parentId,
    description: options?.description,
    icon: options?.icon,
  } as Parameters<typeof api.workspace.create.mutate>[0]);
  return (ws as { id: string }).id;
}

export async function updateWorkspace(
  id: string,
  updates: { name?: string; description?: string; icon?: string },
): Promise<void> {
  await api.workspace.update.mutate({ id, ...updates });
}

export async function deleteWorkspace(id: string): Promise<void> {
  await api.workspace.delete.mutate({ id });
}

export async function updateFolder(
  id: string,
  updates: { name?: string; color?: string | null },
): Promise<void> {
  await api.workspace.updateFolder.mutate({ id, ...updates });
}

export async function deleteFolder(id: string): Promise<void> {
  await api.workspace.deleteFolder.mutate({ id });
}

export async function inviteMember(
  workspaceId: string,
  email: string,
  role: "admin" | "member" = "member",
): Promise<void> {
  await api.workspace.members.inviteMember.mutate({ workspaceId, email, role });
}

export interface WorkspaceMemberRecord {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  joinedAt: string;
}

export interface WorkspaceInvitationRecord {
  id: string;
  email: string;
  role: "admin" | "member" | string;
  expiresAt: string;
  createdAt: string;
  invitedByName: string | null;
}

export async function fetchWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMemberRecord[]> {
  const members = await api.workspace.members.getMembers.query({ workspaceId });
  return members.map((member) => ({
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    joinedAt: new Date(member.joinedAt).toISOString(),
  }));
}

export async function fetchCurrentWorkspaceRole(
  workspaceId: string,
): Promise<"owner" | "admin" | "member"> {
  return api.workspace.members.getCurrentUserRole.query({ workspaceId });
}

export async function fetchPendingInvitations(
  workspaceId: string,
): Promise<WorkspaceInvitationRecord[]> {
  const invites = await api.workspace.members.getPendingInvitations.query({
    workspaceId,
  });
  return invites.map((invite) => ({
    id: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: new Date(invite.expiresAt).toISOString(),
    createdAt: new Date(invite.createdAt).toISOString(),
    invitedByName: invite.invitedByName,
  }));
}

export async function changeWorkspaceMemberRole(
  workspaceId: string,
  memberId: string,
  role: "admin" | "member",
): Promise<void> {
  await api.workspace.members.changeMemberRole.mutate({
    workspaceId,
    memberId,
    role,
  });
}

export async function removeWorkspaceMember(
  workspaceId: string,
  memberId: string,
): Promise<void> {
  await api.workspace.members.removeMember.mutate({ workspaceId, memberId });
}
