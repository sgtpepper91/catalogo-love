const admin = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const lookupMode = args[0] === '--email' ? 'email' : 'uid';
const identifier = lookupMode === 'email' ? args[1] : args[0];
const projectId = process.env.FIREBASE_PROJECT_ID || 'tienda-virtual-68d1a';

if (!identifier) {
  console.error(
    [
      'Usage:',
      'GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- <firebase-auth-uid>',
      'GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- --email user@example.com',
    ].join('\n'),
  );
  process.exit(1);
}

admin.initializeApp({
  projectId,
  credential: admin.credential.applicationDefault(),
});

getAuth()
  [lookupMode === 'email' ? 'getUserByEmail' : 'getUser'](identifier)
  .then((userRecord) =>
    getAuth()
      .setCustomUserClaims(userRecord.uid, { ...userRecord.customClaims, admin: true })
      .then(() => userRecord),
  )
  .then((userRecord) => {
    console.log(
      `Admin claim assigned to ${userRecord.uid} (${userRecord.email ?? 'no email'}) in project ${projectId}.`,
    );
  })
  .catch((error) => {
    if (error.code === 'app/invalid-credential') {
      console.error(
        [
          'Missing Firebase Admin credentials.',
          'Create a service account key in Firebase Console and run:',
          'GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- <firebase-auth-uid>',
        ].join('\n'),
      );
    } else if (error.code === 'auth/user-not-found') {
      console.error(
        [
          `No Firebase Auth user found for ${lookupMode}: ${identifier}`,
          `Project: ${projectId}`,
          'First sign in at /admin/login, then copy the UID from Firebase Console -> Authentication -> Users.',
          'If the user has an email, you can run:',
          'GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- --email user@example.com',
        ].join('\n'),
      );
    } else {
      console.error(error);
    }
    process.exit(1);
  });
