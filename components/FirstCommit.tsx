"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight, Bookmark, Check, ChevronDown, Code2, ExternalLink, Filter,
  Github, Globe2, Loader2, Moon, Search, Settings2, ShieldCheck, SlidersHorizontal,
  Sparkles, Star, Sun, Terminal, X, Zap
} from "lucide-react";
import {
  fetchIssues, fetchProfileMatch, fetchRepo, hasPersonalToken, normalizeRepoScope,
  relativeTime, setPersonalToken, type GitHubIssue, type RepoSummary, type UserMatch, GitHubError
} from "@/lib/github";

const LANGUAGES = ["All Languages", "Python", "JavaScript", "TypeScript", "C++", "Rust", "Go", "Java", "C#", "HTML/CSS", "Ruby"];
const LABELS = ["good first issue", "help wanted", "beginner-friendly", "easy", "first-timers-only"];
const POPULAR_REPOS = [
  { label: "Kubernetes", value: "kubernetes/kubernetes" },
  { label: "OpenVINO", value: "openvinotoolkit/openvino" },
  { label: "scikit-learn", value: "scikit-learn/scikit-learn" },
  { label: "LangChain", value: "langchain-ai/langchain" },
  { label: "VS Code", value: "microsoft/vscode" },
  { label: "Next.js", value: "vercel/next.js" },
  { label: "CPython", value: "python/cpython" },
  { label: "Deno", value: "denoland/deno" },
];

function classNames(...values: (string | false | undefined)[]) { return values.filter(Boolean).join(" "); }
function languageColor(language: string | null) {
  const colors: Record<string, string> = { Python: "#3572A5", JavaScript: "#f1e05a", TypeScript: "#3178c6", Rust: "#dea584", Go: "#00ADD8", "C++": "#f34b7d", Java: "#b07219", Ruby: "#701516", HTML: "#e34c26", CSS: "#563d7c" };
  return colors[language || ""] || "#8b9cff";
}
function SkeletonCard() {
  return <div className="animate-pulse rounded-2xl border border-line bg-panel p-5">
    <div className="mb-4 h-3 w-1/3 rounded bg-slate-700/70" />
    <div className="mb-2 h-5 w-4/5 rounded bg-slate-700/70" />
    <div className="mb-6 h-4 w-2/3 rounded bg-slate-700/50" />
    <div className="mb-5 flex gap-2"><div className="h-6 w-20 rounded-full bg-slate-700/50"/><div className="h-6 w-16 rounded-full bg-slate-700/50"/></div>
    <div className="h-9 rounded-lg bg-slate-700/50" />
  </div>;
}

export default function FirstCommit() {
  const [issues, setIssues] = useState<GitHubIssue[]>([]);
  const [repos, setRepos] = useState<Record<string, RepoSummary | null>>({});
  const [language, setLanguage] = useState("All Languages");
  const [selectedLabels, setSelectedLabels] = useState<string[]>(["good first issue"]);
  const [updatedDays, setUpdatedDays] = useState(30);
  const [fewComments, setFewComments] = useState(true);
  const [repoInput, setRepoInput] = useState("");
  const [repoScope, setRepoScope] = useState("");
  const [username, setUsername] = useState("");
  const [match, setMatch] = useState<UserMatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<{ message: string; resetAt?: number } | null>(null);
  const [resetCountdown, setResetCountdown] = useState("");
  const [tokenModal, setTokenModal] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenEnabled, setTokenEnabled] = useState(false);
  const [dark, setDark] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [languageMenu, setLanguageMenu] = useState(false);
  const [languageSearch, setLanguageSearch] = useState("");
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [saved, setSaved] = useState<number[]>([]);

  useEffect(() => {
    setTokenEnabled(hasPersonalToken());
    try { setDark(localStorage.getItem("firstcommit:theme") !== "light"); } catch {}
    try { setSaved(JSON.parse(localStorage.getItem("firstcommit:saved") || "[]")); } catch {}
  }, []);
  useEffect(() => {
    if (!error?.resetAt) { setResetCountdown(""); return; }
    const update = () => {
      const left = Math.max(0, Math.ceil((error.resetAt! - Date.now()) / 1000));
      setResetCountdown(`${Math.floor(left / 60)}m ${left % 60}s`);
    };
    update(); const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [error]);
  useEffect(() => {
    try { localStorage.setItem("firstcommit:theme", dark ? "dark" : "light"); } catch {}
    document.documentElement.classList.toggle("light", !dark);
  }, [dark]);

  const loadIssues = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const result = await fetchIssues({ language, labels: selectedLabels, updatedDays, maxComments: fewComments, repoScope });
      setIssues(result);
      const uniqueUrls = [...new Set(result.map(i => i.repository_url))].filter(url => !(url in repos));
      const fetched = await Promise.all(uniqueUrls.slice(0, 30).map(async url => [url, await fetchRepo(url)] as const));
      setRepos(old => ({ ...old, ...Object.fromEntries(fetched) }));
    } catch (e) {
      const err = e instanceof GitHubError ? e : new GitHubError("Could not reach GitHub. Check your connection and try again.", 0);
      setError({ message: err.status === 403 || err.status === 429 ? "GitHub API rate limit reached. Add your personal token or wait for the limit to reset." : err.message, resetAt: err.resetAt });
    } finally { setLoading(false); }
  }, [language, selectedLabels, updatedDays, fewComments, repoScope, repos]);

  useEffect(() => { void loadIssues(); }, [language, selectedLabels, updatedDays, fewComments, repoScope]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyRepoScope = (nextValue?: string) => {
    const value = (nextValue ?? repoInput).trim();
    setRepoInput(value);
    setRepoScope(value);
  };
  const clearRepoScope = () => {
    setRepoInput("");
    setRepoScope("");
  };

  const runMatch = async () => {
    if (!username.trim()) return;
    setMatching(true); setError(null);
    try {
      const result = await fetchProfileMatch(username.trim());
      setMatch(result);
      if (result.languages[0] && language === "All Languages") setLanguage(result.languages[0].name);
    } catch (e) {
      const err = e instanceof GitHubError ? e : new GitHubError("Unable to match this GitHub account.", 0);
      setError({ message: err.message, resetAt: err.resetAt });
    } finally { setMatching(false); }
  };
  const clearMatch = () => { setMatch(null); setUsername(""); setLanguage("All Languages"); };
  const toggleLabel = (label: string) => setSelectedLabels(old => old.includes(label) ? old.filter(x => x !== label) : [...old, label]);
  const toggleSaved = (id: number) => setSaved(old => {
    const next = old.includes(id) ? old.filter(x => x !== id) : [...old, id];
    try { localStorage.setItem("firstcommit:saved", JSON.stringify(next)); } catch {}
    return next;
  });

  const scoredIssues = useMemo(() => {
    const languageNames = match?.languages.slice(0, 3).map(x => x.name) || [];
    const interest = new Set(match?.topics || []);
    const starred = new Set(match?.starredRepos || []);
    return issues.map(issue => {
      const repo = repos[issue.repository_url];
      const repoTopics = repo?.topics || [];
      const languageHit = !!repo?.language && languageNames.includes(repo.language);
      const topicHits = repoTopics.filter(t => interest.has(t));
      const repoHit = starred.has(repo?.full_name || "");
      const score = Math.min(99, (languageHit ? 45 : 0) + (topicHits.length ? Math.min(35, topicHits.length * 12) : 0) + (repoHit ? 25 : 0));
      const reasons = [languageHit ? repo?.language : "", topicHits.slice(0, 2).join(", "), repoHit ? "a repository you starred" : ""].filter(Boolean);
      return { ...issue, repository: repo || undefined, score, bestMatch: score >= 45, matchReason: reasons.length ? `Matches ${reasons.join(" · ")}` : "" };
    }).sort((a, b) => (b.score || 0) - (a.score || 0) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }, [issues, repos, match]);

  const visibleIssues = scoredIssues.filter(issue => {
    const q = searchText.toLowerCase().trim();
    return !q || issue.title.toLowerCase().includes(q) || issue.repository?.full_name.toLowerCase().includes(q) || issue.labels.some(l => l.name.toLowerCase().includes(q));
  });
  const normalizedScope = normalizeRepoScope(repoScope);
  const activeFilters = selectedLabels.length + (language !== "All Languages" ? 1 : 0) + (updatedDays !== 30 ? 1 : 0) + (fewComments ? 1 : 0) + (normalizedScope ? 1 : 0);

  return <main className={classNames("min-h-screen transition-colors", dark ? "bg-ink text-slate-100" : "bg-[#f5f7fc] text-slate-900")}>
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -top-48 left-[15%] h-[28rem] w-[28rem] rounded-full bg-indigo-500/10 blur-[110px]" />
      <div className="absolute right-[-8rem] top-[30rem] h-[24rem] w-[24rem] rounded-full bg-emerald-400/5 blur-[100px]" />
    </div>
    <header className={classNames("sticky top-0 z-30 border-b backdrop-blur-xl", dark ? "border-white/10 bg-[#0b1020]/85" : "border-slate-200 bg-white/85")}>
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 lg:px-8">
        <a href="#" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 shadow-glow"><Terminal size={19} className="text-white"/></div>
          <div><div className="text-[17px] font-bold tracking-tight">FirstCommit<span className="text-accent">.</span></div><div className={classNames("text-[10px] tracking-[.16em]", dark ? "text-slate-500" : "text-slate-400")}>OPEN SOURCE STARTS HERE</div></div>
        </a>
        <div className="flex items-center gap-2">
          <span className={classNames("hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs sm:flex", dark ? "border-white/10 bg-white/[.03] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500")}><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> Live GitHub data</span>
          <button onClick={() => setDark(!dark)} aria-label="Toggle theme" className={classNames("rounded-xl border p-2.5 transition hover:scale-105", dark ? "border-white/10 bg-white/[.04] text-slate-300" : "border-slate-200 bg-white text-slate-600")}>{dark ? <Sun size={17}/> : <Moon size={17}/>}</button>
          <button onClick={() => setTokenModal(true)} className={classNames("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition", dark ? "border-white/10 bg-white/[.04] text-slate-300 hover:bg-white/[.08]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}><Settings2 size={15}/><span className="hidden sm:inline">API settings</span></button>
        </div>
      </div>
    </header>

    <section className="relative mx-auto max-w-[1440px] px-5 pb-8 pt-12 lg:px-8 lg:pt-16">
      <div className="max-w-3xl">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/[.08] px-3 py-1.5 text-xs font-medium text-indigo-300"><Sparkles size={13}/> Your next open-source contribution starts here</div>
        <h1 className="text-4xl font-bold leading-[1.08] tracking-[-.045em] sm:text-5xl lg:text-[58px]">Find an issue.<br/><span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-emerald-200 bg-clip-text text-transparent">Make your first commit.</span></h1>
        <p className={classNames("mt-5 max-w-2xl text-base leading-7 sm:text-lg", dark ? "text-slate-400" : "text-slate-600")}>A live feed of fresh, unclaimed beginner-friendly issues from open-source projects. Find a good first step, then ship something real.</p>
        <div className="mt-7 flex flex-wrap gap-5 text-xs">
          <span className="flex items-center gap-2 text-slate-400"><ShieldCheck size={15} className="text-emerald-400"/> Open issues only</span>
          <span className="flex items-center gap-2 text-slate-400"><Zap size={15} className="text-amber-300"/> Recently active projects</span>
          <span className="flex items-center gap-2 text-slate-400"><Github size={15}/> Direct from GitHub</span>
        </div>
      </div>
      <div className="absolute right-10 top-20 hidden h-48 w-48 items-center justify-center rounded-full border border-indigo-300/10 lg:flex">
        <div className="absolute inset-5 rounded-full border border-dashed border-indigo-300/20"/>
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-indigo-300/20 bg-indigo-400/10 shadow-glow"><Code2 size={34} className="text-indigo-300"/></div>
        <div className="absolute -right-2 top-7 rounded-xl border border-white/10 bg-panel p-2.5 text-emerald-300"><Check size={17}/></div>
        <div className="absolute -bottom-1 left-0 rounded-xl border border-white/10 bg-panel p-2.5 text-indigo-300"><Github size={17}/></div>
      </div>
    </section>

    <section className="relative z-10 mx-auto max-w-[1440px] px-5 lg:px-8">
      <div className={classNames("rounded-2xl border p-4 shadow-glow sm:p-5", dark ? "border-white/10 bg-[#111a2d]/95" : "border-slate-200 bg-white shadow-lg shadow-slate-200/60")}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal size={16} className="text-accent"/> Discover issues</div>
          <div className={classNames("text-xs", dark ? "text-slate-500" : "text-slate-400")}>{activeFilters} active filters</div>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(260px,1.4fr)_minmax(190px,.8fr)_minmax(170px,.7fr)_auto]">
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Match my GitHub profile</label>
            <div className={classNames("flex h-11 items-center gap-2 rounded-xl border px-3", dark ? "border-white/10 bg-black/20" : "border-slate-200 bg-slate-50")}>
              <Github size={16} className="shrink-0 text-slate-500"/>
              <input value={username} onChange={e => setUsername(e.target.value)} onKeyDown={e => e.key === "Enter" && void runMatch()} placeholder="Enter GitHub username" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500"/>
              {match && <button onClick={clearMatch} title="Clear profile match" className="text-slate-500 hover:text-white"><X size={15}/></button>}
              <button onClick={() => void runMatch()} disabled={matching || !username.trim()} className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50">{matching ? <Loader2 size={13} className="animate-spin"/> : <Sparkles size={13}/>} Match me</button>
            </div>
          </div>
          <div className="relative">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Programming language</label>
            <button onClick={() => setLanguageMenu(!languageMenu)} className={classNames("flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm", dark ? "border-white/10 bg-black/20" : "border-slate-200 bg-slate-50")}><span>{language}</span><ChevronDown size={15} className="text-slate-500"/></button>
            {languageMenu && <div className={classNames("absolute left-0 right-0 top-[68px] z-40 rounded-xl border p-2 shadow-2xl", dark ? "border-white/10 bg-[#172239]" : "border-slate-200 bg-white")}>
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-white/10 px-2"><Search size={13} className="text-slate-500"/><input autoFocus value={languageSearch} onChange={e => setLanguageSearch(e.target.value)} placeholder="Search languages..." className="h-8 w-full bg-transparent text-xs outline-none"/></div>
              <div className="max-h-56 overflow-y-auto">{LANGUAGES.filter(l => l.toLowerCase().includes(languageSearch.toLowerCase())).map(l => <button key={l} onClick={() => {setLanguage(l);setLanguageMenu(false);setLanguageSearch("");}} className={classNames("block w-full rounded-lg px-2.5 py-2 text-left text-xs hover:bg-indigo-500/15", language === l ? "text-indigo-300" : "")}>{l}</button>)}</div>
            </div>}
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Updated within</label>
            <select value={updatedDays} onChange={e => setUpdatedDays(Number(e.target.value))} className={classNames("h-11 w-full rounded-xl border px-3 text-sm outline-none", dark ? "border-white/10 bg-[#0d1526]" : "border-slate-200 bg-slate-50")}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
          </div>
          <div className="flex items-end">
            <button onClick={() => void loadIssues()} disabled={loading} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-5 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"><Filter size={15}/>{loading ? "Refreshing" : "Refresh feed"}</button>
          </div>
        </div>

        <div className="mt-4 border-t border-white/[.07] pt-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex-1">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Browse by repository or org</label>
              <div className={classNames("flex h-10 items-center gap-2 rounded-xl border px-3", dark ? "border-white/10 bg-black/20" : "border-slate-200 bg-slate-50")}>
                <Search size={14} className="shrink-0 text-slate-500"/>
                <input
                  value={repoInput}
                  onChange={e => setRepoInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && applyRepoScope()}
                  placeholder="owner/repo or org (e.g. kubernetes/kubernetes or openvinotoolkit)"
                  className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-slate-500"
                />
                {(repoInput || repoScope) && (
                  <button onClick={clearRepoScope} title="Clear repository filter" className="text-slate-500 hover:text-white"><X size={14}/></button>
                )}
                <button onClick={() => applyRepoScope()} className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-indigo-500 hover:text-white">Apply</button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 lg:max-w-[56%] lg:pt-5">
              {POPULAR_REPOS.map(preset => {
                const active = repoScope.trim().toLowerCase() === preset.value.toLowerCase();
                return (
                  <button
                    key={preset.value}
                    onClick={() => applyRepoScope(active ? "" : preset.value)}
                    className={classNames(
                      "rounded-full border px-2.5 py-1 text-[11px] transition",
                      active
                        ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                        : dark
                          ? "border-white/10 bg-white/[.02] text-slate-400 hover:border-white/25 hover:text-slate-200"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
          {normalizedScope.startsWith("repo:") && language !== "All Languages" && (
            <p className="mt-2 text-[11px] text-slate-500">Language filter is automatically skipped while browsing a single repository.</p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Issue labels</span>
          {(showAllLabels ? LABELS : LABELS.slice(0, 3)).map(label => <button key={label} onClick={() => toggleLabel(label)} className={classNames("rounded-full border px-3 py-1.5 text-xs transition", selectedLabels.includes(label) ? "border-indigo-400/40 bg-indigo-400/15 text-indigo-200" : dark ? "border-white/10 bg-white/[.02] text-slate-400 hover:border-white/20" : "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300")}>{selectedLabels.includes(label) && <span className="mr-1">✓</span>}{label}</button>)}
          <button onClick={() => setShowAllLabels(!showAllLabels)} className="text-xs text-indigo-300 hover:text-indigo-200">{showAllLabels ? "Show less" : "+ more labels"}</button>
          <span className="mx-1 hidden h-4 w-px bg-white/10 sm:block"/>
          <button onClick={() => setFewComments(!fewComments)} className={classNames("rounded-full border px-3 py-1.5 text-xs transition", fewComments ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/10 text-slate-400")}>{fewComments ? "✓ " : ""}Under 5 comments</button>
        </div>
      </div>
    </section>

    {match && <section className="relative mx-auto mt-5 max-w-[1440px] px-5 lg:px-8">
      <div className={classNames("flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between", dark ? "border-indigo-400/20 bg-indigo-400/[.06]" : "border-indigo-200 bg-indigo-50")}>
        <div className="flex min-w-0 items-center gap-3">
          <img src={match.profile.avatar_url} alt="" className="h-11 w-11 rounded-full border border-white/10"/>
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{match.profile.name || match.profile.login}<span className="text-xs font-normal text-indigo-300">@{match.profile.login}</span><span className="rounded-full bg-indigo-400/15 px-2 py-0.5 text-[10px] text-indigo-300">Profile matched</span></div><div className="mt-1 text-xs text-slate-400">{match.profile.public_repos} public repositories analyzed · issues ranked by overlap</div></div>
        </div>
        <div className="flex flex-wrap gap-2">{match.languages.map(l => <span key={l.name} className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-1.5 text-xs"><b>{l.name}</b><span className="ml-1.5 text-slate-400">{l.percent}%</span></span>)}</div>
      </div>
    </section>}

    <section className="relative mx-auto max-w-[1440px] px-5 pb-20 pt-8 lg:px-8">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><div className="flex items-center gap-2"><h2 className="text-xl font-bold tracking-tight">Fresh opportunities</h2><span className="rounded-full border border-white/10 bg-white/[.04] px-2 py-0.5 text-[11px] text-slate-400">{visibleIssues.length}</span></div><p className="mt-1 text-xs text-slate-500">{normalizedScope ? `Scoped to ${normalizedScope} · ` : ""}Open · unassigned · recently updated</p></div>
        <div className={classNames("flex h-10 items-center gap-2 rounded-xl border px-3 sm:w-64", dark ? "border-white/10 bg-white/[.03]" : "border-slate-200 bg-white")}><Search size={15} className="text-slate-500"/><input value={searchText} onChange={e => setSearchText(e.target.value)} placeholder="Search issues or repos..." className="w-full bg-transparent text-xs outline-none placeholder:text-slate-500"/></div>
      </div>

      {error && <div className="mb-5 flex flex-col gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[.08] p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-sm font-semibold text-rose-300">GitHub request needs attention</div><div className="mt-1 text-xs text-rose-200/80">{error.message}{resetCountdown ? ` Resets in ${resetCountdown}.` : ""}</div></div><button onClick={() => setTokenModal(true)} className="shrink-0 rounded-lg border border-rose-300/20 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-300/10">Configure token</button></div>}

      {loading && issues.length === 0 ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({length: 6}).map((_,i)=><SkeletonCard key={i}/>)}</div> :
      visibleIssues.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleIssues.map(issue => <article key={issue.id} className={classNames("group flex min-h-[260px] flex-col rounded-2xl border p-5 transition duration-200 hover:-translate-y-1 hover:shadow-glow", dark ? "border-white/[.09] bg-[#111a2d]/90 hover:border-indigo-300/30" : "border-slate-200 bg-white shadow-sm hover:border-indigo-300")}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <a href={issue.repository?.html_url || `https://github.com/${issue.repository_url.split("/repos/")[1]}`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-slate-400 hover:text-indigo-300"><Github size={13} className="shrink-0"/><span className="truncate">{issue.repository?.full_name || issue.repository_url.split("/repos/")[1]}</span><ExternalLink size={11} className="shrink-0 opacity-50"/></a>
            <button onClick={() => toggleSaved(issue.id)} title={saved.includes(issue.id) ? "Remove saved issue" : "Save issue"} className={classNames("rounded-lg p-1.5 transition", saved.includes(issue.id) ? "text-amber-300" : "text-slate-500 hover:bg-white/5 hover:text-slate-200")}><Bookmark size={15} fill={saved.includes(issue.id) ? "currentColor" : "none"}/></button>
          </div>
          <a href={issue.html_url} target="_blank" rel="noreferrer" className="line-clamp-2 text-[16px] font-semibold leading-6 tracking-tight transition group-hover:text-indigo-200">{issue.title}</a>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {issue.repository?.language && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{backgroundColor: languageColor(issue.repository.language)}}/>{issue.repository.language}</span>}
            <span className="flex items-center gap-1"><Star size={11}/>{(issue.repository?.stargazers_count || 0).toLocaleString()}</span>
            <span>{issue.comments} comments</span><span>Updated {relativeTime(issue.updated_at)}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">{issue.labels.slice(0,4).map(label=><span key={label.name} className="rounded-md border px-2 py-1 text-[10px] font-medium" style={{color:`#${label.color || "9aa4b2"}`,borderColor:`#${label.color || "9aa4b2"}55`,backgroundColor:`#${label.color || "9aa4b2"}14`}}>{label.name}</span>)}</div>
          {match && issue.bestMatch && <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/[.07] px-2.5 py-2 text-[10px] leading-4 text-emerald-300"><Sparkles size={12} className="mt-0.5 shrink-0"/><span><b>Best match · {issue.score}%</b><br/>{issue.matchReason}</span></div>}
          <div className="mt-auto pt-5"><a href={issue.html_url} target="_blank" rel="noreferrer" className="flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-500/15 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500 hover:text-white">Claim / Open on GitHub <ArrowUpRight size={14}/></a></div>
        </article>)}
      </div> : <div className={classNames("rounded-2xl border border-dashed px-6 py-16 text-center", dark ? "border-white/10 bg-white/[.02]" : "border-slate-200 bg-white")}>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-400/10 text-indigo-300"><Search size={22}/></div><h3 className="mt-4 text-base font-semibold">No issues found for these filters</h3><p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Try widening the update window, enabling more beginner labels, or choosing All Languages. GitHub search results change as maintainers update issues.</p><button onClick={() => {setLanguage("All Languages");setUpdatedDays(90);setSelectedLabels(LABELS.slice(0,2));setFewComments(false);clearRepoScope();}} className="mt-5 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400">Broaden my search</button>
      </div>}
      <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/[.07] pt-5 text-[11px] text-slate-500 sm:flex-row"><span>Results are live GitHub Search API data. Always read contribution guidelines before opening a PR.</span><span className="flex items-center gap-1.5"><Globe2 size={12}/> No account required · Free to use</span></div>
    </section>

    {tokenModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={e => e.target === e.currentTarget && setTokenModal(false)}>
      <div className={classNames("w-full max-w-md rounded-2xl border p-5 shadow-2xl", dark ? "border-white/10 bg-[#151f34]" : "border-slate-200 bg-white")}>
        <div className="flex items-start justify-between"><div><div className="flex items-center gap-2 text-base font-semibold"><ShieldCheck size={18} className="text-emerald-300"/> GitHub API token</div><p className="mt-1 text-xs leading-5 text-slate-500">Optional. A personal token raises your API quota. It stays in this browser and is sent directly to api.github.com.</p></div><button onClick={() => setTokenModal(false)} className="rounded-lg p-1 text-slate-500 hover:bg-white/5"><X size={17}/></button></div>
        <label className="mb-2 mt-5 block text-xs font-semibold text-slate-400">Fine-grained or classic personal access token</label>
        <input type="password" value={tokenInput} onChange={e => setTokenInput(e.target.value)} placeholder={tokenEnabled ? "Token saved — enter a new one to replace" : "github_pat_…"} className={classNames("h-11 w-full rounded-xl border px-3 text-sm outline-none focus:border-indigo-400", dark ? "border-white/10 bg-black/20" : "border-slate-200 bg-slate-50")}/>
        <div className="mt-3 rounded-xl bg-amber-300/[.07] p-3 text-[11px] leading-5 text-amber-200/80">Security: create a token with no repository permissions (public data only). Never paste a token into a public/shared computer. Removing it here deletes the browser copy.</div>
        <div className="mt-5 flex gap-2"><button onClick={() => {setPersonalToken(tokenInput);setTokenInput("");setTokenEnabled(!!tokenInput.trim());setTokenModal(false);void loadIssues();}} disabled={!tokenInput.trim()} className="flex-1 rounded-xl bg-indigo-500 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-40">Save token locally</button><button onClick={() => {setPersonalToken("");setTokenInput("");setTokenEnabled(false);setTokenModal(false);}} className="rounded-xl border border-white/10 px-3 py-2.5 text-xs text-slate-400 hover:bg-white/5">Remove token</button></div>
        <p className="mt-3 text-center text-[10px] text-slate-500">{tokenEnabled ? "A token is currently saved in this browser." : "No token saved."} Token is never stored by FirstCommit's server.</p>
      </div>
    </div>}
  </main>;
}