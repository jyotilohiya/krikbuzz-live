const bcrypt = require('bcryptjs');
const User = require('../models/User');

/**
 * Ensures an admin account exists if ADMIN_EMAIL and ADMIN_PASSWORD are provided.
 * Never hardcodes credentials; skips safely if env vars are unset.
 */
async function seedAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    return null;
  }

  const normalizedEmail = adminEmail.trim().toLowerCase();
  const existing = await User.findByEmail(normalizedEmail);

  if (existing) {
    if (existing.role !== 'admin') {
      return User.updateRole(existing.id, 'admin');
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const admin = await User.create({
    name: 'Match Admin',
    email: normalizedEmail,
    passwordHash,
    role: 'admin',
  });

  console.log(`Seeded admin account: ${normalizedEmail}`);
  return admin;
}

module.exports = seedAdmin;
