import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { restoreFromGitHub, uploadToGitHub } from './githubBackup.mjs';

function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_KEY || '').trim();
  const bucket = String(process.env.SUPABASE_BUCKET || 'momora-backups').trim();
  const filePath = String(process.env.SUPABASE_BACKUP_PATH || 'momora-latest.sqlite.gz').replace(/^\/+/, '');
  if (!url || !key) return null;
  return { url, key, bucket, filePath };
}

export async function restoreFromCloud(targetDbPath) {
  const sb = getSupabaseConfig();
  if (sb && !existsSync(targetDbPath)) {
    const endpoint = `${sb.url}/storage/v1/object/${encodeURIComponent(sb.bucket)}/${sb.filePath}`;
    try {
      const res = await fetch(endpoint, {
        headers: {
          authorization: `Bearer ${sb.key}`,
          apikey: sb.key,
        },
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 404 || res.status === 400) {
        console.log('Supabase backup: no remote snapshot found yet; starting fresh.');
        return false;
      }
      if (!res.ok) {
        console.error(`Supabase restore failed: HTTP ${res.status}`);
        return false;
      }
      const gzBuf = Buffer.from(await res.arrayBuffer());
      const sqliteBuf = gunzipSync(gzBuf);
      await mkdir(path.dirname(targetDbPath), { recursive: true });
      await writeFile(targetDbPath, sqliteBuf);
      console.log(`Restored ${targetDbPath} from Supabase Storage (${gzBuf.length} bytes gz).`);
      return true;
    } catch (err) {
      console.error('Supabase restore error:', err.message);
      return false;
    }
  }
  return restoreFromGitHub(targetDbPath);
}

let sbUploadChain = Promise.resolve();

export function uploadToCloud(gzBuffer, commitMessage = 'chore: auto-backup momora sqlite') {
  const sb = getSupabaseConfig();
  if (sb) {
    sbUploadChain = sbUploadChain
      .then(async () => {
        const endpoint = `${sb.url}/storage/v1/object/${encodeURIComponent(sb.bucket)}/${sb.filePath}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${sb.key}`,
            apikey: sb.key,
            'content-type': 'application/gzip',
            'x-upsert': 'true',
          },
          body: gzBuffer,
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const msg = `Supabase HTTP ${res.status}: ${errText.slice(0, 140)}`;
          console.error('Supabase backup upload failed:', msg);
          return { provider: 'supabase', configured: true, synced: false, bucket: sb.bucket, path: sb.filePath, error: msg };
        }
        return { provider: 'supabase', configured: true, synced: true, bucket: sb.bucket, path: sb.filePath };
      })
      .catch((err) => ({
        provider: 'supabase',
        configured: true,
        synced: false,
        bucket: sb.bucket,
        path: sb.filePath,
        error: err.message,
      }));
    return sbUploadChain;
  }
  return uploadToGitHub(gzBuffer, commitMessage).then((r) => ({ provider: 'github', ...r }));
}
