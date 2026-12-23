import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

function getGitHubConfig() {
  const token = String(process.env.GITHUB_BACKUP_TOKEN || '').trim();
  const repo = String(process.env.GITHUB_BACKUP_REPO || '').trim();
  const branch = String(process.env.GITHUB_BACKUP_BRANCH || 'main').trim();
  const filePath = String(process.env.GITHUB_BACKUP_PATH || 'momora-latest.sqlite.gz').replace(/^\/+/, '');
  if (!token || !repo) return null;
  return { token, repo, branch, filePath };
}

function ghHeaders(token) {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'user-agent': 'momora-pos-backup',
    'x-github-api-version': '2022-11-28',
  };
}

export async function restoreFromGitHub(targetDbPath) {
  const cfg = getGitHubConfig();
  if (!cfg || existsSync(targetDbPath)) return false;

  const url = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.filePath}?ref=${encodeURIComponent(cfg.branch)}`;
  try {
    const res = await fetch(url, { headers: ghHeaders(cfg.token), signal: AbortSignal.timeout(15000) });
    if (res.status === 404) {
      console.log('GitHub backup: no remote snapshot found yet; starting fresh.');
      return false;
    }
    if (!res.ok) {
      console.error(`GitHub restore failed: HTTP ${res.status}`);
      return false;
    }
    const data = await res.json();
    let gzBuf;
    if (data.content) {
      gzBuf = Buffer.from(String(data.content).replace(/\n/g, ''), 'base64');
    } else if (data.download_url) {
      const rawRes = await fetch(data.download_url, { headers: ghHeaders(cfg.token), signal: AbortSignal.timeout(15000) });
      if (!rawRes.ok) return false;
      gzBuf = Buffer.from(await rawRes.arrayBuffer());
    } else {
      return false;
    }

    const sqliteBuf = gunzipSync(gzBuf);
    await mkdir(path.dirname(targetDbPath), { recursive: true });
    await writeFile(targetDbPath, sqliteBuf);
    console.log(`Restored ${targetDbPath} from GitHub backup (${gzBuf.length} bytes gz).`);
    return true;
  } catch (err) {
    console.error('GitHub restore error:', err.message);
    return false;
  }
}

let uploadChain = Promise.resolve();

export function uploadToGitHub(gzBuffer, commitMessage = 'chore: auto-backup momora sqlite') {
  const cfg = getGitHubConfig();
  if (!cfg) {
    return Promise.resolve({
      configured: false,
      synced: false,
      error: 'GITHUB_BACKUP_TOKEN or GITHUB_BACKUP_REPO not set in environment.',
    });
  }

  let lastResult = { configured: true, synced: false, repo: cfg.repo, branch: cfg.branch, path: cfg.filePath };

  uploadChain = uploadChain
    .then(async () => {
      const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.filePath}`;
      let sha;
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(cfg.branch)}`, {
        headers: ghHeaders(cfg.token),
        signal: AbortSignal.timeout(15000),
      });
      if (getRes.ok) {
        const existing = await getRes.json();
        sha = existing.sha;
      }

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers: { ...ghHeaders(cfg.token), 'content-type': 'application/json' },
        body: JSON.stringify({
          message: commitMessage,
          content: gzBuffer.toString('base64'),
          branch: cfg.branch,
          ...(sha ? { sha } : {}),
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!putRes.ok) {
        const errText = await putRes.text().catch(() => '');
        const msg = `GitHub HTTP ${putRes.status}: ${errText.slice(0, 140)}`;
        console.error('GitHub backup upload failed:', msg);
        lastResult = { ...lastResult, synced: false, error: msg };
        return lastResult;
      }
      lastResult = { ...lastResult, synced: true };
      return lastResult;
    })
    .catch((err) => {
      console.error('GitHub backup upload error:', err.message);
      lastResult = { ...lastResult, synced: false, error: err.message };
      return lastResult;
    });

  return uploadChain;
}
