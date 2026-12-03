/**
 * Cloudflare R2, where evidence files live.
 *
 * The bucket is private. A browser never holds R2 keys: it asks a server
 * function, which checks the person may see the file and answers with a link
 * signed for that one file, valid for minutes.
 */
import { AwsClient } from 'aws4fetch';
import { Problem } from './http.js';

interface R2Config {
  client: AwsClient;
  base: string;
}

let cached: R2Config | undefined;

/** A setting as pasted into Vercel, without stray spaces or line breaks (a common cause of refused signatures). */
const env = (name: string) => (process.env[name] ?? '').trim().replace(/^["']|["']$/g, '');

function r2(): R2Config {
  if (cached) return cached;
  /* Accept the account id on its own or pasted as the whole endpoint address. */
  const account = env('R2_ACCOUNT_ID')
    .replace(/^https?:\/\//, '')
    .replace(/\.r2\.cloudflarestorage\.com.*$/, '')
    .replace(/\/.*$/, '');
  const accessKeyId = env('R2_ACCESS_KEY_ID');
  const secretAccessKey = env('R2_SECRET_ACCESS_KEY');
  const bucket = env('R2_BUCKET').replace(/^\/+|\/+$/g, '');
  if (!account || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Problem(503, 'File storage is not set up yet. Ask your administrator to add the R2 settings.', 'storage_off');
  }
  cached = {
    client: new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' }),
    base: `https://${account}.r2.cloudflarestorage.com/${bucket}`,
  };
  return cached;
}

/**
 * What R2 said when it refused, in words an administrator can act on. R2
 * answers with a short code (AccessDenied, NoSuchBucket...) in its reply.
 */
export async function why(res: Response): Promise<string> {
  const body = await res.text().catch(() => '');
  const code = /<Code>([^<]+)<\/Code>/.exec(body)?.[1] ?? '';
  switch (code) {
    case 'NoSuchBucket':
      return 'The bucket named in R2_BUCKET does not exist in this Cloudflare account. Check the name in Vercel.';
    case 'InvalidAccessKeyId':
    case 'SignatureDoesNotMatch':
      return 'The R2 key in Vercel is not right: R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY was copied wrongly. Make a new R2 API token and paste both again.';
    case 'AccessDenied':
    case 'Unauthorized':
      return 'The R2 key in Vercel may not write to this bucket. Make an R2 API token with "Object Read & Write" for this bucket and paste it into Vercel.';
    case 'InvalidArgument':
    case 'InvalidBucketName':
      return 'R2_ACCOUNT_ID or R2_BUCKET in Vercel is not in the right form.';
    default:
      return `File storage refused the file (${res.status}${code ? ` ${code}` : ''}). Check the R2 settings in Vercel.`;
  }
}

export function objectKey(fileId: string): string {
  return `files/${fileId}`;
}

function url(key: string, params: Record<string, string> = {}): URL {
  const u = new URL(`${r2().base}/${key.split('/').map(encodeURIComponent).join('/')}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u;
}

/** A link the browser can PUT the file to, for ten minutes. */
export async function signUpload(key: string, contentType: string): Promise<string> {
  const signed = await r2().client.sign(
    new Request(url(key, { 'X-Amz-Expires': '600' }), { method: 'PUT', headers: { 'content-type': contentType } }),
    { aws: { signQuery: true } },
  );
  return signed.url;
}

/** A link to open the file, for five minutes, named as it was uploaded. */
export async function signDownload(key: string, name: string, inline: boolean): Promise<string> {
  const safe = name.replace(/["\\\r\n]/g, '_');
  const disposition = `${inline ? 'inline' : 'attachment'}; filename="${safe.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`;
  const signed = await r2().client.sign(
    new Request(url(key, { 'X-Amz-Expires': '300', 'response-content-disposition': disposition }), { method: 'GET' }),
    { aws: { signQuery: true } },
  );
  return signed.url;
}

/** Size of a stored object, or null if it is not there. */
export async function objectSize(key: string): Promise<number | null> {
  const res = await r2().client.fetch(url(key).toString(), { method: 'HEAD' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Problem(502, await why(res));
  return Number(res.headers.get('content-length') ?? 0);
}

export async function deleteObject(key: string): Promise<void> {
  await r2().client.fetch(url(key).toString(), { method: 'DELETE' });
}

/** Store a small file sent through the server (the fallback when the browser cannot reach R2 directly). */
export async function putObject(key: string, body: ArrayBuffer, contentType: string): Promise<void> {
  let res: Response;
  try {
    res = await r2().client.fetch(url(key).toString(), { method: 'PUT', body, headers: { 'content-type': contentType } });
  } catch {
    throw new Problem(502, 'File storage could not be reached. Check R2_ACCOUNT_ID in Vercel.');
  }
  if (!res.ok) throw new Problem(502, await why(res));
}

/**
 * Try the storage end to end with a tiny file: write it, read its size,
 * remove it. For the Settings check; says plainly what is wrong.
 */
export async function checkStorage(): Promise<{ ok: boolean; message: string }> {
  try {
    const key = `checks/${Date.now()}.txt`;
    const bytes = new TextEncoder().encode('FounderBell storage check');
    await putObject(key, bytes.buffer as ArrayBuffer, 'text/plain');
    const size = await objectSize(key);
    await deleteObject(key).catch(() => undefined);
    if (size !== bytes.length) return { ok: false, message: 'A test file was written but could not be read back. Check the R2 key permissions.' };
    return { ok: true, message: 'The server can write to and read from file storage.' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'File storage did not answer.' };
  }
}

/** A signed link for the browser to try a direct upload, to see whether the bucket allows this address (CORS). */
export async function signCheck(): Promise<string> {
  return signUpload(`checks/browser-${Date.now()}.txt`, 'text/plain');
}
