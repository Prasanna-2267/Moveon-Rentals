import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export function r2StorageAdapter(env = process.env) {
  const endpoint = env.R2_ENDPOINT?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const Bucket = env.R2_PRIVATE_BUCKET?.trim();
  if (!endpoint || !accessKeyId || !secretAccessKey || !Bucket) {
    throw new Error('Set R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_PRIVATE_BUCKET.');
  }
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error('R2_ENDPOINT must be a Cloudflare R2 S3 endpoint.');
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.search || url.hash ||
      !/^[a-f0-9]{32}(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com$/i.test(url.hostname) ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(Bucket)) {
    throw new Error('Use a Cloudflare R2 S3 endpoint and a valid private bucket name.');
  }

  const client = new S3Client({
    endpoint: url.origin,
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  const send = (command) => client.send(command, { abortSignal: AbortSignal.timeout(30000) });

  function objectKey(prefix, key, extension) {
    if (!/^[a-f0-9-]{36}(?:\.(?:raw|jpg))?$/.test(key) || !extension.test(key)) {
      throw new Error('Invalid object key');
    }
    return prefix + '/' + key;
  }
  const privateKey = (key) => objectKey('private', key, /\.(raw|jpg)$/);
  const publishedKey = (key) => objectKey('published', key, /\.jpg$/);
  const evidenceKey = (key) => objectKey('evidence', key, /^[^.]+$/);
  async function read(Key) {
    const result = await send(new GetObjectCommand({ Bucket, Key }));
    return Buffer.from(await result.Body.transformToByteArray());
  }
  const create = (Key, Body, ContentType) => send(new PutObjectCommand({ Bucket, Key, Body, ContentType, IfNoneMatch: '*' }));
  const remove = (Key) => send(new DeleteObjectCommand({ Bucket, Key }));

  return {
    uploadUrl: (ticket) => '/local-uploads/' + ticket,
    create: (key, data) => create(privateKey(key), data, 'application/octet-stream'),
    read: (key) => read(privateKey(key)),
    removePrivate: (key) => remove(privateKey(key)),
    discardTemporary: (key) => remove(privateKey(key)),
    publish: (source, key) => send(new CopyObjectCommand({ Bucket, Key: publishedKey(key), CopySource: Bucket + '/' + privateKey(source) })),
    publicPhoto: (key) => read(publishedKey(key)),
    withdraw: (key) => remove(publishedKey(key)),
    createEvidence: (key, data, mime) => create(evidenceKey(key), data, mime),
    readEvidence: (key) => read(evidenceKey(key)),
    removeEvidence: (key) => remove(evidenceKey(key)),
    close: () => client.destroy(),
  };
}
