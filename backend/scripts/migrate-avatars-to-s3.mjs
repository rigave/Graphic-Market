// One-off migration: move legacy local avatars to object storage so they
// survive Render deploys. Run once from the backend directory with production
// DATABASE_URL/ZATA_* values:
//
//   npm run avatars:migrate
//
// The original files are left in uploads/avatars on purpose.
import crypto from "crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { uploadObject } from "../src/services/storage.service.js";

const MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};
const UUID_FILE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/i;

const prisma = new PrismaClient();

const run = async () => {
  const users = await prisma.user.findMany({
    where: { avatar: { startsWith: "/uploads/avatars/" } },
    select: { id: true, email: true, avatar: true },
  });

  if (!users.length) {
    console.log("No legacy local avatars found.");
    return;
  }

  let migrated = 0;
  let skipped = 0;

  for (const user of users) {
    const original = path.basename(user.avatar);
    const extension = path.extname(original).toLowerCase();
    if (!MIME[extension]) {
      console.warn(`skip ${user.email}: unsupported file ${original}`);
      skipped += 1;
      continue;
    }

    const fileName = UUID_FILE.test(original)
      ? original
      : `${crypto.randomUUID()}${extension}`;
    const filePath = path.join(process.cwd(), "uploads", "avatars", original);

    let body;
    try {
      body = await fs.readFile(filePath);
    } catch {
      console.warn(`skip ${user.email}: missing local file ${filePath}`);
      skipped += 1;
      continue;
    }

    await uploadObject(`avatars/${fileName}`, body, MIME[extension]);
    await prisma.user.update({
      where: { id: user.id },
      data: { avatar: `/api/avatars/${fileName}` },
    });
    console.log(`migrated ${user.email} -> /api/avatars/${fileName}`);
    migrated += 1;
  }

  console.log(`Done. migrated=${migrated} skipped=${skipped}`);
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
