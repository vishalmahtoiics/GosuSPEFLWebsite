import fs from 'fs';
import path from 'path';

// Load .env or .env.local if present
function loadEnvFile(filename) {
  const envPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(envPath)) return {};
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }
  return env;
}

const localEnv = {
  ...loadEnvFile('.env'),
  ...loadEnvFile('.env.local'),
  ...process.env,
};

const webhookUrl =
  process.argv[2] ||
  localEnv.GOOGLE_SHEET_WEBHOOK_URL ||
  localEnv.VITE_GOOGLE_SHEET_WEBHOOK_URL;

if (!webhookUrl) {
  console.error('\x1b[31m%s\x1b[0m', '❌ Error: Google Sheet Webhook URL not found!');
  console.log(`
Usage:
  node scripts/sync-registrations-to-sheet.mjs <WEBHOOK_URL>
  
Or configure GOOGLE_SHEET_WEBHOOK_URL in your .env / .env.local file:
  GOOGLE_SHEET_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
`);
  process.exit(1);
}

const filePath = path.join(process.cwd(), 'data', 'registrations.json');

if (!fs.existsSync(filePath)) {
  console.log('No data/registrations.json file found. Nothing to sync.');
  process.exit(0);
}

let records = [];
try {
  records = JSON.parse(fs.readFileSync(filePath, 'utf8'));
} catch (err) {
  console.error('Failed to parse registrations.json:', err);
  process.exit(1);
}

if (!Array.isArray(records) || records.length === 0) {
  console.log('No registrations found in data/registrations.json.');
  process.exit(0);
}

console.log(`\n📋 Found ${records.length} total registration(s) in data/registrations.json`);
console.log(`🔗 Target Webhook: ${webhookUrl.slice(0, 45)}...`);

async function syncAll() {
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < records.length; i++) {
    const item = records[i];
    const name = item.fullName || 'Anonymous';
    const email = item.email || 'N/A';
    const track = item.trackName || item.courseTrack || 'General';

    console.log(`[${i + 1}/${records.length}] Syncing: ${name} (${email}) - ${track}...`);

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timestamp: item.timestamp || new Date().toISOString(),
          fullName: item.fullName || '',
          phone: item.phone || '',
          email: item.email || '',
          courseTrack: item.courseTrack || '',
          trackName: item.trackName || item.courseTrack || '',
          city: item.city || '',
          state: item.state || '',
          source: item.source || 'Backfill Sync',
        }),
        redirect: 'follow',
      });

      if (res.ok) {
        records[i].googleSheetSynced = true;
        successCount++;
        console.log(`   ✅ Synced successfully`);
      } else {
        failCount++;
        console.error(`   ⚠️ Failed with status: ${res.status}`);
      }
    } catch (err) {
      failCount++;
      console.error(`   ❌ Network error:`, err.message);
    }
  }

  // Update registrations.json with sync state
  try {
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), 'utf8');
  } catch (fsErr) {
    console.warn('Could not update registrations.json:', fsErr);
  }

  console.log('\n=======================================');
  console.log(`🎉 Sync Completed!`);
  console.log(`   ✅ Successfully synced: ${successCount}`);
  if (failCount > 0) {
    console.log(`   ⚠️ Failed: ${failCount}`);
  }
  console.log('=======================================\n');
}

syncAll();
