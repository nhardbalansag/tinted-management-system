import { input, password } from '@inquirer/prompts';
import { createOwnerSchema } from '@tint/validation';
import { createOwner } from './auth.js';
import { loadConfig } from './config.js';
import { openDatabase } from './database/connection.js';
import { users } from './database/schema.js';

async function run() {
  const connection = openDatabase(loadConfig().databasePath);
  try {
    if (connection.db.select({ id: users.id }).from(users).get()) {
      throw new Error('An owner account already exists.');
    }

    const email = await input({
      message: 'Owner email',
      validate: (value) => createOwnerSchema.shape.email.safeParse(value).success || 'Enter a valid email.',
    });
    const secret = await password({
      message: 'Owner password (12–128 characters)',
      mask: '*',
      validate: (value) => createOwnerSchema.shape.password.safeParse(value).success || 'Use 12–128 characters.',
    });
    const confirmation = await password({
      message: 'Confirm password',
      mask: '*',
      validate: (value) => value === secret || 'The passwords must match.',
    });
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
    : 'Owner setup cancelled.';
  console.error(message);
  process.exitCode = 1;
}
