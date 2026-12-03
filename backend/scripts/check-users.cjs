const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const users = await p.user.findMany({ 
    select: { id: true, email: true, name: true, role: true, emailVerified: true } 
  });
  console.log('Users:', JSON.stringify(users, null, 2));
  await p.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });