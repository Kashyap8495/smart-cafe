/**
 * First-run setup for a real cafe: creates the cafe, default settings and hours, roles and the owner account.
 * No demo data. Refuses to run if a cafe already exists.
 *
 * Reads CAFE_NAME, OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD from the environment.
 */
import { config } from 'dotenv';

config({ quiet: true });

async function main() {
  const bcrypt = (await import('bcryptjs')).default;
  const { db, sequelize, tx } = await import('@/database');
  const { PERMISSIONS, ROLE_DEFAULTS } = await import('@/constants/permissions');
  const m = db();

  const required = (name: string) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`Set ${name}`);
    return value;
  };
  const cafeName = required('CAFE_NAME');
  const ownerName = required('OWNER_NAME');
  const email = required('OWNER_EMAIL').toLowerCase();
  const password = required('OWNER_PASSWORD');
  if (password.length < 12 || password.length > 72 || !/(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
    throw new Error('OWNER_PASSWORD needs 12 to 72 characters, including letters and numbers');
  }

  await tx(async (transaction) => {
    if (await m.Cafes.findOne({ transaction })) throw new Error('A cafe already exists; nothing was changed.');
    const slug = cafeName.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cafe';
    const cafe = await m.Cafes.create({ name: cafeName, slug, isDemo: false }, { transaction });
    await m.CafeSettings.create({ cafeId: cafe.id }, { transaction });
    for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
      await m.BusinessHours.create({ cafeId: cafe.id, dayOfWeek, opensAt: '10:00', closesAt: '23:00' }, { transaction });
    }

    const permissions = await m.Permissions.bulkCreate(
      Object.entries(PERMISSIONS).map(([key, description]) => ({ key, description })),
      { returning: true, transaction },
    );
    let ownerRoleId = '';
    for (const key of ['owner', 'manager', 'kitchen', 'staff'] as const) {
      const role = await m.Roles.create({ key, name: key[0].toUpperCase() + key.slice(1) }, { transaction });
      if (key === 'owner') ownerRoleId = role.id;
      await m.RolePermissions.bulkCreate(
        ROLE_DEFAULTS[key].map((k) => ({ roleId: role.id, permissionId: permissions.find((p) => p.key === k)!.id })),
        { transaction },
      );
    }
    await m.Users.create(
      { cafeId: cafe.id, roleId: ownerRoleId, name: ownerName, email, passwordHash: await bcrypt.hash(password, 12), mobile: '' },
      { transaction },
    );
  });

  console.log(`Created "${cafeName}". Sign in at /auth/login as ${email}, then complete Settings and add tables and menu items.`);
  await sequelize().close();
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
