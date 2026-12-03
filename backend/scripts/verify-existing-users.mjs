import { prisma } from "../src/config/prisma.js";

async function main() {
  const result = await prisma.user.updateMany({
    data: { emailVerified: true, emailVerifiedAt: new Date() },
  });
  console.log(`Updated ${result.count} users - marked as verified`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});