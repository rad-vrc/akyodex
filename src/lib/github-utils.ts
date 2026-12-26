/**
 * GitHub API Utilities
 *
 * Centralized GitHub API operations for CSV file operations.
 * These functions centralize GitHub API logic to follow DRY principles.
 */

import { createHash } from 'node:crypto';

export interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

interface GitHubFileResponse {
  content: string;
  sha: string;
}

export interface GitHubCommitResponse {
  commit: {
    html_url: string;
  };
}

/**
 * Get GitHub configuration from environment variables
 * @throws Error if required environment variables are not set
 */
function getGitHubConfig(): GitHubConfig {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_REPO_OWNER;
  const repo = process.env.GITHUB_REPO_NAME;
  const branch = process.env.GITHUB_BRANCH || 'main';

  if (!token || !owner || !repo) {
    throw new Error(
      'GitHub credentials not configured (GITHUB_TOKEN, GITHUB_REPO_OWNER, GITHUB_REPO_NAME)'
    );
  }

  return { token, owner, repo, branch };
}

/**
 * Fetch file content from GitHub repository
 *
 * Reads the raw media type: the default JSON one returns an empty `content` for files over
 * 1 MB, which the Japanese CSV will outgrow. The raw body carries no SHA, so the blob SHA is
 * computed the way git does.
 * https://docs.github.com/en/rest/repos/contents#get-repository-content
 *
 * @param filePath - Path to file in repository (e.g., 'data/akyo-data-ja.csv')
 * @param config - GitHub configuration (optional, uses environment variables by default)
 * @param timeoutMs - Request timeout in milliseconds (default: 30000)
 * @returns File content and SHA
 * @throws Error if request fails or times out
 */
export async function fetchFileFromGitHub(
  filePath: string,
  config?: GitHubConfig,
  timeoutMs: number = 30000,
  ref?: string
): Promise<GitHubFileResponse> {
  const githubConfig = config || getGitHubConfig();
  // `ref` may be a commit SHA so several files can be read from one consistent snapshot.
  const url = `https://api.github.com/repos/${githubConfig.owner}/${githubConfig.repo}/contents/${filePath}?ref=${encodeURIComponent(ref ?? githubConfig.branch)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `token ${githubConfig.token}`,
        Accept: 'application/vnd.github.raw+json',
        'User-Agent': 'Akyodex-App',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`GitHub API error: ${response.status} ${body}`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    return {
      content: bytes.toString('utf-8'),
      sha: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
    };
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`GitHub API request timed out (${timeoutMs}ms)`);
    }
    throw error;
  }
}

/**
 * Fetch CSV file from GitHub
 * Convenience wrapper for fetchFileFromGitHub with CSV-specific path
 *
 * @param csvFileName - CSV filename (default: 'akyo-data-ja.csv')
 * @param options - GitHub fetch options (optional)
 * @returns CSV content and SHA
 */
export async function fetchCSVFromGitHub(
  csvFileName: string = 'akyo-data-ja.csv',
  options?: { config?: GitHubConfig; timeoutMs?: number }
): Promise<GitHubFileResponse> {
  const filePath = `data/${csvFileName}`;
  return fetchFileFromGitHub(filePath, options?.config, options?.timeoutMs ?? 30000);
}

// ---------------------------------------------------------------------------
// Git Data API: several files in one commit
// ---------------------------------------------------------------------------

/** Thrown when the branch moved between reading the files and writing the commit. */
export class GitHubConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubConflictError';
  }
}

export interface GitHubFileChange {
  /** Repository path, e.g. 'data/category-translations.json' */
  path: string;
  /** New UTF-8 content */
  content: string;
}

type FetchLike = typeof fetch;

async function githubRequest<T>(
  githubConfig: GitHubConfig,
  fetchFn: FetchLike,
  method: 'GET' | 'POST' | 'PATCH',
  endpoint: string,
  body?: unknown,
  timeoutMs: number = 30000
): Promise<T> {
  const url = `https://api.github.com/repos/${githubConfig.owner}/${githubConfig.repo}/${endpoint}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(url, {
      method,
      headers: {
        Authorization: `token ${githubConfig.token}`,
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'Akyodex-App',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      const error = new Error(`GitHub API error: ${response.status} ${text}`) as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    return (await response.json()) as T;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`GitHub API request timed out (${timeoutMs}ms)`);
    }
    throw error;
  }
}

/** Current commit SHA of the configured branch. Read this first, then read files at this ref. */
export async function getBranchHead(config?: GitHubConfig, fetchFn: FetchLike = fetch): Promise<string> {
  const githubConfig = config || getGitHubConfig();
  const data = await githubRequest<{ object: { sha: string } }>(
    githubConfig,
    fetchFn,
    'GET',
    `git/ref/heads/${githubConfig.branch}`
  );
  return data.object.sha;
}

/**
 * Write several files as ONE commit on top of `parentSha`.
 *
 * The Contents API commits one file per request, which would leave the CSV and the
 * translation table out of step if the second request failed. Here the blobs, tree and
 * commit are built first and the branch ref is moved last without force, so a push that
 * landed in between makes the ref update fail (GitHubConflictError) instead of silently
 * overwriting it. Callers read every input file at `parentSha` for the same reason.
 */
export async function commitFilesToGitHub({
  files,
  message,
  parentSha,
  config,
  fetchFn = fetch,
}: {
  files: GitHubFileChange[];
  message: string;
  parentSha: string;
  config?: GitHubConfig;
  fetchFn?: FetchLike;
}): Promise<GitHubCommitResponse & { sha: string }> {
  if (files.length === 0) throw new Error('No files to commit');
  const githubConfig = config || getGitHubConfig();
  const parent = await githubRequest<{ tree: { sha: string } }>(
    githubConfig,
    fetchFn,
    'GET',
    `git/commits/${parentSha}`
  );
  const tree: { path: string; mode: '100644'; type: 'blob'; sha: string }[] = [];
  for (const file of files) {
    const blob = await githubRequest<{ sha: string }>(githubConfig, fetchFn, 'POST', 'git/blobs', {
      content: file.content,
      encoding: 'utf-8',
    });
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await githubRequest<{ sha: string }>(githubConfig, fetchFn, 'POST', 'git/trees', {
    base_tree: parent.tree.sha,
    tree,
  });
  const commit = await githubRequest<{ sha: string; html_url: string }>(
    githubConfig,
    fetchFn,
    'POST',
    'git/commits',
    { message, tree: newTree.sha, parents: [parentSha] }
  );
  try {
    await githubRequest(githubConfig, fetchFn, 'PATCH', `git/refs/heads/${githubConfig.branch}`, {
      sha: commit.sha,
      force: false,
    });
  } catch (error) {
    if (error instanceof Error && (error as Error & { status?: number }).status === 422) {
      throw new GitHubConflictError(
        `Branch ${githubConfig.branch} moved while committing (${error.message})`
      );
    }
    throw error;
  }
  return { sha: commit.sha, commit: { html_url: commit.html_url } };
}
