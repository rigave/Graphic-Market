const {PrismaClient} = require("@prisma/client");
const p = new PrismaClient();

async function main() {
  const products = await p.product.findMany({
    select: { id: true, name: true, isPublished: true, creatorId: true }
  });
  console.log("products count:", products.length);
  products.forEach(p => console.log(" -", p.name, "published:", p.isPublished, "creatorId:", p.creatorId));
  
  const total = await p.product.count();
  console.log("total count:", total);
  
  await p.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });