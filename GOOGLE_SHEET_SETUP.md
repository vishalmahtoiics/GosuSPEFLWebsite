# Google Sheets Live Integration Guide for Gosu Registrations

This guide ensures every student registration from the live website is instantly recorded into a Google Sheet in real time.

---

## Step 1: Create Your Google Sheet

1. Go to [Google Sheets](https://sheets.new) and create a new spreadsheet.
2. Name it: **"Gosu x SPEFL Registrations"** (or any name you prefer).

---

## Step 2: Add the Google Apps Script Webhook

1. In your Google Sheet, click **Extensions** → **Apps Script**.
2. Delete any existing code in the editor and paste the following script:

```javascript
/**
 * Gosu Registration Webhook
 * Receives registrations and appends them to the active sheet.
 */

// GET request: Health check endpoint (open in browser to test)
function doGet(e) {
  return ContentService
    .createTextOutput(JSON.stringify({
      status: "active",
      message: "Gosu Registration Webhook is live and ready to receive submissions."
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

// POST request: Appends student lead data to the spreadsheet
function doPost(e) {
  var lock = LockService.getScriptLock();
  // Wait up to 10 seconds for concurrent requests
  lock.tryLock(10000);

  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    // Auto-create headers if row 1 is empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Timestamp",
        "Full Name",
        "Phone",
        "Email",
        "Course Track",
        "City",
        "State",
        "Source"
      ]);
      // Bold the header row
      sheet.getRange(1, 1, 1, 8).setFontWeight("bold");
    }

    var data;
    if (e.postData && e.postData.contents) {
      data = JSON.parse(e.postData.contents);
    } else {
      data = e.parameter || {};
    }

    var timestamp = data.timestamp || new Date().toISOString();
    var fullName = data.fullName || "";
    var phone = data.phone || "";
    var email = data.email || "";
    var courseTrack = data.trackName || data.courseTrack || "";
    var city = data.city || "";
    var state = data.state || "";
    var source = data.source || "Website Form";

    sheet.appendRow([
      timestamp,
      fullName,
      phone,
      email,
      courseTrack,
      city,
      state,
      source
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({
        status: "success",
        message: "Registration recorded successfully"
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: "error",
        message: error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
```

3. Click the **Save** icon (💾) or press `Ctrl + S`.

---

## Step 3: Deploy as a Web App

1. Click the blue **Deploy** button (top right) → **New deployment**.
2. Click the gear icon (⚙️) next to "Select type" and choose **Web app**.
3. Configure the fields:
   - **Description**: `Gosu Live Registration Webhook`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(Crucial: Allows the website to submit leads without requiring visitors to sign into Google)*
4. Click **Deploy**.
5. *(If prompted, click **Authorize Access**, choose your Google account, click **Advanced**, then **Go to Untitled project (unsafe)**, and **Allow**).*
6. Copy your **Web App URL** (it looks like `https://script.google.com/macros/s/AKfycb.../exec`).

> 💡 **Quick Test:** Paste your Web App URL into your browser address bar. If you see `{"status":"active", ...}`, your webhook is working!

---

## Step 4: Add the URL to Your Live Website (Vercel / Hosting)

Because your website is now live, add the environment variables in your hosting provider:

### If hosted on Vercel:
1. Go to your [Vercel Dashboard](https://vercel.com/dashboard) and click your Gosu project.
2. Go to **Settings** → **Environment Variables**.
3. Add these two variables:
   - **Name**: `GOOGLE_SHEET_WEBHOOK_URL`  
     **Value**: `https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec`
   - **Name**: `VITE_GOOGLE_SHEET_WEBHOOK_URL`  
     **Value**: `https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec`
4. Select all environments (**Production**, **Preview**, **Development**).
5. Click **Save**.
6. **Trigger a Redeploy:** Go to **Deployments** → Click the three dots (⋮) on your latest production deployment → Click **Redeploy**.

### For Local Development:
Create or edit your `.env` / `.env.local` file in the project root:

```env
GOOGLE_SHEET_WEBHOOK_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
VITE_GOOGLE_SHEET_WEBHOOK_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
```

---

## Step 5: Sync Existing Registrations (Backfill)

You already have registrations stored in `data/registrations.json` (such as previous test or live leads).

To sync all existing records to your Google Sheet in one shot:

```bash
node scripts/sync-registrations-to-sheet.mjs "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
```

Or, if you already saved the URL in `.env`:

```bash
npm run sync:sheet
```

Every past registration will be pushed into your Google Sheet, and marked as synced!
