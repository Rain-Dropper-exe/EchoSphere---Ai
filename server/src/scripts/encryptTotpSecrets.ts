// Idempotent migration script for F3: encrypts any existing plaintext User.totpSecret rows
// using AES-256-GCM (`enc:v1:...`). Safe to run multiple times.

import { encryptSecret, isEncryptedSecret } from '../lib/crypto.js';
import { prisma } from '../lib/prisma.js';

async function main(): Promise<void> {
  const users = await prisma.user.findMany({
    where: { totpSecret: { not: null } },
    select: { id: true, totpSecret: true },
  });

  let migrated = 0;
  let skipped = 0;

  for (const user of users) {
    if (!user.totpSecret || isEncryptedSecret(user.totpSecret)) {
      skipped += 1;
      continue;
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { totpSecret: encryptSecret(user.totpSecret) },
    });
    migrated += 1;
  }

  console.log(`TOTP secret migration complete: total=${users.length} migrated=${migrated} already_encrypted=${skipped}`);
}

main()
  .catch((err) => {
    console.error('TOTP secret migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
