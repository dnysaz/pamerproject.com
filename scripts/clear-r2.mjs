import "dotenv/config";
import { S3Client, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3";

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucketName = process.env.R2_BUCKET_NAME;

if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
  console.error("❌ R2 environment variables not set");
  process.exit(1);
}
const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;

const client = new S3Client({
  region: "auto",
  endpoint,
  credentials: { accessKeyId, secretAccessKey },
});

async function clearBucket() {
  console.log(`🧹 Clearing R2 bucket: ${bucketName}`);
  let total = 0;

  while (true) {
    const { Contents, IsTruncated } = await client.send(
      new ListObjectsV2Command({ Bucket: bucketName, MaxKeys: 1000 })
    );

    if (!Contents || Contents.length === 0) {
      console.log("✅ Bucket is already empty.");
      break;
    }

    const objects = Contents.map((obj) => ({ Key: obj.Key }));
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: { Objects: objects, Quiet: true },
      })
    );

    total += objects.length;
    console.log(`  Deleted ${objects.length} objects (total: ${total})`);

    if (!IsTruncated) break;
  }

  console.log(`✅ R2 bucket cleared! Total objects deleted: ${total}`);
}

clearBucket().catch((err) => {
  console.error("❌ Failed to clear R2:", err);
  process.exit(1);
});
