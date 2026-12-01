import { S3Client } from '@aws-sdk/client-s3'

let client: S3Client | undefined

export function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET_NAME

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, dan R2_BUCKET_NAME harus dikonfigurasi.'
    )
  }

  return { accountId, accessKeyId, secretAccessKey, bucket }
}

export function getR2Client() {
  const { accountId, accessKeyId, secretAccessKey } = getR2Config()

  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    })
  }

  return client
}

export function isOwnedProofKey(key: string, userId: string) {
  const [ownerId, filename, ...extraSegments] = key.split('/')

  return (
    ownerId === userId &&
    extraSegments.length === 0 &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(jpg|png|webp|gif)$/i.test(filename || '')
  )
}
