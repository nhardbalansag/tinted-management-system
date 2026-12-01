import { input, password } from '@inquirer/prompts';
import { createOwnerSchema } from '@tint/validation';
import { createOwner, resetOwnerPassword } from './auth.js';
import { loadConfig } from './config.js';
import { openDatabase } from './database/connection.js';
import { users } from './database/schema.js';

async function run() {
  const connection = openDatabase(loadConfig().databasePath);
  try {
    const reset = process.argv.includes('--reset-password');
    const existing = connection.db.select({ id: users.id }).from(users).get();
    if (reset && !existing) throw new Error('Create an owner account before resetting its password.');
    if (!reset && existing) throw new Error('An owner account already exists.');

    const email = reset ? null : await input({
      message: 'Owner email',
      validate: (value) => createOwnerSchema.shape.email.safeParse(value).success || 'Enter a valid email.',
    });
    const secret = await password({
      message: reset ? 'New owner password (12–128 characters)' : 'Owner password (12–128 characters)',
      mask: '*',
      validate: (value) => createOwnerSchema.shape.password.safeParse(value).success || 'Use 12–128 characters.',
    });
    const confirmation = await password({
      message: 'Confirm password',
      mask: '*',
      validate: (value) => value === secret || 'The passwords must match.',
    });
    if (reset) {
      await resetOwnerPassword(connection.db, confirmation);
      console.log('Owner password reset and all sessions revoked.');
      return;
    }
    const owner = await createOwner(connection.db, { email, password: confirmation });
    console.log(`Owner account created for ${owner.email}.`);
  } finally {
    connection.sqlite.close();
  }
}

try {
  await run();
} catch (error) {
  const message = error instanceof Error && error.name !== 'ExitPromptError'
    ? error.message
    : 'Owner operation cancelled.';
  console.error(message);
  process.exitCode = 1;
}
