export type GitHubLabel = { name: string; color: string; description?: string | null };
export type GitHubIssue = {
  id: number; number: number; title: string; html_url: string; body: string | null;
  comments: number; created_at: string; updated_at: string; labels: GitHubLabel[];
  repository_url: string; user: { login: string; avatar_url: string };
  assignees: { login: string }[];
  pull_request?: unknown;
  repository?: RepoSummary;
  score?: number; matchReason?: string; bestMatch?: boolean;
};
export type RepoSummary = {
  full_name: string; html_url: string; stargazers_count: number;
  language: string | null; description: string | null; topics?: string[];
};
export type GitHubProfile = { login: string; name: string | null; avatar_url: string; html_url: string; bio: string | null; public_repos: number };
export type UserMatch = {
  profile: GitHubProfile; languages: { name: string; count: number; percent: number }[];
  topics: string[]; starredRepos: string[];
};

const API = "https://api.github.com";
const CACHE_TTL = 12 * 60 * 1000;
const memoryCache = new Map<string, { at: number; data: unknown }>();
const CACHE_PREFIX = "firstcommit:v1:";

export class GitHubError extends Error {
  status: number;
  resetAt?: number;
  constructor(message: string, status: number, resetAt?: number) {
    super(message); this.name = "GitHubError"; this.status = status; this.resetAt = resetAt;
  }
}

function tokenFromStorage(): string {
  if (typeof window === "undefined") return "";
  try { return localStorage.getItem("firstcommit:github-token") || ""; } catch { return ""; }
}
function readCache<T>(key: string): T | null {
  const now = Date.now();
  const memory = memoryCache.get(key);
  if (memory && now - memory.at < CACHE_TTL) return memory.data as T;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw) as { at: number; data: T };
        if (now - parsed.at < CACHE_TTL) { memoryCache.set(key, parsed); return parsed.data; }
        localStorage.removeItem(CACHE_PREFIX + key);
      }
    } catch { /* storage can be disabled or full */ }
  }
  return null;
}
function writeCache<T>(key: string, data: T) {
  const entry = { at: Date.now(), data };
  memoryCache.set(key, entry);
  if (typeof window !== "undefined") {
    try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry)); } catch { /* quota is best effort */ }
  }
}
export function clearAppCache() {
  memoryCache.clear();
  if (typeof window !== "undefined") {
    try { Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREFIX)).forEach(k => localStorage.removeItem(k)); } catch {}
  }
}
export function setPersonalToken(token: string) {
  if (typeof window !== "undefined") {
    if (token.trim()) localStorage.setItem("firstcommit:github-token", token.trim());
    else localStorage.removeItem("firstcommit:github-token");
  }
}
export function hasPersonalToken() { return !!tokenFromStorage(); }

async function github<T>(path: string, cacheKey = path, useCache = true): Promise<T> {
  if (useCache) {
    const cached = readCache<T>(cacheKey);
    if (cached) return cached;
  }
  const token = tokenFromStorage();
  const response = await fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
  if (!response.ok) {
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    let message = `GitHub API returned ${response.status}.`;
    try { const body = await response.json(); if (body.message) message = body.message; } catch {}
    if (response.status === 403 || response.status === 429) {
      throw new GitHubError(message, response.status, Number.isFinite(reset) && reset > 0 ? reset * 1000 : undefined);
    }
    throw new GitHubError(message, response.status);
  }
  const data = await response.json() as T;
  if (useCache) writeCache(cacheKey, data);
  return data;
}

export function daysAgo(days: number) {
  const d = new Date(); d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
export function relativeTime(date: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const units: [number, string][] = [[86400, "d"], [3600, "h"], [60, "m"]];
  for (const [size, label] of units) if (seconds >= size) return `${Math.floor(seconds / size)}${label} ago`;
  return "just now";
}
export function repoName(repositoryUrl: string) { return repositoryUrl.replace("https://api.github.com/repos/", ""); }

export function normalizeRepoScope(input?: string): string {
  const cleaned = (input || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\/(issues|pulls|tree|blob).*$/i, "")
    .replace(/\/+$/, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("org:")) return cleaned;
  if (cleaned.startsWith("repo:")) return cleaned;
  if (cleaned.includes("/")) {
    const [owner, repo] = cleaned.split("/");
    return owner && repo ? `repo:${owner}/${repo}` : "";
  }
  return `org:${cleaned}`;
}

export async function fetchIssues(options: {
  language: string;
  labels: string[];
  updatedDays: number;
  maxComments: boolean;
  repoScope?: string;
}): Promise<GitHubIssue[]> {
  const scopeQuery = normalizeRepoScope(options.repoScope);
  const isSingleRepo = scopeQuery.startsWith("repo:");

  // When browsing a specific repo, only filter by label if the user explicitly selected one.
  const labelQuery = options.labels.length
    ? ` label:${options.labels.map(l => `"${l}"`).join(",")}`
    : isSingleRepo
      ? ""
      : ` label:"good first issue"`;

  // Skip language and date cutoff when scoped to a single repo so results aren't wiped out.
  const languageQuery = isSingleRepo
    ? ""
    : options.language === "HTML/CSS"
      ? ` language:HTML`
      : options.language !== "All Languages" ? ` language:"${options.language}"` : "";

  const dateQuery = isSingleRepo ? "" : ` updated:>=${daysAgo(options.updatedDays)}`;
  const commentsQuery = options.maxComments ? " comments:<5" : "";
  const repoPart = scopeQuery ? ` ${scopeQuery}` : "";

  const query = `is:issue is:open no:assignee${dateQuery}${repoPart}${commentsQuery}${labelQuery}${languageQuery}`;
  const cacheKey = `issues:${query}`;
  const data = await github<{ items: GitHubIssue[] }>(`/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=50`, cacheKey);
  return data.items.filter(item => !item.pull_request && item.assignees.length === 0);
}

export async function fetchRepo(url: string): Promise<RepoSummary | null> {
  try { return await github<RepoSummary>(url.replace(API, ""), `repo:${url}`); }
  catch { return null; }
}
export async function fetchProfileMatch(username: string): Promise<UserMatch> {
  const profile = await github<GitHubProfile>(`/users/${encodeURIComponent(username)}`, `profile:${username}`);
  const [repos, starred] = await Promise.all([
    github<any[]>(`/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=30`, `repos:${username}`),
    github<any[]>(`/users/${encodeURIComponent(username)}/starred?per_page=30`, `starred:${username}`)
  ]);
  const counts = new Map<string, number>();
  for (const repo of repos) if (repo.language) counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
  const languages = [...counts.entries()].map(([name, count]) => ({ name, count, percent: Math.round(count / total * 100) }))
    .sort((a, b) => b.count - a.count).slice(0, 5);
  const topics = new Set<string>();
  for (const repo of [...repos, ...starred]) for (const topic of (repo.topics || [])) topics.add(String(topic).toLowerCase());
  return {
    profile, languages, topics: [...topics].slice(0, 30),
    starredRepos: starred.map(r => r.full_name).filter(Boolean).slice(0, 30)
  };
}
